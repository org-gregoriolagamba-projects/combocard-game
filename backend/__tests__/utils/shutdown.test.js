/**
 * The shutdown of the server (SIGTERM at every deploy)
 *
 * The old process must go away at once: a client that keeps polling keeps its HTTP connection busy, `io.close()` waits for it and the
 * old process stays alive next to the new one; the browser then alternates between the two and gets "unknown session" (400) for a
 * long time. So the open connections are closed, and a limit of time ends the process anyway.
 */

import { jest } from '@jest/globals';
import http from 'node:http';
import { Server as SocketIO } from 'socket.io';
import { createShutdown } from '../../src/utils/shutdown.js';

describe('createShutdown', () => {
  const finti = () => {
    const calls = [];
    const server = { closeAllConnections: jest.fn(() => calls.push('closeAllConnections')) };
    let finisci;
    // io.close() is done only when the connections are closed, like a server that waits for a client that keeps polling
    const io = {
      close: jest.fn(() => {
        calls.push('io.close');
        return new Promise((resolve) => { finisci = () => { calls.push('io closed'); resolve(); }; });
      }),
    };
    const store = { close: jest.fn(async () => { calls.push('store.close'); }) };
    server.closeAllConnections.mockImplementation(() => { calls.push('closeAllConnections'); finisci?.(); });
    const exit = jest.fn();
    const log = jest.fn();
    return { calls, server, io, store, exit, log };
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('closes the open connections right after it starts closing, then saves, then exits with 0', async () => {
    const { calls, server, io, store, exit, log } = finti();
    const shutdown = createShutdown({ io, server, getStore: () => store, exit, log, timeoutMs: 10_000 });

    await shutdown('SIGTERM');

    expect(calls).toEqual(['io.close', 'closeAllConnections', 'io closed', 'store.close']);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('SIGTERM'));
  });

  test('the store is the one of the moment of the signal (it is replaced at startup)', async () => {
    const { server, io, exit, log } = finti();
    const primo = { close: jest.fn() };
    const secondo = { close: jest.fn() };
    let corrente = primo;
    const shutdown = createShutdown({ io, server, getStore: () => corrente, exit, log, timeoutMs: 10_000 });
    corrente = secondo;

    await shutdown('SIGINT');

    expect(primo.close).not.toHaveBeenCalled();
    expect(secondo.close).toHaveBeenCalledTimes(1);
  });

  test('a second signal while it is closing does nothing', async () => {
    const { server, io, store, exit, log } = finti();
    const shutdown = createShutdown({ io, server, getStore: () => store, exit, log, timeoutMs: 10_000 });

    await Promise.all([shutdown('SIGTERM'), shutdown('SIGINT')]);

    expect(io.close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  test('if closing never ends, the process leaves anyway after the limit, with 1, and says so', async () => {
    const { server, io, store, exit, log } = finti();
    server.closeAllConnections.mockImplementation(() => {});
    const shutdown = createShutdown({ io, server, getStore: () => store, exit, log, timeoutMs: 5000 });

    shutdown('SIGTERM');
    await jest.advanceTimersByTimeAsync(4999);
    expect(exit).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);

    expect(exit).toHaveBeenCalledWith(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('limit'));
  });

  test('after a clean closing the limit does not fire later', async () => {
    const { server, io, store, exit, log } = finti();
    const shutdown = createShutdown({ io, server, getStore: () => store, exit, log, timeoutMs: 5000 });

    await shutdown('SIGTERM');
    await jest.advanceTimersByTimeAsync(10_000);

    expect(exit).toHaveBeenCalledTimes(1);
  });

  test('if saving fails it says so and leaves with 1, not with a rejection nobody catches', async () => {
    const { server, io, store, exit, log } = finti();
    store.close.mockRejectedValue(new Error('disco pieno'));
    const shutdown = createShutdown({ io, server, getStore: () => store, exit, log, timeoutMs: 10_000 });

    await shutdown('SIGTERM');

    expect(exit).toHaveBeenCalledWith(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('disco pieno'));
  });
});

// The real thing, with a real HTTP server and a client like the browser: it does the handshake of Socket.IO and then keeps a long
// polling request waiting (a busy connection that is not idle, which closeIdleConnections of Node does not close)
describe('with a real server and a client that keeps a long polling request waiting', () => {
  test('the server is closed anyway', async () => {
    const server = http.createServer();
    const io = new SocketIO(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
    const get = (path) =>
      new Promise((resolve) => {
        const req = http.get({ host: '127.0.0.1', port, path, agent }, (res) => {
          let corpo = '';
          res.on('data', (pezzo) => { corpo += pezzo; });
          res.on('end', () => resolve(corpo));
          res.on('error', () => resolve(''));
        });
        req.on('error', () => resolve(''));
      });
    // The handshake gives the session; the next request on it waits for the server to have something to say (up to the ping)
    const apertura = await get('/socket.io/?EIO=4&transport=polling');
    const sid = JSON.parse(apertura.slice(1)).sid;
    const attesa = get(`/socket.io/?EIO=4&transport=polling&sid=${sid}`);
    await new Promise((resolve) => setTimeout(resolve, 100));

    const codice = await new Promise((resolve) => {
      const shutdown = createShutdown({ io, server, getStore: () => ({ close: async () => {} }), exit: resolve, log: () => {}, timeoutMs: 3000 });
      shutdown('SIGTERM');
    });
    agent.destroy();
    await attesa;

    expect(codice).toBe(0);
  }, 10_000);
});
