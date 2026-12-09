/**
 * The connection of the game, as the player lives it
 *
 * The socket never gives up by itself and says in which state it is: ok, riprovo (it lost the connection and
 * tries again, with the number of the attempt) or persa (more than 30 seconds without a connection: the
 * screen offers "Ricollegati"). A listener hears every change.
 */

import { io } from 'socket.io-client';
import socketService from '../../services/socketService';
import { refreshAccessToken } from '../../services/api';

vi.mock('socket.io-client', () => ({ io: vi.fn() }));
vi.mock('../../services/api', () => ({ getAccessToken: vi.fn(() => 't'), refreshAccessToken: vi.fn() }));

// A socket that remembers its handlers, and a manager (socket.io) for the events of the reconnection
const makeSocket = () => {
  const handlers = {};
  const managerHandlers = {};
  const socket = {
    connected: false,
    on: vi.fn((event, handler) => { handlers[event] = handler; }),
    off: vi.fn(),
    emit: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    removeAllListeners: vi.fn(),
    io: { on: vi.fn((event, handler) => { managerHandlers[event] = handler; }) },
  };
  return { socket, fire: (event, ...args) => handlers[event]?.(...args), fireManager: (event, ...args) => managerHandlers[event]?.(...args) };
};

describe('the state of the connection', () => {
  let fake;
  let states;
  let stop;

  beforeEach(() => {
    vi.useFakeTimers();
    socketService.disconnect();
    fake = makeSocket();
    io.mockReturnValue(fake.socket);
    states = [];
    stop = socketService.onStato((stato) => states.push(stato));
    socketService.connect();
  });

  afterEach(() => {
    stop();
    socketService.disconnect();
    vi.useRealTimers();
  });

  test('connects with no end to the attempts, and a wait that grows from 1 to 10 seconds', () => {
    const options = io.mock.calls.at(-1)[1];

    expect(options.reconnection).toBe(true);
    expect(options.reconnectionAttempts).toBe(Infinity);
    expect(options.reconnectionDelay).toBe(1000);
    expect(options.reconnectionDelayMax).toBe(10000);
  });

  test('starts ok', () => {
    expect(socketService.getStato()).toEqual({ stato: 'ok', tentativo: 0 });
  });

  test('losing the connection is "riprovo", and every attempt says its number', () => {
    fake.fire('disconnect', 'transport close');
    expect(socketService.getStato()).toEqual({ stato: 'riprovo', tentativo: 0 });

    fake.fireManager('reconnect_attempt', 3);

    expect(socketService.getStato()).toEqual({ stato: 'riprovo', tentativo: 3 });
    expect(states.at(-1)).toEqual({ stato: 'riprovo', tentativo: 3 });
  });

  test('coming back is ok again, and the attempts start over', () => {
    fake.fire('disconnect', 'transport close');
    fake.fireManager('reconnect_attempt', 2);

    fake.fire('connect');

    expect(socketService.getStato()).toEqual({ stato: 'ok', tentativo: 0 });
  });

  test('after 30 seconds without a connection it is "persa", and it keeps trying', () => {
    fake.fire('disconnect', 'ping timeout');

    vi.advanceTimersByTime(29_000);
    expect(socketService.getStato().stato).toBe('riprovo');
    vi.advanceTimersByTime(1_500);

    expect(socketService.getStato().stato).toBe('persa');
    fake.fire('connect');
    expect(socketService.getStato().stato).toBe('ok');
  });

  test('a connection that comes back before the 30 seconds cancels the wait', () => {
    fake.fire('disconnect', 'transport close');
    vi.advanceTimersByTime(10_000);
    fake.fire('connect');

    vi.advanceTimersByTime(60_000);

    expect(socketService.getStato().stato).toBe('ok');
  });

  test('when the server closes the connection it connects again by hand: the socket would not', () => {
    fake.fire('disconnect', 'io server disconnect');

    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
    expect(socketService.getStato().stato).toBe('riprovo');
  });

  test('a disconnection that the app asked for is not a problem', () => {
    fake.fire('disconnect', 'io client disconnect');

    expect(socketService.getStato().stato).toBe('ok');
    expect(fake.socket.connect).not.toHaveBeenCalled();
  });

  test('a connection that cannot be made (the server is down) is "riprovo" too', () => {
    fake.fire('connect_error', new Error('xhr poll error'));

    expect(socketService.getStato().stato).toBe('riprovo');
  });

  test('"Ricollegati" connects again at once, from a clean socket', () => {
    fake.fire('disconnect', 'ping timeout');
    vi.advanceTimersByTime(31_000);

    socketService.riconnetti();

    expect(fake.socket.disconnect).toHaveBeenCalled();
    expect(fake.socket.connect).toHaveBeenCalled();
    expect(socketService.getStato().stato).toBe('riprovo');
  });

  describe('assicuraConnessione: the app is back in front', () => {
    test('with the socket connected it does nothing and says so', () => {
      fake.socket.connected = true;

      expect(socketService.assicuraConnessione()).toBe(false);
      expect(fake.socket.disconnect).not.toHaveBeenCalled();
      expect(fake.socket.connect).not.toHaveBeenCalled();
    });

    test('with the socket down it connects again at once, without waiting for the next attempt, and says so', () => {
      fake.fire('disconnect', 'transport close');
      fake.socket.connected = false;

      expect(socketService.assicuraConnessione()).toBe(true);

      expect(fake.socket.disconnect).toHaveBeenCalled();
      expect(fake.socket.connect).toHaveBeenCalled();
      expect(socketService.getStato().stato).toBe('riprovo');
    });

    test('without a socket (nobody is logged in) there is nothing to do', () => {
      socketService.disconnect();

      expect(socketService.assicuraConnessione()).toBe(false);
    });
  });

  test('closing the service puts the state back to ok and stops the wait', () => {
    fake.fire('disconnect', 'transport close');

    socketService.disconnect();
    vi.advanceTimersByTime(60_000);

    expect(socketService.getStato()).toEqual({ stato: 'ok', tentativo: 0 });
  });

  test('a listener is not told twice the same state', () => {
    fake.fire('disconnect', 'transport close');
    fake.fire('disconnect', 'transport close');

    expect(states.filter((s) => s.stato === 'riprovo')).toHaveLength(1);
  });

  test('the listener that is removed hears nothing more', () => {
    stop();
    fake.fire('disconnect', 'transport close');

    expect(states).toEqual([]);
  });
});

