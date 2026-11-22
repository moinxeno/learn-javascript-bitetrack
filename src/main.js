/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * Module scripts run after the HTML has been parsed, so the containers
 * below already exist when this code runs.
 *
 * Step 03 renders the menu and a fixed demo cart. There is no interaction
 * yet: Step 04 makes the buttons work.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { addItem, createCart, removeItem, setDiscountCode, setQuantity } from './domain/cart.js';
import { getAvailableItems } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { calculateTotals } from './domain/pricing.js';
import { renderCart, renderCartCount } from './ui/cartView.js';
import { renderMenu } from './ui/menuView.js';

/**
 * Finds an element by CSS selector and fails loudly if it is missing,
 * instead of failing later with "Cannot read properties of null".
 *
 * @param {string} selector
 * @returns {HTMLElement}
 */
function requireElement(selector) {
  const element = document.querySelector(selector);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`BiteTrack: element ${selector} is missing in index.html`);
  }
  return element;
}

const menuContainer = requireElement('#menu');
const cartContainer = requireElement('#cart');
const cartCountElement = requireElement('#cart-count');

/**
 * Renders a cart into both places that show it: the receipt and the badge.
 *
 * @param {import('./domain/cart.js').Cart} cart
 * @returns {void}
 */
function showCart(cart) {
  const totals = calculateTotals(cart, MENU);
  renderCart(cartContainer, totals, cart.discountCode);
  renderCartCount(cartCountElement, totals.itemCount);
}

renderMenu(menuContainer, MENU, CATEGORIES);

// A fixed demo order, so you can see the cart view before Step 04 adds interaction.
let demoCart = createCart();
demoCart = addItem(demoCart, 'burger-classic');
demoCart = addItem(demoCart, 'side-fries');
demoCart = addItem(demoCart, 'drink-lemonade', 2);
demoCart = setDiscountCode(demoCart, 'STUDENT10');
showCart(demoCart);

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories rendered.`);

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
    showCart,
  }),
});

console.info(
  "Try it: bitetrack.showCart(bitetrack.addItem(bitetrack.createCart(), 'burger-black-bean', 3))",
);
