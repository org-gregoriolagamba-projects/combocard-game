import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { InstallaApp } from '../../components/common';
import InfoDialog from '../../components/common/InfoDialog';
import * as service from '../../services/installaApp';

vi.mock('../../services/socketService', () => ({
  __esModule: true,
  default: { connect: vi.fn(), disconnect: vi.fn(), getSocket: vi.fn() },
}));

// The browser: what the service says, and the changes
let stato;
let listeners;
const say = (next) => {
  stato = next;
  listeners.forEach((l) => l());
};

vi.mock('../../services/installaApp', () => ({
  getStato: vi.fn(),
  iscriviti: vi.fn(),
  chiediInstallazione: vi.fn(),
  isIos: vi.fn(),
  isStandalone: vi.fn(),
  avviaAscoltoInstallazione: vi.fn(),
}));

const setup = ({ pronto = false, installata = false, ios = false, standalone = false } = {}) => {
  stato = { pronto, installata };
  listeners = new Set();
  service.getStato.mockImplementation(() => stato);
  service.iscriviti.mockImplementation((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  });
  service.isIos.mockReturnValue(ios);
  service.isStandalone.mockReturnValue(standalone);
  service.chiediInstallazione.mockResolvedValue('accepted');
};

describe('InstallaApp', () => {
  test('where the browser can install the app it offers a button, which opens the invitation of the browser', async () => {
    setup({ pronto: true });
    render(<InstallaApp />);

    expect(screen.getByRole('heading', { name: "Installa l'app" })).toBeInTheDocument();
    const button = screen.getByRole('button', { name: "Installa l'app" });
    expect(button.className).toContain('min-h-[44px]');
    fireEvent.click(button);

    expect(service.chiediInstallazione).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(service.chiediInstallazione).toHaveBeenCalled());
  });

  test('says what the app is when it is installed: full screen, with its icon', () => {
    setup({ pronto: true });
    render(<InstallaApp />);

    expect(screen.getByText(/schermo intero/)).toBeInTheDocument();
  });

  test('on iOS there is no button (Safari has no invitation): the steps of "Aggiungi a Home"', () => {
    setup({ ios: true });
    render(<InstallaApp />);

    expect(screen.queryByRole('button', { name: "Installa l'app" })).not.toBeInTheDocument();
    const steps = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(steps).toHaveLength(3);
    expect(steps[0]).toMatch(/Condividi/);
    expect(steps[1]).toMatch(/Aggiungi a Home/);
    expect(steps[2]).toMatch(/Aggiungi/);
  });

  test('an app that is already open as an app has nothing to offer', () => {
    setup({ pronto: true, ios: true, standalone: true });
    const { container } = render(<InstallaApp />);

    expect(container).toBeEmptyDOMElement();
  });

  test('an app that has just been installed is not offered again', () => {
    setup({ pronto: true });
    const { container } = render(<InstallaApp />);

    act(() => say({ pronto: false, installata: true }));

    expect(container).toBeEmptyDOMElement();
  });

  test('where the browser cannot install and it is not iOS (a Firefox on a computer) nothing is shown', () => {
    setup();
    const { container } = render(<InstallaApp />);

    expect(container).toBeEmptyDOMElement();
  });

  test('the invitation appears when the browser says that the app can be installed, even if the dialog is already open', () => {
    setup();
    render(<InstallaApp />);
    expect(screen.queryByRole('button', { name: "Installa l'app" })).not.toBeInTheDocument();

    act(() => say({ pronto: true, installata: false }));

    expect(screen.getByRole('button', { name: "Installa l'app" })).toBeInTheDocument();
  });
});

describe('the invitation is in "Info e contatti"', () => {
  test('the dialog has the section when the app can be installed, and not when it cannot', () => {
    setup({ pronto: true });
    const { unmount } = render(<InfoDialog onClose={() => {}} />);
    expect(screen.getByRole('button', { name: "Installa l'app" })).toBeInTheDocument();
    unmount();

    setup();
    render(<InfoDialog onClose={() => {}} />);
    expect(screen.queryByRole('heading', { name: "Installa l'app" })).not.toBeInTheDocument();
  });
});
