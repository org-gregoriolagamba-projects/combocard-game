import React from 'react';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PilaCrediti } from '../../components/game';

describe('PilaCrediti: the credits as a pile of lentils', () => {
  test('is decoration: the amount is said in words next to it', () => {
    const { container } = render(<PilaCrediti crediti={250} />);

    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });

  test.each([
    [50, '1'],
    [150, '2'],
    [450, '3'],
    [900, '4'],
  ])('%i credits: %s lentils drawn', (crediti, livelli) => {
    const { container } = render(<PilaCrediti crediti={crediti} />);

    expect(container.firstChild).toHaveAttribute('data-livelli', livelli);
    expect(container.querySelectorAll('[data-lenticchia]')).toHaveLength(Number(livelli));
  });

  test('with no credits there is still one lentil, faded: the place of the credits does not disappear', () => {
    const { container } = render(<PilaCrediti crediti={0} />);

    expect(container.firstChild).toHaveAttribute('data-livelli', '0');
    expect(container.querySelectorAll('[data-lenticchia]')).toHaveLength(1);
    expect(container.firstChild.getAttribute('class')).toMatch(/opacity-40/);
  });

  test('takes the size from the class it is given', () => {
    const { container } = render(<PilaCrediti crediti={10} className="h-7 w-7" />);

    expect(container.firstChild.getAttribute('class')).toMatch(/h-7 w-7/);
  });
});
