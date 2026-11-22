/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * Module scripts run after the HTML has been parsed, so the containers
 * below already exist when this code runs.
 *
 * Step 05 separates "what happened" from "what the screen shows":
 *
 *   click ──► action ──► store.setState ──► subscribers ──► DOM
 *
 * - Event listeners only call actions (src/store/actions.js).
 * - Actions only change the state in the store.
 * - Subscribers only render, and only the part of the state they care about.
 *
 * No handler calls a render function anymore, so no handler can forget it.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { countItems } from './domain/cart.js';
import { getAvailableItems, getMaxedOutItemIds } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { calculateTotals } from './domain/pricing.js';
import { createActions, createInitialState } from './store/actions.js';
import { createStore } from './store/createStore.js';
import { renderCart, renderCartCount } from './ui/cartView.js';
import { delegate } from './ui/delegate.js';
import { renderKeepingFocus } from './ui/dom.js';
import { renderMenu } from './ui/menuView.js';

/** @typedef {import('./domain/cart.js').Cart} Cart */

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

// --- State ------------------------------------------------------------------

const store = createStore(createInitialState());
const actions = createActions(store, MENU);

// --- Render functions: state in, DOM out ------------------------------------

/**
 * @param {Cart} cart
 * @returns {void}
 */
function renderReceipt(cart) {
  const totals = calculateTotals(cart, MENU);
  const maxedOutItemIds = getMaxedOutItemIds(cart, MENU);
  renderKeepingFocus(
    cartContainer,
    () => renderCart(cartContainer, totals, cart.discountCode, maxedOutItemIds),
    cartHeading,
  );
}

/**
 * @param {Cart} cart
 * @returns {void}
 */
function renderBadge(cart) {
  renderCartCount(cartCountElement, countItems(cart));
}

/**
 * @param {string} notice
 * @returns {void}
 */
function renderNotice(notice) {
  noticeElement.textContent = notice;
}

// --- Subscribers: each one watches its own slice of the state ---------------

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart) {
    renderReceipt(state.cart);
  }
});

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart) {
    renderBadge(state.cart);
  }
});

store.subscribe((state, previousState) => {
  if (state.notice !== previousState.notice) {
    renderNotice(state.notice);
  }
});

// --- Events: translate DOM events into actions ------------------------------

delegate(menuContainer, 'click', 'button[data-action="add"]', (_event, button) => {
  const { itemId } = button.dataset;
  if (itemId !== undefined) {
    actions.addOne(itemId);
  }
});

delegate(cartContainer, 'click', 'button[data-action]', (_event, button) => {
  const { action, itemId } = button.dataset;
  if (itemId === undefined) {
    return;
  }
  if (action === 'increase') {
    actions.addOne(itemId);
  } else if (action === 'decrease') {
    actions.removeOne(itemId);
  } else if (action === 'remove') {
    actions.removeLine(itemId);
  }
});

discountForm.addEventListener('submit', (event) => {
  // Without this, the browser would send the form and reload the page.
  event.preventDefault();
  actions.applyDiscountCode(String(new FormData(discountForm).get('code') ?? ''));
});

// --- Initial render ---------------------------------------------------------
// Subscribers only run on CHANGES, so the first render is done by hand.

renderMenu(menuContainer, MENU, CATEGORIES);
const initialState = store.getState();
renderReceipt(initialState.cart);
renderBadge(initialState.cart);
renderNotice(initialState.notice);

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories rendered.`);

/*
 * Variables in a module are private to that module. They do NOT end up on
 * `window`, so typing `MENU` in the browser console gives a ReferenceError.
 * For learning purposes only, we deliberately put a read-only "toolbox"
 * on the global object so you can experiment in the console.
 * Object.assign is used because plain `window.bitetrack = ...` would be
 * flagged by the editor's type checker (window has no such property).
 * Calling the actions from the console updates the screen, because the
 * subscribers do the rendering – try it!
 */
Object.assign(globalThis, {
  bitetrack: Object.freeze({
    MENU,
    CATEGORIES,
    TAX_RATES,
    formatCents,
    getAvailableItems,
    calculateTotals,
    getState: store.getState,
    subscribe: store.subscribe,
    actions,
  }),
});

console.info("Try it: bitetrack.subscribe(console.log); bitetrack.actions.addOne('burger-classic')");
