/**
 * AdminScreen: the state of the e-mail of every user
 *
 * The admin sees whether the address is verified and a masked form of it, never the whole address.
 */

import React from 'react';
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AdminScreen } from '../../../components/admin';
import { renderWithProviders } from '../../test-utils';
import * as adminService from '../../../services/adminService';
import { adminState, anna, carlo, dario, pageOf } from './fixtures';

vi.mock('../../../services/adminService');

describe('AdminScreen: the e-mail of the users', () => {
  beforeEach(() => {
    adminService.listUsers.mockResolvedValue(
      pageOf([
        { ...anna, email: 'a***@example.com', emailVerified: true },
        { ...carlo, email: 'c***@example.com', emailVerified: false },
        { ...dario, email: null, emailVerified: false },
      ]),
    );
    adminService.listAudit.mockResolvedValue(pageOf([]));
  });

  test('says for each user whether the e-mail is verified, not verified or missing', async () => {
    renderWithProviders(<AdminScreen />, { preloadedState: adminState() });

    const rows = within(await screen.findByRole('list', { name: 'Utenti' })).getAllByRole('listitem');

    expect(rows[0]).toHaveTextContent('E-mail verificata');
    expect(rows[1]).toHaveTextContent('E-mail non verificata');
    expect(rows[2]).toHaveTextContent('Nessuna e-mail');
  });

  test('shows the masked address, not more', async () => {
    renderWithProviders(<AdminScreen />, { preloadedState: adminState() });

    const rows = within(await screen.findByRole('list', { name: 'Utenti' })).getAllByRole('listitem');

    expect(rows[0]).toHaveTextContent('a***@example.com');
    expect(rows[1]).toHaveTextContent('c***@example.com');
  });
});
