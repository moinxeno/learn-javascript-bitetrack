/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * Module scripts run after the HTML has been parsed, so the containers
 * below already exist when this code runs.
 *
 * The data flow (Step 05) stays the same in Step 06:
 *
 *   event ──► action ──► store.setState ──► subscribers ──► DOM / localStorage
 *
 * New in Step 06:
 * - the checkout action is asynchronous (it awaits the mock payment API),
 * - the stock and the order history live in the store,
 * - one more subscriber saves them to localStorage, and they are loaded at startup.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { countItems } from './domain/cart.js';
import { getAvailableItems, getMaxedOutItemIds } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { applyStock } from './domain/orders.js';
import { calculateTotals } from './domain/pricing.js';
import { createPaymentApi } from './services/paymentApi.js';
import { createMemoryStorage, createPersistence } from './services/persistence.js';
import { createActions, createInitialState, isCheckoutLocked } from './store/actions.js';
import { createStore } from './store/createStore.js';
import { renderCart, renderCartCount } from './ui/cartView.js';
import { renderCheckout } from './ui/checkoutView.js';
import { delegate } from './ui/delegate.js';
import { renderKeepingFocus } from './ui/dom.js';
import { renderHistory } from './ui/historyView.js';
import { renderMenu } from './ui/menuView.js';

/** @typedef {import('./store/actions.js').AppState} AppState */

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
const menuHeading = requireElement('#menu-heading');
const cartContainer = requireElement('#cart');
const cartHeading = requireElement('#cart-heading');
const cartCountElement = requireElement('#cart-count');
const noticeElement = requireElement('#notice');
const checkoutContainer = requireElement('#checkout');
const historyContainer = requireElement('#history');
const startNewDayButton = requireElement('#start-new-day');
const discountForm = requireElement('#discount-form');
if (!(discountForm instanceof HTMLFormElement)) {
  throw new Error('BiteTrack: #discount-form must be a <form>');
}

// --- Services ---------------------------------------------------------------

/**
 * Even reading `window.localStorage` can throw (e.g. when the browser blocks
 * site data). In that case BiteTrack still works, it just forgets on reload.
 *
 * @returns {import('./services/persistence.js').KeyValueStorage}
 */
function getBrowserStorage() {
  try {
    return window.localStorage;
  } catch {
    console.warn('BiteTrack: localStorage is not available, data will not be saved.');
    return createMemoryStorage();
  }
}

/**
 * For trying out both outcomes: ?payment=decline always fails,
 * ?payment=approve always succeeds. Without the parameter, 20 % fail.
 *
 * @returns {number}
 */
function getDeclineRate() {
  const mode = new URLSearchParams(window.location.search).get('payment');
  if (mode === 'decline') {
    return 1;
  }
  if (mode === 'approve') {
    return 0;
  }
  return 0.2;
}

const persistence = createPersistence(getBrowserStorage());
const paymentApi = createPaymentApi({ declineRate: getDeclineRate() });

// --- State ------------------------------------------------------------------

const store = createStore(createInitialState(MENU, persistence.load()));
const actions = createActions(store, MENU, paymentApi);

// --- Render functions: state in, DOM out ------------------------------------

/**
 * @param {AppState} state
 * @returns {void}
 */
function renderMenuSection(state) {
  renderKeepingFocus(
    menuContainer,
    () => renderMenu(menuContainer, applyStock(MENU, state.stock), CATEGORIES),
    menuHeading,
  );
}

/**
 * @param {AppState} state
 * @returns {void}
 */
function renderReceipt(state) {
  const totals = calculateTotals(state.cart, MENU);
  const maxedOutItemIds = getMaxedOutItemIds(state.cart, applyStock(MENU, state.stock));
  renderKeepingFocus(
    cartContainer,
    () => renderCart(cartContainer, totals, state.cart.discountCode, maxedOutItemIds),
    cartHeading,
  );
}

/**
 * @param {AppState} state
 * @returns {void}
 */
function renderCheckoutSection(state) {
  const { totalCents } = calculateTotals(state.cart, MENU);
  renderKeepingFocus(
    checkoutContainer,
    () => renderCheckout(checkoutContainer, state.checkout, totalCents, state.cart.lines.length === 0),
    cartHeading,
  );
}

/**
 * While a payment is processing, the menu, the cart and the discount form
 * become `inert`: not clickable, not focusable, ignored by screen readers.
 * The actions are locked as well – the UI is never the only guard.
 *
 * @param {AppState} state
 * @returns {void}
 */
function renderLock(state) {
  const locked = isCheckoutLocked(state);
  menuContainer.inert = locked;
  cartContainer.inert = locked;
  discountForm.inert = locked;
}

/**
 * @param {AppState} state
 * @returns {void}
 */
function renderAll(state) {
  renderMenuSection(state);
  renderReceipt(state);
  renderCartCount(cartCountElement, countItems(state.cart));
  noticeElement.textContent = state.notice;
  renderCheckoutSection(state);
  renderLock(state);
  renderHistory(historyContainer, state.orders);
}

// --- Subscribers: each one watches its own slice of the state ---------------

store.subscribe((state, previousState) => {
  if (state.stock !== previousState.stock) {
    renderMenuSection(state);
  }
});

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart || state.stock !== previousState.stock) {
    renderReceipt(state);
  }
});

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart) {
    renderCartCount(cartCountElement, countItems(state.cart));
  }
});

store.subscribe((state, previousState) => {
  if (state.notice !== previousState.notice) {
    noticeElement.textContent = state.notice;
  }
});

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart || state.checkout !== previousState.checkout) {
    renderCheckoutSection(state);
  }
});

store.subscribe((state, previousState) => {
  if (state.checkout !== previousState.checkout) {
    renderLock(state);
  }
});

store.subscribe((state, previousState) => {
  if (state.orders !== previousState.orders) {
    renderHistory(historyContainer, state.orders);
  }
});

// Persistence is just another subscriber.
store.subscribe((state, previousState) => {
  if (state.orders !== previousState.orders || state.stock !== previousState.stock) {
    const saved = persistence.save({ version: 1, stock: state.stock, orders: state.orders });
    if (!saved) {
      console.warn('BiteTrack: could not save to localStorage (storage full or blocked).');
    }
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

delegate(checkoutContainer, 'click', 'button[data-action="pay"]', () => {
  // The action returns a Promise. We do not need to wait for it here:
  // every outcome ends up in the store, and the subscribers render it.
  void actions.checkout();
});

discountForm.addEventListener('submit', (event) => {
  // Without this, the browser would send the form and reload the page.
  event.preventDefault();
  actions.applyDiscountCode(String(new FormData(discountForm).get('code') ?? ''));
});

startNewDayButton.addEventListener('click', () => {
  actions.startNewDay();
});

// --- Initial render ---------------------------------------------------------
// Subscribers only run on CHANGES, so the first render is done by hand.

renderAll(store.getState());

console.info(`BiteTrack: ${MENU.length} menu items, ${store.getState().orders.length} saved orders.`);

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
    getAvailableItems,
    calculateTotals,
    getState: store.getState,
    subscribe: store.subscribe,
    actions,
    persistence,
  }),
});

console.info("Try it: bitetrack.actions.addOne('burger-classic'); await bitetrack.actions.checkout()");
