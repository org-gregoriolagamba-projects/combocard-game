import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../../styles/index.css'), 'utf8');

describe('the boxes and the radios', () => {
  test('both are gold when they are on: one colour for the same kind of control', () => {
    // The rule that gives accent-color gold to the checkboxes covers the radios too
    const regola = css.match(/([^{}]*)\{\s*accent-color:\s*#ffcf4a;\s*\}/);
    expect(regola).not.toBeNull();
    expect(regola[1]).toMatch(/input\[type="checkbox"\]/);
    expect(regola[1]).toMatch(/input\[type="radio"\]/);
  });
});
