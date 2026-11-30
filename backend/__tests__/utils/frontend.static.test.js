/**
 * The frontend served by the backend
 *
 * The build of the frontend is served with the rules that a service worker and a manifest need: the files that must
 * be asked again every time (index.html, sw.js, the manifest, the offline page) say so; the files with a hash
 * are kept for a year; a path that is a file and does not exist is a 404, never the page of the app (the browser
 * would take the HTML for the service worker and refuse it).
 */

import express from 'express';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mountFrontend } from '../../src/utils/frontend.static.js';

describe('mountFrontend', () => {
  let dir;
  let server;
  let base;

  const start = async (files) => {
    dir = mkdtempSync(join(tmpdir(), 'combocard-build-'));
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(join(dir, name, '..'), { recursive: true });
      writeFileSync(join(dir, name), content);
    }
    const app = express();
    app.get('/api/health', (req, res) => res.json({ ok: true }));
    mountFrontend(app, dir);
    // What the real app has after the frontend: the answer to what nobody took
    app.use((req, res) => res.status(404).json({ message: 'not found' }));
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
  };

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });

  const FILES = {
    'index.html': '<!doctype html><title>ComboCard</title>',
    'sw.js': 'self.skipWaiting()',
    'manifest.webmanifest': '{"name":"ComboCard"}',
    'offline.html': '<!doctype html><title>offline</title>',
    'assets/index-abc123.js': 'console.log(1)',
    'carte/bastoni-asso.webp': 'webp',
    'icons/pwa-192.png': 'png',
  };

  test.each(['/', '/index.html', '/sw.js', '/manifest.webmanifest', '/offline.html'])(
    '%s is asked again every time (no-cache)',
    async (path) => {
      await start(FILES);

      const response = await fetch(`${base}${path}`);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toMatch(/no-cache/);
    },
  );

  test('a file with a hash is kept for a year and never asked again', async () => {
    await start(FILES);

    const response = await fetch(`${base}/assets/index-abc123.js`);

    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  test('the images and the icons keep the default of the server: they are asked with their ETag', async () => {
    await start(FILES);

    const response = await fetch(`${base}/carte/bastoni-asso.webp`);

    expect(response.status).toBe(200);
    expect(response.headers.get('etag')).toBeTruthy();
    expect(response.headers.get('cache-control') ?? '').not.toMatch(/immutable/);
  });

  test('a page of the app that does not exist as a file is the page of the app', async () => {
    await start(FILES);

    const response = await fetch(`${base}/una/pagina`);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<title>ComboCard</title>');
    expect(response.headers.get('cache-control')).toMatch(/no-cache/);
  });

  test.each(['/sw.js', '/manifest.webmanifest', '/icons/mancante.png', '/assets/vecchio-9f8e7d.js', '/favicon.ico'])(
    'a file that does not exist (%s) is a 404, not the page of the app',
    async (path) => {
      await start({ 'index.html': FILES['index.html'] });

      const response = await fetch(`${base}${path}`);

      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).not.toMatch(/html/);
      expect(await response.text()).not.toContain('<title>ComboCard</title>');
    },
  );

  test('the API is not the page of the app: what the API does not answer is a 404', async () => {
    await start(FILES);

    expect((await fetch(`${base}/api/health`)).status).toBe(200);
    const missing = await fetch(`${base}/api/non-esiste`);
    expect(missing.status).toBe(404);
    expect(await missing.text()).not.toContain('<title>ComboCard</title>');
  });
});
