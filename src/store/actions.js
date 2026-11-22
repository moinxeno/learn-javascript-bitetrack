/**
 * Actions: the only places where BiteTrack changes its state.
 *
 * Each action describes one thing a user can do ("add one burger").
 * It calls store.setState with an updater that combines the pure domain
 * functions from src/domain/ into the next state. Actions know nothing
 * about the DOM: subscribers in main.js take care of rendering.
 *
 * Every updater returns the SAME state object when nothing changes,
 * so the store does not notify anybody.
 */
import { addItem, createCart, getQuantity, removeItem, setDiscountCode, setQuantity } from '../domain/cart.js';
import { canAddToCart, findMenuItem } from '../domain/inventory.js';

/** @typedef {import('../domain/cart.js').Cart} Cart */
/** @typedef {import('../data/menu.js').MenuItem} MenuItem */

/**
 * Everything BiteTrack keeps in its store.
 *
 * @typedef {object} AppState
 * @property {Cart} cart
 * @property {string} notice  Short status message for the user ('' = none).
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
 */

/**
 * The state BiteTrack starts with.
 *
 * @returns {AppState}
 */
export function createInitialState() {
  return { cart: createCart(), notice: '' };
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
 * Creates the actions for a store and a menu.
 * The returned functions remember `store` and `menu` (closures).
 *
 * @param {AppStore} store
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Actions}
 */
export function createActions(store, menu) {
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
        const item = findMenuItem(menu, itemId);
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
        if (quantity === 0) {
          return state;
        }
        const cart = setQuantity(state.cart, itemId, quantity - 1);
        return { ...state, cart, notice: `One ${nameOf(itemId)} removed.` };
      });
    },

    removeLine(itemId) {
      store.setState((state) => {
        const cart = removeItem(state.cart, itemId);
        if (cart === state.cart) {
          return state;
        }
        return { ...state, cart, notice: `${nameOf(itemId)} removed from your order.` };
      });
    },

    applyDiscountCode(code) {
      store.setState((state) => {
        const cart = setDiscountCode(state.cart, code);
        if (cart === state.cart) {
          return state;
        }
        return { ...state, cart, notice: cart.discountCode === null ? 'Discount code removed.' : '' };
      });
    },
  };
}