describe('what the socket says for the diagnostics', () => {
  let fake;
  beforeEach(() => {
    socketService.disconnect();
    fake = makeSocket();
    fake.socket.io.engine = { transport: { name: 'polling' } };
    io.mockReturnValue(fake.socket);
    socketService.connect();
  });
  afterEach(() => socketService.disconnect());

  test('the transport in use (websocket or polling), the state, how many times it tried again and why it was last closed', () => {
    expect(socketService.getDiagnostica()).toEqual({ trasporto: 'polling', stato: 'ok', tentativo: 0, riconnessioni: 0, ultimaDisconnessione: null, pausaMassimaPingMs: null });

    fake.fire('disconnect', 'transport close');
    fake.fireManager('reconnect_attempt', 1);
    fake.fireManager('reconnect_attempt', 2);
    fake.socket.io.engine.transport.name = 'websocket';

    expect(socketService.getDiagnostica()).toMatchObject({ trasporto: 'websocket', stato: 'riprovo', tentativo: 2, riconnessioni: 2, ultimaDisconnessione: 'transport close' });
  });

  test('the longest wait between two pings of the server: a connection that stalls shows it (the server pings every 10 s)', () => {
    vi.useFakeTimers({ now: 0 });
    fake.fireManager('ping');
    vi.setSystemTime(10_000);
    fake.fireManager('ping');
    vi.setSystemTime(41_000);
    fake.fireManager('ping');
    vi.setSystemTime(51_000);
    fake.fireManager('ping');

    expect(socketService.getDiagnostica().pausaMassimaPingMs).toBe(31_000);
    vi.useRealTimers();
  });

  test('a connection that is lost and comes back does not count its time away as a wait of the server', () => {
    vi.useFakeTimers({ now: 0 });
    fake.fireManager('ping');
    vi.setSystemTime(10_000);
    fake.fireManager('ping');
    fake.fire('disconnect', 'transport close');
    vi.setSystemTime(100_000);
    fake.fireManager('ping');
    vi.setSystemTime(110_000);
    fake.fireManager('ping');

    expect(socketService.getDiagnostica().pausaMassimaPingMs).toBe(10_000);
    vi.useRealTimers();
  });

  test('a logout is not a problem: the reason of a disconnection asked by the app is not kept', () => {
    fake.fire('disconnect', 'io client disconnect');

    expect(socketService.getDiagnostica().ultimaDisconnessione).toBeNull();
  });

  test('without a socket it says nothing', () => {
    socketService.disconnect();

    expect(socketService.getDiagnostica()).toBeNull();
  });

  test('a socket that has no engine yet (it is not connected) has no transport, and nothing fails', () => {
    socketService.disconnect();
    const senza = makeSocket();
    io.mockReturnValue(senza.socket);
    socketService.connect();

    expect(socketService.getDiagnostica().trasporto).toBeNull();
  });
});

