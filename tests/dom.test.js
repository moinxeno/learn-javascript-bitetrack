/**
 * Tests for the DOM-free part of src/ui/dom.js.
 *
 * `el()` needs a real `document`, which Node does not have; it is checked
 * in the browser instead. `escapeHtml()` is a pure string function.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { escapeHtml } from '../src/ui/dom.js';

describe('escapeHtml', () => {
  it('escapes the five HTML special characters', () => {
    assert.equal(escapeHtml(`<a href="x">Tom & Jerry's</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;');
  });

  it('turns a script injection into harmless text', () => {
    assert.equal(
      escapeHtml('<img src=x onerror=alert(1)>'),
      '&lt;img src=x onerror=alert(1)&gt;',
    );
  });

  it('escapes existing entities again instead of leaving them active', () => {
    assert.equal(escapeHtml('&lt;'), '&amp;lt;');
  });

  it('leaves normal text and numbers alone', () => {
    assert.equal(escapeHtml('Grilled Halloumi Burger'), 'Grilled Halloumi Burger');
    assert.equal(escapeHtml(990), '990');
  });
});
