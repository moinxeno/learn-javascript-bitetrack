/**
 * Inventory queries.
 *
 * Small, pure functions that answer questions about the menu and its stock.
 * They never change the menu; in Step 06 the current stock will live in the
 * store, and these same functions will receive updated item objects.
 */
import { getQuantity } from './cart.js';

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('./cart.js').Cart} Cart */

/**
 * Finds a menu item by its id.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {string} itemId
 * @returns {Readonly<MenuItem> | undefined} `undefined` if there is no such item.
 */
export function findMenuItem(menu, itemId) {
  return menu.find((item) => item.id === itemId);
}

/**
 * @param {Readonly<MenuItem>} item
 * @returns {boolean} `true` if at least one unit is left.
 */
export function isInStock(item) {
  return item.stock > 0;
}

/**
 * Returns all items that are not sold out, in menu order.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Array<Readonly<MenuItem>>}
 */
export function getAvailableItems(menu) {
  return menu.filter(isInStock);
}

/**
 * How many more units of `item` can still go into this cart?
 *
 * @param {Readonly<MenuItem>} item
 * @param {Cart} cart
 * @returns {number} 0 or more.
 */
export function getRemainingStock(item, cart) {
  return Math.max(0, item.stock - getQuantity(cart, item.id));
}

/**
 * Can `quantity` more units of `item` be added without selling more than we have?
 *
 * @param {Readonly<MenuItem>} item
 * @param {Cart} cart
 * @param {number} [quantity=1]
 * @returns {boolean}
 */
export function canAddToCart(item, cart, quantity = 1) {
  return quantity <= getRemainingStock(item, cart);
}

/**
 * Returns the ids of all cart items whose whole stock is already in the cart.
 * The cart view disables their "+" button.
 *
 * @param {Cart} cart
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Array<string>}
 */
export function getMaxedOutItemIds(cart, menu) {
  return cart.lines
    .filter((line) => {
      const item = findMenuItem(menu, line.itemId);
      return item !== undefined && !canAddToCart(item, cart);
    })
    .map((line) => line.itemId);
}
