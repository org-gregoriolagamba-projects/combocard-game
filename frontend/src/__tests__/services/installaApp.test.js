/**
 * The invitation to install the app: what the browser says
 *
 * Chrome (Android and desktop) sends `beforeinstallprompt` early, once, and only if the app can be installed: the
 * service keeps the event until the player asks (the dialog opens much later), and forgets it when the app is
 * installed or the player has chosen. iOS sends nothing: the service only knows that it is iOS and that the app is not
 * open as an app yet.
 */

const load = async () => {
  vi.resetModules();
  return import('../../services/installaApp');
};

const evento = (outcome = 'accepted') => {
  const e = new Event('beforeinstallprompt', { cancelable: true });
  e.prompt = vi.fn().mockResolvedValue(undefined);
  e.userChoice = Promise.resolve({ outcome });
  return e;
};

const mediaStandalone = (matches) => {
  window.matchMedia = vi.fn().mockImplementation((query) => ({ matches: query === '(display-mode: standalone)' && matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
};

describe('installaApp: the event of the browser', () => {
  test('nothing is ready before the browser says that the app can be installed', async () => {
    const service = await load();
    service.avviaAscoltoInstallazione();

    expect(service.getStato()).toEqual({ pronto: false, installata: false });
  });

  test('the event is kept (and the mini bar of the browser is not shown by itself) until the player asks', async () => {
    const service = await load();
    service.avviaAscoltoInstallazione();
    const e = evento();

    window.dispatchEvent(e);

    expect(e.defaultPrevented).toBe(true);
    expect(service.getStato().pronto).toBe(true);
    expect(e.prompt).not.toHaveBeenCalled();
  });

  test('"chiediInstallazione" opens the invitation of the browser, says what the player chose and forgets the event', async () => {
    const service = await load();
    service.avviaAscoltoInstallazione();
    const e = evento('dismissed');
    window.dispatchEvent(e);

    const outcome = await service.chiediInstallazione();

    expect(e.prompt).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('dismissed');
    // An event can be used once: after the choice the browser sends a new one if it wants to
    expect(service.getStato().pronto).toBe(false);
  });

  test('without the event there is nothing to ask: no error', async () => {
    const service = await load();
    service.avviaAscoltoInstallazione();

    await expect(service.chiediInstallazione()).resolves.toBeNull();
  });

  test('an app that has been installed is not offered again', async () => {
    const service = await load();
    service.avviaAscoltoInstallazione();
    window.dispatchEvent(evento());

    window.dispatchEvent(new Event('appinstalled'));

    expect(service.getStato()).toEqual({ pronto: false, installata: true });
  });

  test('the listeners are put once, however many times the app starts them', async () => {
    const service = await load();
    const add = vi.spyOn(window, 'addEventListener');

    service.avviaAscoltoInstallazione();
    service.avviaAscoltoInstallazione();

    expect(add.mock.calls.filter(([name]) => name === 'beforeinstallprompt')).toHaveLength(1);
  });

  test('who is listening is told of every change, and can stop', async () => {
    const service = await load();
    service.avviaAscoltoInstallazione();
    const heard = vi.fn();
    const stop = service.iscriviti(heard);

    window.dispatchEvent(evento());
    expect(heard).toHaveBeenCalledTimes(1);

    stop();
    window.dispatchEvent(new Event('appinstalled'));
    expect(heard).toHaveBeenCalledTimes(1);
  });

  test('the state is the same object while nothing changes (a component must not draw again for nothing)', async () => {
    const service = await load();
    service.avviaAscoltoInstallazione();

    expect(service.getStato()).toBe(service.getStato());
  });
});

describe('installaApp: where the app is', () => {
  test.each([
    ['an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', 'iPhone', 0, true],
    ['an iPad', 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1', 'iPad', 5, true],
    ['an iPad that says it is a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15', 'MacIntel', 5, true],
    ['a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15', 'MacIntel', 0, false],
    ['an Android phone', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'Linux armv8l', 5, false],
  ])('%s: iOS is %s', async (_name, userAgent, platform, touchPoints, expected) => {
    const service = await load();
    // jsdom does not have all of them: they are defined on the object, and taken away after
    for (const [name, value] of Object.entries({ userAgent, platform, maxTouchPoints: touchPoints })) {
      Object.defineProperty(navigator, name, { value, configurable: true });
    }

    expect(service.isIos()).toBe(expected);

    for (const name of ['userAgent', 'platform', 'maxTouchPoints']) {
      delete navigator[name];
    }
  });

  test('the app is open as an app (standalone) with the media query, or with navigator.standalone of iOS', async () => {
    const service = await load();

    mediaStandalone(false);
    expect(service.isStandalone()).toBe(false);
    mediaStandalone(true);
    expect(service.isStandalone()).toBe(true);
    mediaStandalone(false);
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    expect(service.isStandalone()).toBe(true);
    delete navigator.standalone;
  });

  test('a browser without matchMedia is not standalone, and does not fail', async () => {
    const service = await load();
    const saved = window.matchMedia;
    window.matchMedia = undefined;

    expect(service.isStandalone()).toBe(false);

    window.matchMedia = saved;
  });
});
