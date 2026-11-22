/**
 * The cart engine.
 *
 * Every function in this module is PURE:
 * - it only reads its arguments (no global state, no DOM, no storage),
 * - it never changes its arguments,
 * - it returns a NEW cart whenever something changes,
 * - it returns the SAME cart object when nothing changes.
 *
 * The last rule makes change detection cheap: `newCart !== oldCart`
 * means "something changed". The store in Step 05 relies on it.
 *
 * The cart stores only item ids and quantities. Names and prices are
 * looked up in the menu when the cart is priced (src/domain/pricing.js),
 * so the menu stays the single source of truth for prices.
 */

/**
 * One line of the cart: which item, how many.
 *
 * @typedef {object} CartLine
 * @property {string} itemId    The `id` of a MenuItem.
 * @property {number} quantity  A positive integer.
 */

/**
 * @typedef {object} Cart
 * @property {ReadonlyArray<Readonly<CartLine>>} lines  In the order items were first added.
 * @property {string | null} discountCode               Normalised (trimmed, upper case) or null.
 */

/**
 * Throws if `quantity` is not a positive integer.
 *
 * @param {number} quantity
 * @returns {void}
 * @throws {RangeError}
 */
function assertPositiveQuantity(quantity) {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new RangeError(`Quantity must be a positive integer, received: ${quantity}`);
  }
}

/**
 * Creates an empty cart.
 *
 * @returns {Cart}
 */
export function createCart() {
  return { lines: [], discountCode: null };
}

/**
 * Returns how many units of an item are in the cart (0 if none).
 *
 * @param {Cart} cart
 * @param {string} itemId
 * @returns {number}
 */
export function getQuantity(cart, itemId) {
  const line = cart.lines.find((cartLine) => cartLine.itemId === itemId);
  return line === undefined ? 0 : line.quantity;
}

/**
 * Returns the total number of units in the cart.
 *
 * @example
 * countItems({ lines: [{ itemId: 'a', quantity: 2 }, { itemId: 'b', quantity: 1 }], discountCode: null }); // 3
 *
 * @param {Cart} cart
 * @returns {number}
 */
export function countItems(cart) {
  return cart.lines.reduce((total, line) => total + line.quantity, 0);
}

/**
 * Adds units of an item. If the item is already in the cart,
 * its quantity grows; otherwise a new line is appended.
 *
 * @param {Cart} cart
 * @param {string} itemId
 * @param {number} [quantity=1]  A positive integer.
 * @returns {Cart} A new cart.
 * @throws {RangeError} If `quantity` is not a positive integer.
 */
export function addItem(cart, itemId, quantity = 1) {
  assertPositiveQuantity(quantity);

  const isAlreadyInCart = cart.lines.some((line) => line.itemId === itemId);

  if (!isAlreadyInCart) {
    return {
      ...cart,
      lines: [...cart.lines, { itemId, quantity }],
    };
  }

  return {
    ...cart,
    lines: cart.lines.map((line) =>
      line.itemId === itemId ? { ...line, quantity: line.quantity + quantity } : line,
    ),
  };
}

/**
 * Removes an item completely.
 *
 * @param {Cart} cart
 * @param {string} itemId
 * @returns {Cart} A new cart, or the same cart if the item was not in it.
 */
export function removeItem(cart, itemId) {
  const isInCart = cart.lines.some((line) => line.itemId === itemId);
  if (!isInCart) {
    return cart;
  }

  return {
    ...cart,
    lines: cart.lines.filter((line) => line.itemId !== itemId),
  };
}

/**
 * Sets the quantity of an item that is already in the cart.
 * A quantity of 0 removes the line.
 *
 * @param {Cart} cart
 * @param {string} itemId
 * @param {number} quantity  0 or a positive integer.
 * @returns {Cart} A new cart, or the same cart if nothing changed.
 * @throws {RangeError} If `quantity` is negative or not an integer.
 */
export function setQuantity(cart, itemId, quantity) {
  if (quantity === 0) {
    return removeItem(cart, itemId);
  }
  assertPositiveQuantity(quantity);

  const currentQuantity = getQuantity(cart, itemId);
  if (currentQuantity === 0 || currentQuantity === quantity) {
    return cart;
  }

  return {
    ...cart,
    lines: cart.lines.map((line) => (line.itemId === itemId ? { ...line, quantity } : line)),
  };
}

/**
 * Stores a discount code on the cart, normalised to upper case without
 * surrounding spaces. An empty string or `null` removes the code.
 * Whether the code is valid is decided later, when the cart is priced.
 *
 * @param {Cart} cart
 * @param {string | null} code
 * @returns {Cart} A new cart, or the same cart if the code did not change.
 */
export function setDiscountCode(cart, code) {
  const normalisedCode = code === null || code.trim() === '' ? null : code.trim().toUpperCase();
  if (normalisedCode === cart.discountCode) {
    return cart;
  }
  return { ...cart, discountCode: normalisedCode };
}
