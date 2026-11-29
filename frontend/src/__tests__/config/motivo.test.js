import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HINT_MOTIVO } from '../../config/motivo';

// Every field where the admin writes a reason says the same thing: the reason stays in the log of the actions, so no personal data that is not needed
const FILES = ['AccessDialog', 'CreditsDialog', 'CancelGameDialog', 'DeleteUserDialog', 'ParametriPanel'];

describe('the hint of the reason written by the admin', () => {
  test('says that it stays in the log and asks not to write personal data that is not needed', () => {
    expect(HINT_MOTIVO).toMatch(/Resta nel registro delle azioni/);
    expect(HINT_MOTIVO).toMatch(/non scrivere dati personali che non servono/);
  });

  test.each(FILES)('%s uses it, and not a text of its own', (name) => {
    // The tests run from the folder of the frontend
    const source = readFileSync(join(process.cwd(), 'src/components/admin', `${name}.jsx`), 'utf8');

    expect(source).toContain('HINT_MOTIVO');
    expect(source).not.toContain('hint="Resta nel registro delle azioni."');
  });
});
