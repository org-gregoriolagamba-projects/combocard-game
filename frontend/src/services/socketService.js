/**
 * WebSocket Service
 * 
 * Manages Socket.IO connection for real-time game features.
 *
 * The connection never gives up by itself, and the service says in which state it is: "ok", "riprovo" (the
 * connection was lost and it tries again, with the number of the attempt) or "persa" (more than 30 seconds
 * without a connection: the screen offers "Ricollegati", and the attempts go on). Whoever is interested
 * listens with onStato.
 */

import { io } from "socket.io-client";
import { getAccessToken, refreshAccessToken } from "./api";

// Socket.IO server URL
const getSocketUrl = () => {
  const backendUrl = import.meta.env.VITE_BACKEND_URL;
  if (backendUrl) {
    const normalized = backendUrl.replace(/\/api\/?$/, "");

    if (typeof window !== "undefined") {
      const currentHost = window.location.hostname;

      try {
        const isLocalhost = /^(localhost|127\.0\.0\.1)$/i.test(new URL(normalized).hostname);
        const isRemoteClient = !/^(localhost|127\.0\.0\.1)$/i.test(currentHost);

        if (isLocalhost && isRemoteClient) {
          return normalized.replace(/localhost|127\.0\.0\.1/i, currentHost);
        }
      } catch (_error) {
        return normalized;
      }
    }

    return normalized;
  }
  
  const defaultPort = 3001;
  const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const protocol = typeof window !== "undefined" ? window.location.protocol : "http:";
  
  return `${protocol}//${host}:${defaultPort}`;
};

// After this long without a connection the state is "persa": the screen offers to connect again
const MS_PER_PERSA = 30_000;

