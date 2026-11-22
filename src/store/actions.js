/**
 * Actions: the only places where BiteTrack changes its state.
 *
 * Each action describes one thing a user can do ("add one burger", "pay").
 * It calls store.setState with an updater that combines the pure domain
 * functions from src/domain/ into the next state. Actions know nothing
 * about the DOM: subscribers in main.js take care of rendering and saving.
 *
 * Every updater returns the SAME state object when nothing changes,
 * so the store does not notify anybody.
 *
 * Step 06 adds the stock, the order history and the asynchronous checkout.
 * While a payment is processing, the cart is locked: all cart actions
 * leave the state unchanged.
 */
import { addItem, createCart, getQuantity, removeItem, setDiscountCode, setQuantity } from '../domain/cart.js';
import { canAddToCart, findMenuItem } from '../domain/inventory.js';
import { formatCents } from '../domain/money.js';
import { applyStock, createInitialStock, createOrder, deductStock } from '../domain/orders.js';
import { calculateTotals } from '../domain/pricing.js';
import { PaymentDeclinedError } from '../services/paymentApi.js';

/** @typedef {import('../domain/cart.js').Cart} Cart */
/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('../domain/orders.js').Order} Order */
/** @typedef {import('../domain/orders.js').Stock} Stock */
/** @typedef {import('../services/paymentApi.js').PaymentApi} PaymentApi */
/** @typedef {import('../services/persistence.js').PersistedData} PersistedData */

/**
 * Where the checkout currently is.
 *
 * @typedef {object} CheckoutState
 * @property {'idle' | 'processing' | 'failed'} status
 * @property {string | null} error  Message of the last failed payment.
 */

/**
 * Everything BiteTrack keeps in its store.
 *
 * @typedef {object} AppState
 * @property {Cart} cart
 * @property {string} notice          Short status message for the user ('' = none).
 * @property {Stock} stock            Units left per item id.
 * @property {Array<Order>} orders    Paid orders, oldest first.
 * @property {CheckoutState} checkout
 */

/**
 * @typedef {import('./createStore.js').Store<AppState>} AppStore
 */

/**
 * @typedef {object} Actions
 * @property {(itemId: string) => void} addOne
 * @property {(itemId: string) => void} removeOne
 * @property {(itemId: string) => void} removeLine
 * @property {(code: string) => void} applyDiscountCode
 * @property {() => Promise<void>} checkout
 * @property {() => void} startNewDay
 */

/** @type {CheckoutState} */
const IDLE = Object.freeze({ status: 'idle', error: null });

/**
 * The state BiteTrack starts with: an empty cart, plus the stock and
 * orders from the last session if there are any.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {PersistedData | null} [persisted=null]
 * @returns {AppState}
 */
export function createInitialState(menu, persisted = null) {
  return {
    cart: createCart(),
    notice: '',
    // Items added to the menu since the last save get their menu stock.
    stock: { ...createInitialStock(menu), ...persisted?.stock },
    orders: persisted?.orders ?? [],
    checkout: IDLE,
  };
}

/**
 * @param {AppState} state
 * @returns {boolean} `true` while a payment is processing.
 */
export function isCheckoutLocked(state) {
  return state.checkout.status === 'processing';
}

/**
 * Returns `state` with a new notice, or `state` itself if the notice is the same.
 *
 * @param {AppState} state
 * @param {string} notice
 * @returns {AppState}
 */
function withNotice(state, notice) {
  return state.notice === notice ? state : { ...state, notice };
}

/**
 * Creates the actions for a store, a menu and a payment API.
 * The returned functions remember all three (closures).
 *
 * @param {AppStore} store
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {PaymentApi} paymentApi
 * @returns {Actions}
 */
export function createActions(store, menu, paymentApi) {
  /**
   * The display name of an item, or its id if it is not on the menu.
   *
   * @param {string} itemId
   * @returns {string}
   */
  function nameOf(itemId) {
    return findMenuItem(menu, itemId)?.name ?? itemId;
  }

  return {
    addOne(itemId) {
      store.setState((state) => {
        if (isCheckoutLocked(state)) {
          return state;
        }
        const item = findMenuItem(applyStock(menu, state.stock), itemId);
        if (item === undefined) {
          return state;
        }
        if (!canAddToCart(item, state.cart)) {
          return withNotice(state, `Sorry, only ${item.stock} × ${item.name} available.`);
        }
        const cart = addItem(state.cart, itemId);
        return { ...state, cart, notice: `${item.name} added. ${getQuantity(cart, itemId)} in your order.` };
      });
    },

    removeOne(itemId) {
      store.setState((state) => {
        const quantity = getQuantity(state.cart, itemId);
        if (isCheckoutLocked(state) || quantity === 0) {
          return state;
        }
        const cart = setQuantity(state.cart, itemId, quantity - 1);
        return { ...state, cart, notice: `One ${nameOf(itemId)} removed.` };
      });
    },

    removeLine(itemId) {
      store.setState((state) => {
        const cart = removeItem(state.cart, itemId);
        if (isCheckoutLocked(state) || cart === state.cart) {
          return state;
        }
        return { ...state, cart, notice: `${nameOf(itemId)} removed from your order.` };
      });
    },

    applyDiscountCode(code) {
      store.setState((state) => {
        const cart = setDiscountCode(state.cart, code);
        if (isCheckoutLocked(state) || cart === state.cart) {
          return state;
        }
        return { ...state, cart, notice: cart.discountCode === null ? 'Discount code removed.' : '' };
      });
    },

    async checkout() {
      // 1. Synchronous part: check and lock. No `await` before the lock is set,
      //    so a second click cannot slip in between.
      const before = store.getState();
      if (isCheckoutLocked(before) || before.cart.lines.length === 0) {
        return;
      }
      const totals = calculateTotals(before.cart, menu);
      store.setState((state) => ({
        ...state,
        checkout: { status: 'processing', error: null },
        notice: `Processing payment of ${formatCents(totals.totalCents)} …`,
      }));

      // 2. Asynchronous part: wait for the payment provider.
      try {
        const receipt = await paymentApi.charge(totals.totalCents);
        const order = createOrder(totals, receipt);
        store.setState((state) => ({
          ...state,
          cart: createCart(),
          stock: deductStock(state.stock, order),
          orders: [...state.orders, order],
          checkout: IDLE,
          notice: `Payment of ${formatCents(order.totalCents)} successful (${order.id}). Thank you!`,
        }));
      } catch (error) {
        // A declined card is expected; anything else is a bug or an outage.
        const message =
          error instanceof PaymentDeclinedError ? error.message : 'Payment failed. Please try again.';
        if (!(error instanceof PaymentDeclinedError)) {
          console.error(error);
        }
        store.setState((state) => ({
          ...state,
          checkout: { status: 'failed', error: message },
          notice: message,
        }));
      }
    },

    startNewDay() {
      store.setState((state) => {
        if (isCheckoutLocked(state)) {
          return state;
        }
        return {
          ...state,
          cart: createCart(),
          stock: createInitialStock(menu),
          orders: [],
          checkout: IDLE,
          notice: 'New day started: stock refilled, order history cleared.',
        };
      });
    },
  };
}
