import React from 'react';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Mazzo } from '../../components/game';

describe('Mazzo: the pile of the cards that are left', () => {
  test('is decoration: the cards left are said in words next to it', () => {
    const { container } = render(<Mazzo rimaste={25} />);

    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });

  test.each([
    [40, '4'],
    [25, '3'],
    [12, '2'],
    [3, '1'],
  ])('%i cards left: %s layers drawn', (rimaste, livelli) => {
    const { container } = render(<Mazzo rimaste={rimaste} />);

    expect(container.firstChild).toHaveAttribute('data-livelli', livelli);
    expect(container.querySelectorAll('[data-strato]')).toHaveLength(Number(livelli));
  });

  test('the number of the cards left is printed on the top layer', () => {
    const { container } = render(<Mazzo rimaste={25} />);

    const strati = container.querySelectorAll('[data-strato]');
    expect(strati[strati.length - 1]).toHaveTextContent('25');
    expect(strati[0]).not.toHaveTextContent('25');
  });

  test('with no cards left the pile is an empty place (dashed), not a card', () => {
    const { container } = render(<Mazzo rimaste={0} />);

    expect(container.firstChild).toHaveAttribute('data-livelli', '0');
    expect(container.querySelectorAll('[data-strato]')).toHaveLength(0);
    expect(container.firstChild.className).toMatch(/border-dashed/);
  });
});
