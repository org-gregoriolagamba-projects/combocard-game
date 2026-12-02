import { renderHook, act } from '@testing-library/react';
import { useRilettura } from '../../hooks/useRilettura';

const visibilita = (stato) => {
  Object.defineProperty(document, 'visibilityState', { value: stato, configurable: true });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};
const passa = (ms) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('useRilettura: read again, by itself, while the page is in front', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-01-01T10:00:00Z') });
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('reads again every interval, and not before', () => {
    const rileggi = vi.fn();
    renderHook(() => useRilettura(rileggi, { ogniSecondi: 10 }));

    passa(9_000);
    expect(rileggi).not.toHaveBeenCalled();
    passa(1_000);
    expect(rileggi).toHaveBeenCalledTimes(1);
    passa(10_000);
    expect(rileggi).toHaveBeenCalledTimes(2);
  });

  test('does not read while the page is hidden, and reads as soon as it is in front again', () => {
    const rileggi = vi.fn();
    renderHook(() => useRilettura(rileggi, { ogniSecondi: 10 }));

    visibilita('hidden');
    passa(35_000);
    expect(rileggi).not.toHaveBeenCalled();

    visibilita('visible');
    expect(rileggi).toHaveBeenCalledTimes(1);
  });

  test('does not read while the connection is down, and reads when it comes back', () => {
    const rileggi = vi.fn();
    renderHook(() => useRilettura(rileggi, { ogniSecondi: 10 }));
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true });

    passa(30_000);
    expect(rileggi).not.toHaveBeenCalled();

    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(rileggi).toHaveBeenCalledTimes(1);
  });

  test('stops when it is not active, and when the component goes away', () => {
    const rileggi = vi.fn();
    const { rerender, unmount } = renderHook(({ attivo }) => useRilettura(rileggi, { ogniSecondi: 10, attivo }), {
      initialProps: { attivo: false },
    });

    passa(30_000);
    expect(rileggi).not.toHaveBeenCalled();

    rerender({ attivo: true });
    passa(10_000);
    expect(rileggi).toHaveBeenCalledTimes(1);

    unmount();
    passa(30_000);
    expect(rileggi).toHaveBeenCalledTimes(1);
  });

  test('calls the latest function, without starting the timer again every time it changes', () => {
    const prima = vi.fn();
    const dopo = vi.fn();
    const { rerender } = renderHook(({ fn }) => useRilettura(fn, { ogniSecondi: 10 }), { initialProps: { fn: prima } });

    passa(6_000);
    rerender({ fn: dopo });
    passa(4_000);

    expect(prima).not.toHaveBeenCalled();
    expect(dopo).toHaveBeenCalledTimes(1);
  });
});
