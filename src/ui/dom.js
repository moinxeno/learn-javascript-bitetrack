/**
 * Tiny DOM helpers.
 *
 * Two ways to build HTML live side by side in BiteTrack:
 * - `el()` creates real DOM nodes with document.createElement (used by the menu),
 * - `escapeHtml()` makes text safe for HTML strings in template literals (used by the cart).
 *
 * `escapeHtml` does not touch the DOM, so it also runs (and is tested) in Node.
 */

/**
 * Creates an element, sets its attributes and appends its children.
 *
 * Attribute values:
 * - `true`  → the attribute is present without a value (e.g. `disabled`),
 * - `false` → the attribute is left out,
 * - strings and numbers are set as text.
 *
 * Children can be nodes or strings. Strings become TEXT nodes, never HTML,
 * so `el('p', {}, ['<b>hi</b>'])` shows the angle brackets literally.
 *
 * @example
 * el('button', { type: 'button', class: 'button', disabled: true }, ['Sold out']);
 *
 * @template {keyof HTMLElementTagNameMap} TagName
 * @param {TagName} tagName
 * @param {Record<string, string | number | boolean>} [attributes={}]
 * @param {Array<Node | string>} [children=[]]
 * @returns {HTMLElementTagNameMap[TagName]}
 */
export function el(tagName, attributes = {}, children = []) {
  const element = document.createElement(tagName);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === true) {
      element.setAttribute(name, '');
    } else if (value !== false) {
      element.setAttribute(name, String(value));
    }
  }
  element.append(...children);
  return element;
}

/**
 * The five characters that have a special meaning in HTML.
 *
 * @type {Readonly<Record<string, string>>}
 */
const HTML_ESCAPES = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

/**
 * Replaces HTML special characters with entities, so the value is shown
 * as text instead of being interpreted as markup.
 *
 * Use it for EVERY value you put into an HTML string, even if you
 * "know" it is safe: tomorrow it might come from user input.
 *
 * @example
 * escapeHtml('<img src=x onerror=alert(1)>'); // "&lt;img src=x onerror=alert(1)&gt;"
 *
 * @param {string | number} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}
