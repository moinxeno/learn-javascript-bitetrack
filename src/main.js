/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * In Step 01 there is no user interface yet: we only prove that the same
 * modules we run in Node also run in the browser.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { formatCents } from './domain/money.js';

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories loaded.`);
console.table(MENU);

/*
 * Variables in a module are private to that module. They do NOT end up on
 * `window`, so typing `MENU` in the browser console gives a ReferenceError.
 * For learning purposes only, we deliberately put a read-only "toolbox"
 * on the global object so you can experiment in the console.
 * Object.assign is used because plain `window.bitetrack = ...` would be
 * flagged by the editor's type checker (window has no such property).
 */
Object.assign(globalThis, {
  bitetrack: Object.freeze({ MENU, CATEGORIES, TAX_RATES, formatCents }),
});

console.info('Try it: bitetrack.formatCents(bitetrack.MENU[0].priceCents)');
