/**
 * The pieces: the buttons that are pressed and the grain of the table.
 * jsdom cannot paint, so the CSS is read as text: the rules must be there, with the guards that make them safe.
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BarraAzione } from '../../components/game';

const css = fs.readFileSync(path.resolve(__dirname, '../../styles/index.css'), 'utf8');
const regola = (selettore) => {
  const i = css.indexOf(selettore);
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i) + 1);
};

describe('the CSS of the pieces', () => {
  test('.pezzo has an edge below and goes down 3 px when pressed, but not when disabled', () => {
    expect(regola('.pezzo {')).toMatch(/box-shadow:[^;]*0 4px 0/);
    expect(regola('.pezzo:active:not(:disabled)')).toMatch(/translateY\(3px\)/);
    expect(regola('.pezzo:disabled')).toMatch(/box-shadow:\s*none/);
  });

  test('the gold piece has a gold edge', () => {
    expect(regola('.pezzo-oro')).toMatch(/--pezzo-bordo:\s*#b88a0f/);
  });

  test('.superficie has a thin lip under it, like the edge of a piece, besides its shadow', () => {
    expect(regola('.superficie {')).toMatch(/box-shadow:[^;]*0 8px 0 -4px #05081a/);
  });

  test('.tavolo has a grain that is a quiet layer: small tile, very low alpha, no new file to load', () => {
    const tavolo = regola('.tavolo {');
    expect(tavolo).toMatch(/feTurbulence/);
    expect(tavolo).toMatch(/background-size:[^;]*160px 160px/);
    // The alpha of the grain stays under 8%
    const alfa = Number(tavolo.match(/0 0 0 ([0-9.]+) 0/)?.[1]);
    expect(alfa).toBeGreaterThan(0);
    expect(alfa).toBeLessThanOrEqual(0.08);
  });
});

describe('the buttons of the action bar', () => {
  const props = {
    puoEstrarre: true, chiEstrae: 'Anna', status: 'playing', drawCooldown: 0, jollyMode: null, onDraw: () => {},
    jollyPending: null, onCancelJolly: () => {}, onConfirmJolly: () => {}, onChangeJollyCard: () => {}, onLeave: () => {},
  };

  test('"Estrai Carta" is a gold piece', () => {
    render(<BarraAzione {...props} />);

    const classi = screen.getByRole('button', { name: /Estrai Carta/ }).className;
    expect(classi).toMatch(/\bpezzo\b/);
    expect(classi).toMatch(/\bpezzo-oro\b/);
  });
});
