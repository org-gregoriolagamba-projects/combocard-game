/**
 * The preview of the e-mail
 *
 * npm run mail:preview writes the two messages as files to open in the browser (and as text), and a page that
 * shows them at the width of a computer and of a phone. The files are made here, in memory, so the test needs no
 * folder.
 */

import { buildPreviewFiles } from '../../src/mail-preview.cli.js';

describe('buildPreviewFiles', () => {
  const files = buildPreviewFiles({ code: '482915', ttlMinutes: 10 });

  test('has the page and the text of each of the two messages, and an index', () => {
    expect(Object.keys(files).sort()).toEqual([
      'index.html',
      'reimposta-password.html',
      'reimposta-password.txt',
      'verifica-email.html',
      'verifica-email.txt',
    ]);
  });

  test('the pages are the ones that the service sends, with the code of the example', () => {
    expect(files['verifica-email.html']).toContain('482915');
    expect(files['verifica-email.html']).toContain('Verifica la tua e-mail');
    expect(files['reimposta-password.html']).toContain('Reimposta la password');
    expect(files['verifica-email.txt']).toContain('482915');
  });

  test('the index shows each page at the width of a computer and of a phone, and says what the preview of the inbox reads', () => {
    const index = files['index.html'];

    expect(index).toContain('src="verifica-email.html"');
    expect(index).toContain('src="reimposta-password.html"');
    expect(index).toMatch(/width:\s*600px/);
    expect(index).toMatch(/width:\s*360px/);
    expect(index).toContain('Il tuo codice di verifica ComboCard');
  });
});
