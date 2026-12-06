/**
 * The shutdown of the server (SIGTERM at every deploy, SIGINT at the terminal)
 *
 * Closing Socket.IO also closes the HTTP server, and that waits for every connection to end. A client that keeps polling every
 * second or two never lets its connection go idle: the old process stays alive, listening on nothing, next to the new one, and the
 * browser alternates between the two (the new one does not know the sessions of the old one: "unknown session", 400) until the
 * platform kills the old one. So the open connections are closed at once, and a limit of time ends the process anyway.
 */

/**
 * @param {Object} options
 * @param {Object} options.io - The Socket.IO server (its close also closes the HTTP server)
 * @param {Object} options.server - The HTTP server
 * @param {Function} options.getStore - Returns the store of the moment (it is replaced at startup)
 * @param {Function} options.exit - Ends the process (process.exit)
 * @param {Function} options.log - Writes a line (console.log)
 * @param {number} options.timeoutMs - Limit of time for the whole shutdown (the platform gives about 30 seconds)
 * @returns {Function} async (signal) => void; a second call while it is closing does nothing
 */
export function createShutdown({ io, server, getStore, exit, log, timeoutMs }) {
  let inCorso = false;

  return async (signal) => {
    if (inCorso) {
      return;
    }
    inCorso = true;
    log(`👋 ${signal} received. Shutting down gracefully...`);

    const limite = setTimeout(() => {
      log(`⏱️ The shutdown passed the limit of ${timeoutMs / 1000} seconds: leaving anyway`);
      exit(1);
    }, timeoutMs);
    limite.unref();

    try {
      // Closes the Socket.IO clients and the HTTP server, whose end waits for the connections: they are closed now
      const chiusura = io.close();
      server.closeAllConnections();
      await chiusura;
      await getStore().close();
    } catch (err) {
      clearTimeout(limite);
      log(`❌ Shutdown failed: ${err.message}`);
      exit(1);
      return;
    }

    clearTimeout(limite);
    log("💤 Process terminated");
    exit(0);
  };
}
