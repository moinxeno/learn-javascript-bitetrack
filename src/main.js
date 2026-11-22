/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * There is still no user interface (that comes in Step 03). In Step 02 we
 * add the cart engine to the console toolbox so you can play with it.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { addItem, createCart, removeItem, setDiscountCode, setQuantity } from './domain/cart.js';
import { getAvailableItems } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { calculateTotals } from './domain/pricing.js';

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
  bitetrack: Object.freeze({
    MENU,
    CATEGORIES,
    TAX_RATES,
    formatCents,
    createCart,
    addItem,
    removeItem,
    setQuantity,
    setDiscountCode,
    getAvailableItems,
    calculateTotals,
  }),
});

console.info(
  "Try it: bitetrack.calculateTotals(bitetrack.addItem(bitetrack.createCart(), 'burger-classic'), bitetrack.MENU)",
);
