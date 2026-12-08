import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Diagnostica } from '../../components/common';
import InfoDialog from '../../components/common/InfoDialog';
import { raccogliDiagnostica } from '../../services/diagnostica';
import { copyText } from '../../utils/clipboard.utils';

vi.mock('../../services/diagnostica');
vi.mock('../../utils/clipboard.utils');
vi.mock('../../services/socketService', () => ({ default: { connect: vi.fn(), disconnect: vi.fn(), getSocket: vi.fn() } }));

const TESTO = 'Diagnostica ComboCard\nVersione: 3.9.1';

describe('Diagnostica: the player who sees the game late measures and sends', () => {
  beforeEach(() => {
    raccogliDiagnostica.mockResolvedValue(TESTO);
    copyText.mockResolvedValue(true);
  });

  test('closed it is one line, with its question; opened it says what it does and that nothing is sent by itself', () => {
    render(<Diagnostica />);
    const apri = screen.getByRole('button', { name: /Problemi di collegamento/ });
    expect(apri).toHaveAttribute('aria-expanded', 'false');
    // Closed, the panel is hidden: the readers of the screen do not find its button
    expect(screen.queryByRole('button', { name: 'Misura e copia' })).not.toBeInTheDocument();

    fireEvent.click(apri);

    expect(apri).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Misura e copia' })).toBeVisible();
    expect(screen.getByText(/non viene inviato niente/i)).toBeInTheDocument();
  });

  test('"Misura e copia" measures the server, makes the text, copies it and shows it', async () => {
    render(<Diagnostica />);
    fireEvent.click(screen.getByRole('button', { name: /Problemi di collegamento/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Misura e copia' }));

    expect(await screen.findByText(/Versione: 3.9.1/)).toBeInTheDocument();
    expect(raccogliDiagnostica).toHaveBeenCalled();
    expect(copyText).toHaveBeenCalledWith(TESTO);
    expect(screen.getByRole('status')).toHaveTextContent(/copiat/i);
  });

  test('while it measures the button waits, and says so', async () => {
    let finisci;
    raccogliDiagnostica.mockReturnValue(new Promise((resolve) => { finisci = resolve; }));
    render(<Diagnostica />);
    fireEvent.click(screen.getByRole('button', { name: /Problemi di collegamento/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Misura e copia' }));

    expect(screen.getByRole('button', { name: /Misuro/ })).toBeDisabled();
    finisci(TESTO);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Misura e copia' })).toBeEnabled());
  });

  test('where it cannot copy the text stays on the screen and says how to copy it by hand', async () => {
    copyText.mockResolvedValue(false);
    render(<Diagnostica />);
    fireEvent.click(screen.getByRole('button', { name: /Problemi di collegamento/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Misura e copia' }));

    expect(await screen.findByText(/Versione: 3.9.1/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/tieni premuto sul testo/i);
  });

  test('the buttons are easy to tap', () => {
    render(<Diagnostica />);
    fireEvent.click(screen.getByRole('button', { name: /Problemi di collegamento/ }));

    expect(screen.getByRole('button', { name: /Problemi di collegamento/ }).className).toContain('min-h-[44px]');
    expect(screen.getByRole('button', { name: 'Misura e copia' }).className).toContain('min-h-[44px]');
  });

  test('"Info e contatti" has it', () => {
    render(<InfoDialog onClose={() => {}} />);

    expect(screen.getByRole('button', { name: /Problemi di collegamento/ })).toBeInTheDocument();
  });
});
