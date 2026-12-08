/**
 * The options of the Socket.IO server about how a dead connection is found out
 *
 * A phone on a Wi-Fi that sleeps, or one that the system holds back (a battery saver), may keep a connection that is dead without
 * saying so: the server keeps sending, nothing arrives, and the player sees the cards late until the connection is declared lost.
 * With the defaults of Socket.IO (a ping every 25 s, 20 s to answer) that is up to 45 seconds, about five draws at the usual wait.
 * Here: a ping every 10 s and 8 s to answer, so a dead connection is found in at most 18 seconds and the client connects again.
 * The client takes both values from the server at the handshake, so nothing is set there.
 */

export const SOCKET_SERVER_OPTIONS = {
  pingInterval: 10_000,
  pingTimeout: 8_000,
};
