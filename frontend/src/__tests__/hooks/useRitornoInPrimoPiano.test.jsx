import { renderHook, act } from '@testing-library/react';
import { useRitornoInPrimoPiano } from '../../hooks/useRitornoInPrimoPiano';

const visibilita = (stato) => {
  Object.defineProperty(document, 'visibilityState', { value: stato, configurable: true });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};
const pageshow = (persisted) =>
  act(() => {
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
  });
const online = () =>
  act(() => {
    window.dispatchEvent(new Event('online'));
  });

describe('useRitornoInPrimoPiano: the app is back in front', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-01-01T10:00:00Z') });
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('a page that comes back after a while is a return, and it says how long it was away', () => {
    const onRitorno = vi.fn();
    renderHook(() => useRitornoInPrimoPiano(onRitorno));

    visibilita('hidden');
    vi.advanceTimersByTime(20_000);
    visibilita('visible');

    expect(onRitorno).toHaveBeenCalledTimes(1);
    expect(onRitorno).toHaveBeenCalledWith({ motivo: 'visibile', assenteMs: 20_000 });
  });

  test('a lapse of a moment (a notification pulled down) is not a return', () => {
    const onRitorno = vi.fn();
    renderHook(() => useRitornoInPrimoPiano(onRitorno));

    visibilita('hidden');
    vi.advanceTimersByTime(2_000);
    visibilita('visible');

    expect(onRitorno).not.toHaveBeenCalled();
  });

  test('the threshold is a setting', () => {
    const onRitorno = vi.fn();
    renderHook(() => useRitornoInPrimoPiano(onRitorno, { sogliaMs: 1_000 }));

    visibilita('hidden');
    vi.advanceTimersByTime(1_500);
    visibilita('visible');

    expect(onRitorno).toHaveBeenCalledTimes(1);
  });

  test('becoming visible without ever having been hidden is nothing', () => {
    const onRitorno = vi.fn();
    renderHook(() => useRitornoInPrimoPiano(onRitorno));

    visibilita('visible');

    expect(onRitorno).not.toHaveBeenCalled();
  });

  test('the network that comes back is a return', () => {
    const onRitorno = vi.fn();
    renderHook(() => useRitornoInPrimoPiano(onRitorno));

    online();

    expect(onRitorno).toHaveBeenCalledWith({ motivo: 'online' });
  });

  test('a page that comes from the back-forward cache is a return; a page that loads is not', () => {
    const onRitorno = vi.fn();
    renderHook(() => useRitornoInPrimoPiano(onRitorno));

    pageshow(false);
    expect(onRitorno).not.toHaveBeenCalled();
    pageshow(true);

    expect(onRitorno).toHaveBeenCalledWith({ motivo: 'pageshow' });
  });

  test('two signals of the same return (visible and online together) are one return', () => {
    const onRitorno = vi.fn();
    renderHook(() => useRitornoInPrimoPiano(onRitorno));

    visibilita('hidden');
    vi.advanceTimersByTime(30_000);
    visibilita('visible');
    online();

    expect(onRitorno).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_500);
    online();
    expect(onRitorno).toHaveBeenCalledTimes(2);
  });

  test('when it is not active it listens to nothing', () => {
    const onRitorno = vi.fn();
    renderHook(() => useRitornoInPrimoPiano(onRitorno, { attivo: false }));

    visibilita('hidden');
    vi.advanceTimersByTime(30_000);
    visibilita('visible');
    online();
    pageshow(true);

    expect(onRitorno).not.toHaveBeenCalled();
  });

  test('it stops listening when the component goes away', () => {
    const onRitorno = vi.fn();
    const { unmount } = renderHook(() => useRitornoInPrimoPiano(onRitorno));

    unmount();
    online();

    expect(onRitorno).not.toHaveBeenCalled();
  });

  test('it calls the latest function it was given, without listening again', () => {
    const first = vi.fn();
    const second = vi.fn();
    const add = vi.spyOn(window, 'addEventListener');
    const { rerender } = renderHook(({ fn }) => useRitornoInPrimoPiano(fn), { initialProps: { fn: first } });
    const listeners = add.mock.calls.length;

    rerender({ fn: second });
    online();

    expect(add.mock.calls.length).toBe(listeners);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
