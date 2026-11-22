/**
 * Orders and stock after checkout.
 *
 * Pure functions, like everything in src/domain/:
 * - the current stock is a plain object { itemId: unitsLeft },
 * - a paid order is a frozen-in-time snapshot of the receipt,
 * - paying an order produces a NEW stock object.
 */

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('./pricing.js').Totals} Totals */

/**
 * Units left per item id.
 *
 * @typedef {Record<string, number>} Stock
 */

/**
 * One line of a paid order. Name and price are copied, not referenced:
 * if the menu changes tomorrow, yesterday's orders must not change.
 *
 * @typedef {object} OrderLine
 * @property {string} itemId
 * @property {string} name
 * @property {number} quantity
 * @property {number} lineTotalCents
 */

/**
 * @typedef {object} Order
 * @property {string} id              Transaction id from the payment provider.
 * @property {string} paidAt          ISO 8601 timestamp, e.g. "2026-11-22T18:05:00.000Z".
 * @property {Array<OrderLine>} lines
 * @property {number} itemCount
 * @property {number} subtotalCents
 * @property {number} discountCents
 * @property {number} totalCents
 */

/**
 * @typedef {object} OrderSummary
 * @property {number} orderCount
 * @property {number} itemCount
 * @property {number} revenueCents
 */

/**
 * The stock at the start of a day, taken from the menu data.
 *
 * @example
 * createInitialStock(MENU); // { 'burger-classic': 40, 'burger-halloumi': 25, … }
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Stock}
 */
export function createInitialStock(menu) {
  return Object.fromEntries(menu.map((item) => [item.id, item.stock]));
}

/**
 * Returns the menu with the current stock filled in.
 * Items without an entry in `stock` keep their menu stock.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {Readonly<Stock>} stock
 * @returns {Array<MenuItem>}
 */
export function applyStock(menu, stock) {
  return menu.map((item) => ({ ...item, stock: stock[item.id] ?? item.stock }));
}

/**
 * Turns the totals that were charged into an order snapshot.
 *
 * @param {Totals} totals
 * @param {{ transactionId: string, paidAt: string }} payment
 * @returns {Order}
 */
export function createOrder(totals, payment) {
  return {
    id: payment.transactionId,
    paidAt: payment.paidAt,
    lines: totals.lines.map(({ itemId, name, quantity, lineTotalCents }) => ({
      itemId,
      name,
      quantity,
      lineTotalCents,
    })),
    itemCount: totals.itemCount,
    subtotalCents: totals.subtotalCents,
    discountCents: totals.discountCents,
    totalCents: totals.totalCents,
  };
}

/**
 * Subtracts the sold units of an order from the stock.
 *
 * @param {Readonly<Stock>} stock
 * @param {Order} order
 * @returns {Stock} A new stock object. Never below 0.
 */
export function deductStock(stock, order) {
  return order.lines.reduce(
    (nextStock, line) => ({
      ...nextStock,
      [line.itemId]: Math.max(0, (nextStock[line.itemId] ?? 0) - line.quantity),
    }),
    { ...stock },
  );
}

/**
 * Key figures for the order history.
 *
 * @param {ReadonlyArray<Order>} orders
 * @returns {OrderSummary}
 */
export function summarizeOrders(orders) {
  return {
    orderCount: orders.length,
    itemCount: orders.reduce((sum, order) => sum + order.itemCount, 0),
    revenueCents: orders.reduce((sum, order) => sum + order.totalCents, 0),
  };
}
