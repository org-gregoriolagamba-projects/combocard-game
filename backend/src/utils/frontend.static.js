/**
 * The frontend served by the backend (production)
 *
 * The build of the frontend is served with the rules that an installable app needs:
 * - index.html, sw.js, the manifest and the offline page are asked again every time (no-cache): a deploy is seen at
 *   once, and a service worker that stayed in the cache for days would never be replaced;
 * - the files in assets/ have a hash in their name and never change: kept for a year;
 * - the other files (images, icons) keep the default of the server, with their ETag;
 * - a path that looks like a file (it has an extension) and does not exist is a 404, never the page of the app: the
 *   browser would take that HTML for a service worker or an icon, refuse it, and the app would not install.
 */

import express from "express";
import path from "node:path";

const MUST_REVALIDATE = new Set(["index.html", "sw.js", "manifest.webmanifest", "offline.html"]);
const HAS_EXTENSION = /\.[A-Za-z0-9]+$/;

// Set after the file is found: its name says how it may be kept
function setCacheHeaders(res, filePath) {
  if (MUST_REVALIDATE.has(path.basename(filePath))) {
    res.setHeader("Cache-Control", "no-cache");
  } else if (filePath.split(path.sep).includes("assets")) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  }
}

/**
 * Serve the build of the frontend and the page of the app for every other route
 * @param {Object} app - Express app
 * @param {string} staticPath - The folder of the build
 */
export function mountFrontend(app, staticPath) {
  app.use(express.static(staticPath, { setHeaders: setCacheHeaders }));

  app.get("/{*splat}", (req, res, next) => {
    // The API has its own answers, and a file that does not exist is not the page of the app
    if (req.path === "/api" || req.path.startsWith("/api/") || HAS_EXTENSION.test(req.path)) {
      return next();
    }
    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(path.join(staticPath, "index.html"));
  });
}