describe('the token that expired while the phone was asleep', () => {
  let fake;
  let states;
  let stop;
  const scaduto = () => fake.fire('connect_error', new Error('Unauthorized'));
  // The renewal is a promise: let it settle
  const lascia = () => vi.advanceTimersByTimeAsync(0);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(refreshAccessToken).mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    socketService.disconnect();
    fake = makeSocket();
    io.mockReturnValue(fake.socket);
    states = [];
    stop = socketService.onStato((stato) => states.push(stato));
    socketService.connect();
  });

  afterEach(() => {
    stop();
    socketService.disconnect();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('the token is renewed and the socket connects again', async () => {
    vi.mocked(refreshAccessToken).mockResolvedValue('nuovo');

    scaduto();
    await lascia();

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
  });

  test('if the renewal fails (the network is weak) the socket does not stay dead: it tries again, and the screen says so', async () => {
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new Error('Failed to fetch')).mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue('nuovo');

    scaduto();
    await lascia();
    expect(socketService.getStato()).toEqual({ stato: 'riprovo', tentativo: 1 });
    expect(fake.socket.connect).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(refreshAccessToken).toHaveBeenCalledTimes(2);
    expect(socketService.getStato()).toEqual({ stato: 'riprovo', tentativo: 2 });

    await vi.advanceTimersByTimeAsync(2000);
    expect(refreshAccessToken).toHaveBeenCalledTimes(3);
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
  });

  test('the wait grows (1, 2, 4, 8 seconds) up to 10, and the attempts do not end', async () => {
    vi.mocked(refreshAccessToken).mockRejectedValue(new Error('Failed to fetch'));

    scaduto();
    await lascia();
    for (const attesa of [1000, 2000, 4000, 8000, 10000, 10000]) {
      const prima = vi.mocked(refreshAccessToken).mock.calls.length;
      await vi.advanceTimersByTimeAsync(attesa - 1);
      expect(vi.mocked(refreshAccessToken).mock.calls.length).toBe(prima);
      await vi.advanceTimersByTimeAsync(1);
      expect(vi.mocked(refreshAccessToken).mock.calls.length).toBe(prima + 1);
    }
  });

  test('after 30 seconds without a connection the screen offers "Ricollegati" (the renewals go on)', async () => {
    vi.mocked(refreshAccessToken).mockRejectedValue(new Error('Failed to fetch'));

    scaduto();
    await vi.advanceTimersByTimeAsync(31_000);

    expect(socketService.getStato().stato).toBe('persa');
  });

  test('if the session is over (no token) it does not try again: the app already took the player to the login', async () => {
    vi.mocked(refreshAccessToken).mockResolvedValue(null);

    scaduto();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(fake.socket.connect).not.toHaveBeenCalled();
  });

  test('a connection that succeeds starts the count again', async () => {
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new Error('x')).mockRejectedValueOnce(new Error('x')).mockResolvedValue('nuovo');
    scaduto();
    await vi.advanceTimersByTimeAsync(3000);
    fake.fire('connect');

    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new Error('x')).mockResolvedValue('nuovo');
    scaduto();
    await lascia();

    expect(socketService.getStato()).toEqual({ stato: 'riprovo', tentativo: 1 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(refreshAccessToken).toHaveBeenCalledTimes(5);
  });

  test('logging out stops the attempts', async () => {
    vi.mocked(refreshAccessToken).mockRejectedValue(new Error('Failed to fetch'));
    scaduto();
    await lascia();

    socketService.disconnect();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  test('"Ricollegati" stops the wait of the renewal: the player asked for a clean connection', async () => {
    vi.mocked(refreshAccessToken).mockRejectedValue(new Error('Failed to fetch'));
    scaduto();
    await lascia();

    socketService.riconnetti();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  test('a socket that is no longer the current one, or that is connected already, is left alone when the wait is over', async () => {
    vi.mocked(refreshAccessToken).mockRejectedValue(new Error('Failed to fetch'));
    scaduto();
    await lascia();
    fake.socket.connected = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);

    fake.socket.connected = false;
    scaduto();
    await lascia();
    const secondo = makeSocket();
    io.mockReturnValue(secondo.socket);
    socketService.socket = secondo.socket;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refreshAccessToken).toHaveBeenCalledTimes(2);
  });

  test('a second refusal while the first renewal is on its way does not start another', async () => {
    let finisci;
    vi.mocked(refreshAccessToken).mockReturnValue(new Promise((resolve) => { finisci = resolve; }));

    scaduto();
    scaduto();
    finisci('nuovo');
    await lascia();

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });
});
