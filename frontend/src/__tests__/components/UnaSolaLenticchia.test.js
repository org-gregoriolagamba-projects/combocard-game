/**
 * One lentil for the whole game: the old single symbol (`Credito`) is gone, so no screen can draw the credits in another way.
 */

import fs from 'node:fs';
import path from 'node:path';

const radice = path.resolve(__dirname, '../../components');

const file = (dir) =>
  fs.readdirSync(path.join(radice, dir), { withFileTypes: true }).flatMap((voce) =>
    voce.isDirectory() ? file(path.join(dir, voce.name)) : [path.join(dir, voce.name)],
  );

describe('the credits have one drawing', () => {
  test('the old Credito component does not exist any more', () => {
    expect(fs.existsSync(path.join(radice, 'game/Credito.jsx'))).toBe(false);
  });

  test('no component imports it', () => {
    const usano = file('.')
      .filter((f) => f.endsWith('.jsx'))
      .filter((f) => /from ["']\.\/Credito["']|\/Credito["']/.test(fs.readFileSync(path.join(radice, f), 'utf8')));
    expect(usano).toEqual([]);
  });
});
