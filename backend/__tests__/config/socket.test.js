import { SOCKET_SERVER_OPTIONS } from '../../src/config/socket.js';

describe('the options of the Socket.IO server', () => {
  test('a dead connection is found out in less than 20 seconds (the defaults of Socket.IO take up to 45)', () => {
    const { pingInterval, pingTimeout } = SOCKET_SERVER_OPTIONS;

    expect(pingInterval + pingTimeout).toBeLessThan(20_000);
    // Not so short that a slow network is taken for a dead one: the answer has at least a few seconds
    expect(pingTimeout).toBeGreaterThanOrEqual(5_000);
    expect(pingInterval).toBeGreaterThanOrEqual(5_000);
  });

  test('server.js uses them (it is not covered by the tests: this keeps the options from being dropped)', async () => {
    const { readFile } = await import('node:fs/promises');
    const sorgente = await readFile(new URL('../../src/server.js', import.meta.url), 'utf8');

    expect(sorgente).toMatch(/new SocketIO\(server, \{[^}]*\.\.\.SOCKET_SERVER_OPTIONS/s);
  });
});
