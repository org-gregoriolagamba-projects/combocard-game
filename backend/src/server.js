/**
 * Main Server Entry Point
 * 
 * This is the primary entry point for the Express application.
 * It initializes all middleware, routes, and socket handlers.
 */

import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import cookieParser from "cookie-parser";
import { Server as SocketIO } from "socket.io";
import { SOCKET_SERVER_OPTIONS } from "./config/socket.js";

import config, { assertAuthConfig } from "./config/index.js";
import mailConfig, { assertMailConfig } from "./config/mail.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { mountFrontend } from "./utils/frontend.static.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { apiLimiter } from "./middleware/rateLimiter.middleware.js";

// Import routes
import { adminRoutes, authRoutes, playerRoutes, gameRoutes, healthRoutes, meRoutes, settingsRoutes, statusRoutes, supportRoutes } from "./routes/index.js";
import { mountTestRoutes } from "./routes/test.routes.js";

// Import socket handlers
import { initializeSocketHandlers } from "./sockets/index.js";
import { riarmaTurni } from "./services/estrazione.service.js";
import { riarmaPause } from "./services/pausa.service.js";
import { riarmaInviti } from "./services/rigioca.service.js";

// Import persistence
import { initializePersistence } from "./db/index.js";
import { loadSettings } from "./services/settings.service.js";
import { loadNotices, armNoticeTimers } from "./services/notices.service.js";
import { createMemoryStore } from "./db/store.js";

// Import CORS utility
import { buildCorsOriginHandler } from "./utils/cors.utils.js";
import { createShutdown } from "./utils/shutdown.js";

// Create Express app and HTTP server
const app = express();
app.set("trust proxy", config.trustProxy);
const server = http.createServer(app);

// Game state - working copy of players and games, written through to the store
const gameState = {
  games: {},
  players: {},
};

// Replaced at startup by the store selected from the configuration
let store = createMemoryStore({ drawCooldownSeconds: config.drawCooldownSeconds });

const corsOriginHandler = buildCorsOriginHandler(config.corsOrigin);

// Create Socket.IO server
const io = new SocketIO(server, {
  // A connection that is dead without saying so is found out sooner than with the defaults (see config/socket.js)
  ...SOCKET_SERVER_OPTIONS,
  cors: {
    origin: corsOriginHandler,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// ========================
// Security Middleware
// ========================
app.use(helmet({
  contentSecurityPolicy: false, // Disable CSP for game assets
}));
app.use(cors({
  origin: corsOriginHandler,
  credentials: true,
}));

// ========================
// Request Processing
// ========================
app.use(compression());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());
// Express 5 leaves req.body undefined when no body is sent; controllers read fields from it
app.use((req, res, next) => {
  req.body ??= {};
  next();
});

// ========================
// Logging
// ========================
if (config.nodeEnv !== "test") {
  app.use(morgan(config.nodeEnv === "production" ? "combined" : "dev"));
}
app.use(requestLogger);

// ========================
// Rate Limiting
// ========================
if (config.nodeEnv === "production") {
  app.use("/api/", apiLimiter);
}

// ========================
// Inject Dependencies
// ========================
app.use((req, res, next) => {
  req.gameState = gameState;
  req.store = store;
  req.io = io;
  next();
});

// ========================
// API Routes
// ========================
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/me", meRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/status", statusRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/players", playerRoutes);
app.use("/api/games", gameRoutes);
// The outbox of the end-to-end tests: only with MAIL_PROVIDER=memory
mountTestRoutes(app, mailConfig.provider);

// Legacy route support (for backward compatibility)
app.use("/api/player", playerRoutes);
app.use("/api/game", gameRoutes);

// ========================
// Static Files (Production)
// ========================
if (config.nodeEnv === "production") {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const staticPath = path.resolve(__dirname, "../../frontend/build");

  // With the cache rules of an installable app, and a 404 for a file that does not exist
  mountFrontend(app, staticPath);
}

// ========================
// Error Handling
// ========================
app.use(notFoundHandler);
app.use(errorHandler);

// ========================
// Socket.IO Handlers
// ========================
initializeSocketHandlers(io, gameState, () => store);

// ========================
// Server Startup
// ========================
const startServer = async () => {
  try {
    assertAuthConfig();
    assertMailConfig();
    if (mailConfig.provider === "memory") {
      console.warn("⚠️ MAIL_PROVIDER=memory: the codes sent by e-mail can be read by anyone through /api/test/outbox. Only for the end-to-end tests.");
    }
  } catch (err) {
    console.error(`❌ Invalid configuration: ${err.message}`);
    process.exit(1);
  }

  try {
    store = await initializePersistence(gameState);
    await loadSettings(store, gameState);
    await loadNotices(store, gameState);
    // The codes that expired long ago are of no use to anybody
    await store.deleteExpiredEmailCodes();
  } catch (err) {
    console.error(`❌ Could not initialize the database: ${err.message}`);
    process.exit(1);
  }

  // The games drawn by turns that were in progress get their timers back
  riarmaTurni(gameState, io, () => store);

  // The games that were paused by their creator stay paused, and the absence of the creator is watched again
  riarmaPause(gameState, io, () => store);

  // The invitations to a rematch that are still valid get their timer back, the ones that ended are closed
  riarmaInviti(gameState, io, () => store);

  // The announcement that was saved with a start or an end in the future gets its timer back
  armNoticeTimers(gameState, io);

  server.listen(config.port, () => {
    console.log(`🎴 COMBOCARD Server running in ${config.nodeEnv} mode on port ${config.port}`);
    console.log(`📡 API available at http://localhost:${config.port}/api`);
    console.log(`🔌 WebSocket server ready`);
  });
};

// Handle uncaught exceptions
process.on("uncaughtException", (err) => {
  console.error("❌ Uncaught Exception:", err);
  process.exit(1);
});

// Handle unhandled promise rejections
process.on("unhandledRejection", (err) => {
  console.error("❌ Unhandled Rejection:", err);
  server.close(() => {
    process.exit(1);
  });
});

// Graceful shutdown: closes the Socket.IO clients, the open connections and the HTTP server, then saves what is pending; with a
// limit of time (see utils/shutdown.js). The store is replaced at startup, so it is read when the signal comes
const shutdown = createShutdown({ io, server, getStore: () => store, exit: process.exit, log: console.log, timeoutMs: 10_000 });

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Start the server
startServer();

export { app, io, gameState };
