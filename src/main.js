/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * Module scripts run after the HTML has been parsed, so the containers
 * below already exist when this code runs.
 *
 * Step 04 makes BiteTrack interactive:
 * - ONE delegated click listener on the menu handles all "Add" buttons,
 * - ONE delegated click listener on the cart handles all −, + and Remove buttons,
 * - a submit listener on the discount form applies codes.
 *
 * Watch the pattern in every handler: change `cart`, then call `showCart()`.
 * Forget the second part and the screen shows an outdated cart.
 * Step 05 replaces this manual bookkeeping with a store.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import {
  addItem,
  createCart,
  getQuantity,
  removeItem,
  setDiscountCode,
  setQuantity,
} from './domain/cart.js';
import { canAddToCart, findMenuItem, getAvailableItems, getMaxedOutItemIds } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { calculateTotals } from './domain/pricing.js';
import { renderCart, renderCartCount } from './ui/cartView.js';
import { delegate } from './ui/delegate.js';
import { renderKeepingFocus } from './ui/dom.js';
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
const cartHeading = requireElement('#cart-heading');
const cartCountElement = requireElement('#cart-count');
const noticeElement = requireElement('#notice');
const discountForm = requireElement('#discount-form');
if (!(discountForm instanceof HTMLFormElement)) {
  throw new Error('BiteTrack: #discount-form must be a <form>');
}

/** The current cart. Every handler below replaces it with a new cart. */
let cart = createCart();

/**
 * Shows a short status message. The element has role="status",
 * so screen readers announce the text without moving the focus.
 *
 * @param {string} message
 * @returns {void}
 */
function showNotice(message) {
  noticeElement.textContent = message;
}

/**
 * Renders the current cart into both places that show it:
 * the receipt (keeping the keyboard focus) and the header badge.
 *
 * @returns {void}
 */
function showCart() {
  const totals = calculateTotals(cart, MENU);
  const maxedOutItemIds = getMaxedOutItemIds(cart, MENU);
  renderKeepingFocus(
    cartContainer,
    () => renderCart(cartContainer, totals, cart.discountCode, maxedOutItemIds),
    cartHeading,
  );
  renderCartCount(cartCountElement, totals.itemCount);
}

/**
 * Adds one unit of an item if the stock allows it.
 *
 * @param {string} itemId
 * @returns {void}
 */
function addOne(itemId) {
  const item = findMenuItem(MENU, itemId);
  if (item === undefined) {
    return;
  }
  if (!canAddToCart(item, cart)) {
    showNotice(`Sorry, only ${item.stock} × ${item.name} available.`);
    return;
  }
  cart = addItem(cart, itemId);
  showNotice(`${item.name} added. ${getQuantity(cart, itemId)} in your order.`);
  showCart();
}

// --- Menu: one listener for all "Add" buttons -------------------------------

delegate(menuContainer, 'click', 'button[data-action="add"]', (_event, button) => {
  const { itemId } = button.dataset;
  if (itemId !== undefined) {
    addOne(itemId);
  }
});

// --- Cart: one listener for all −, + and Remove buttons ---------------------

delegate(cartContainer, 'click', 'button[data-action]', (_event, button) => {
  const { action, itemId } = button.dataset;
  if (itemId === undefined) {
    return;
  }
  const name = findMenuItem(MENU, itemId)?.name ?? itemId;

  if (action === 'increase') {
    addOne(itemId);
  } else if (action === 'decrease') {
    cart = setQuantity(cart, itemId, getQuantity(cart, itemId) - 1);
    showNotice(`One ${name} removed.`);
    showCart();
  } else if (action === 'remove') {
    cart = removeItem(cart, itemId);
    showNotice(`${name} removed from your order.`);
    showCart();
  }
});

// --- Discount form: a direct listener, because there is only one form ------

discountForm.addEventListener('submit', (event) => {
  // Without this, the browser would send the form and reload the page.
  event.preventDefault();
  const code = String(new FormData(discountForm).get('code') ?? '');
  cart = setDiscountCode(cart, code);
  showNotice(cart.discountCode === null ? 'Discount code removed.' : '');
  showCart();
});

// --- Initial render ---------------------------------------------------------

renderMenu(menuContainer, MENU, CATEGORIES);
showCart();

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories rendered.`);

/*
 * Variables in a module are private to that module. They do NOT end up on
 * `window`, so typing `MENU` in the browser console gives a ReferenceError.
 * For learning purposes only, we deliberately put a read-only "toolbox"
 * on the global object so you can experiment in the console.
 * Object.assign is used because plain `window.bitetrack = ...` would be
 * flagged by the editor's type checker (window has no such property).
 * `getCart` is a function, so it always returns the CURRENT cart.
 */
Object.assign(globalThis, {
  bitetrack: Object.freeze({
    MENU,
    CATEGORIES,
    TAX_RATES,
    formatCents,
    getAvailableItems,
    calculateTotals,
    getCart: () => cart,
  }),
});

console.info('Try it: click some "Add" buttons, then run bitetrack.getCart()');
