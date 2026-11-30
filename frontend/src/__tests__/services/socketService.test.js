/**
 * The connection of the game, as the player lives it
 *
 * The socket never gives up by itself and says in which state it is: ok, riprovo (it lost the connection and
 * tries again, with the number of the attempt) or persa (more than 30 seconds without a connection: the
 * screen offers "Ricollegati"). A listener hears every change.
 */

import { io } from 'socket.io-client';
import socketService from '../../services/socketService';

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