class SocketService {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
    this.renewing = false;
    this.stato = { stato: "ok", tentativo: 0 };
    this.ascoltatoriStato = new Set();
    this.timerPersa = null;
  }

  /**
   * The state of the connection
   * @returns {{stato: string, tentativo: number}} ok, riprovo or persa, and the number of the attempt
   */
  getStato() {
    return this.stato;
  }

  /**
   * Listen to the changes of the state of the connection
   * @param {Function} callback - Called with { stato, tentativo } at every change
   * @returns {Function} The function that stops listening
   */
  onStato(callback) {
    this.ascoltatoriStato.add(callback);
    return () => this.ascoltatoriStato.delete(callback);
  }

  // A state that is the same as before is not told again
  impostaStato(stato, tentativo = 0) {
    if (this.stato.stato === stato && this.stato.tentativo === tentativo) {
      return;
    }
    this.stato = { stato, tentativo };
    this.ascoltatoriStato.forEach((callback) => callback(this.stato));
  }

  // The connection is lost: from now on the clock to "persa" runs
  inizioProblema() {
    if (this.timerPersa === null) {
      this.timerPersa = setTimeout(() => {
        this.timerPersa = null;
        if (this.stato.stato !== "ok") {
          this.impostaStato("persa", this.stato.tentativo);
        }
      }, MS_PER_PERSA);
    }
    if (this.stato.stato === "ok") {
      this.impostaStato("riprovo", 0);
    }
  }

  fineProblema() {
    clearTimeout(this.timerPersa);
    this.timerPersa = null;
    this.impostaStato("ok", 0);
  }

  /**
   * The app is back in front (the phone was locked, the network came back): a socket that is down connects again at
   * once, without waiting for the next attempt of the wait that grows.
   * @returns {boolean} True if it started to connect again (the return of the connection will say the rest), false if
   *   the socket is up, or there is none
   */
  assicuraConnessione() {
    if (!this.socket || this.socket.connected) {
      return false;
    }
    this.riconnetti();
    return true;
  }

  /**
   * The player asks to connect again at once, from a clean socket
   */
  riconnetti() {
    if (!this.socket) {
      return;
    }
    clearTimeout(this.timerPersa);
    this.timerPersa = null;
    this.impostaStato("riprovo", 0);
    this.inizioProblema();
    this.socket.disconnect();
    this.socket.connect();
  }

  /**
   * Connect to Socket.IO server
   */
  connect() {
    if (this.socket) {
      return this.socket;
    }

    const socketUrl = getSocketUrl();
    
    this.socket = io(socketUrl, {
      autoConnect: true,
      reconnection: true,
      // No end to the attempts: a phone on a bad network must find the game again when the network comes back.
      // The wait grows from 1 to 10 seconds, so the server is not hammered
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      // A function, so that each new attempt sends the current token
      auth: (cb) => cb({ token: getAccessToken() }),
    });

    this.socket.on("connect", () => {
      // eslint-disable-next-line no-console
      console.log("🔌 Socket connected:", this.socket.id);
      this.fineProblema();
    });

    this.socket.on("disconnect", (reason) => {
      // eslint-disable-next-line no-console
      console.log("🔌 Socket disconnected:", reason);
      // The app asked for it (logout): nothing is wrong
      if (reason === "io client disconnect") {
        return;
      }
      this.inizioProblema();
      // The server closed the connection: the socket does not try again by itself, so it is done here
      if (reason === "io server disconnect") {
        this.socket?.connect();
      }
    });

    this.socket.on("connect_error", (error) => {
      if (error.message === "Unauthorized") {
        this.reconnectWithNewToken();
        return;
      }
      console.error("Socket connection error:", error.message);
      this.inizioProblema();
    });

    // The attempts of the reconnection are told by the manager of the connection, not by the socket
    this.socket.io?.on?.("reconnect_attempt", (tentativo) => {
      this.inizioProblema();
      this.impostaStato(this.stato.stato === "persa" ? "persa" : "riprovo", tentativo);
    });

    return this.socket;
  }

  /**
   * The server refuses a connection with an expired token and does not retry on
   * its own: renew the token once, then connect again.
   */
  async reconnectWithNewToken() {
    const socket = this.socket;
    if (this.renewing || !socket) {
      return;
    }

    this.renewing = true;
    try {
      const token = await refreshAccessToken();
      if (token && this.socket === socket) {
        socket.connect();
      }
    } catch (error) {
      console.error("Socket connection error:", error.message);
    } finally {
      this.renewing = false;
    }
  }

  /**
   * Disconnect from server
   */
  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.listeners.clear();
    }
    // Closed on purpose (logout): there is no problem to wait for
    this.fineProblema();
  }

  /**
   * Get the socket instance
   * @returns {Socket} Socket.IO instance
   */
  getSocket() {
    if (!this.socket) {
      return this.connect();
    }
    return this.socket;
  }

  /**
   * Emit an event to the server
   * @param {string} event - Event name
   * @param {any} data - Event data
   */
  emit(event, data) {
    if (this.socket?.connected) {
      this.socket.emit(event, data);
    } else {
      console.warn("Socket not connected. Cannot emit:", event);
    }
  }

  /**
   * Subscribe to an event
   * @param {string} event - Event name
   * @param {Function} callback - Event handler
   * @returns {Function} Unsubscribe function
   */
  on(event, callback) {
    if (this.socket) {
      this.socket.on(event, callback);
      
      if (!this.listeners.has(event)) {
        this.listeners.set(event, []);
      }
      this.listeners.get(event).push(callback);

      return () => {
        this.socket?.off(event, callback);
        const eventListeners = this.listeners.get(event);
        if (eventListeners) {
          const index = eventListeners.indexOf(callback);
          if (index > -1) {
            eventListeners.splice(index, 1);
          }
        }
      };
    }
    return () => {};
  }

  /**
   * Remove a specific listener
   * @param {string} event - Event name
   * @param {Function} callback - Event handler
   */
  off(event, callback) {
    if (this.socket) {
      this.socket.off(event, callback);
    }
  }

  /**
   * Join a game room
   * @param {string} gameId - Game ID
   */
  joinGame(gameId) {
    this.emit("joinGame", gameId);
  }

  /**
   * Leave a game room
   * @param {string} gameId - Game ID
   */
  leaveGame(gameId) {
    this.emit("leaveGame", gameId);
  }
}

// Export singleton instance
const socketService = new SocketService();
export default socketService;
