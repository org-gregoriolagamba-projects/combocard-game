/**
 * The layout of the e-mail of the service
 *
 * One structure for every message: a band with the name, the body on a card, the code in a box, a foot. It is made of
 * tables and styles in line, with the width of a phone in mind, and it asks nothing of the mail client: no script,
 * no image, no link, no address on the web. Every value that is put in it is escaped.
 */

import { escapeHtml, renderMailLayout, renderCodeBox } from '../../src/services/mailLayout.js';

const render = (overrides = {}) =>
  renderMailLayout({ title: 'Verifica la tua e-mail', preheader: 'Il tuo codice di verifica ComboCard', bodyHtml: '<p>Ciao</p>', ...overrides });

describe('escapeHtml', () => {
  test('turns what the HTML would read into text', () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;');
  });

  test('a number or nothing is text too', () => {
    expect(escapeHtml(123456)).toBe('123456');
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml(null)).toBe('');
  });
});

describe('renderMailLayout', () => {
  test('is a whole page in Italian, made for a phone, with the title', () => {
    const html = render();

    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toContain('<html lang="it">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toContain('<title>Verifica la tua e-mail</title>');
    expect(html).toContain('max-width:600px');
  });

  test('has the name of the service in a band, and the foot says that the credits are play money', () => {
    const html = render();

    expect(html).toContain('COMBOCARD');
    expect(html).toContain('crediti di gioco, senza pagamenti e senza valore reale');
    expect(html).toContain('info@combocard.it');
  });

  test('the preview is neutral and hidden, and is the one given', () => {
    const html = render({ preheader: 'Il tuo codice di verifica ComboCard' });

    expect(html).toMatch(/display:none;[^"]*">Il tuo codice di verifica ComboCard/);
  });

  test('asks nothing of the mail client: no script, no image, no stylesheet, no address on the web, no form', () => {
    const html = render();

    expect(html).not.toMatch(/<script|<img|<link|<iframe|<form|<style|@import|url\(/i);
    expect(html).not.toMatch(/https?:\/\//i);
  });

  test('the layout is made of tables, with the colours in the attributes too (some clients read only those)', () => {
    const html = render();

    expect(html).toContain('role="presentation"');
    expect(html).toMatch(/bgcolor="#[0-9a-f]{6}"/i);
  });

  test('puts the body where it goes and escapes the title and the preview', () => {
    const html = render({ title: '<b>"x"</b>', preheader: '<i>&</i>', bodyHtml: '<p id="corpo">dentro</p>' });

    expect(html).toContain('<p id="corpo">dentro</p>');
    expect(html).toContain('&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
    expect(html).toContain('&lt;i&gt;&amp;&lt;/i&gt;');
    expect(html).not.toContain('<b>"x"</b>');
  });
});

describe('renderCodeBox', () => {
  test('shows the code big, in letters that are not confused, as text that can be selected', () => {
    const html = renderCodeBox('123456');

    expect(html).toContain('123456');
    expect(html).toMatch(/letter-spacing:\d+px/);
    expect(html).toMatch(/font-family:[^;"]*monospace/);
    expect(html).not.toMatch(/user-select:\s*none/);
  });

  test('escapes the code', () => {
    expect(renderCodeBox('<1>')).toContain('&lt;1&gt;');
  });
});
