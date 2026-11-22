/**
 * Order history view: a summary line and the paid orders, newest first.
 *
 * Like the cart view, the HTML comes from a pure template function, so it is
 * tested in Node. Every value goes through escapeHtml – the orders come from
 * localStorage, which anybody can edit in the developer tools.
 */
import { formatCents } from '../domain/money.js';
import { summarizeOrders } from '../domain/orders.js';
import { escapeHtml } from './dom.js';

/** @typedef {import('../domain/orders.js').Order} Order */

/** Created once, reused for every order (like the euro formatter). */
const dateTimeFormatter = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'short',
  timeStyle: 'short',
});

/**
 * @param {string} isoTimestamp
 * @returns {string} e.g. "22.11.26, 19:05"
 */
export function formatDateTime(isoTimestamp) {
  return dateTimeFormatter.format(new Date(isoTimestamp));
}

/**
 * @param {Order} order
 * @returns {string}
 */
function orderTemplate(order) {
  const lines = order.lines.map((line) => `${line.quantity} × ${escapeHtml(line.name)}`).join(', ');
  return `
      <li class="order">
        <div class="order__header">
          <span class="order__id">${escapeHtml(order.id)}</span>
          <time datetime="${escapeHtml(order.paidAt)}">${escapeHtml(formatDateTime(order.paidAt))}</time>
        </div>
        <p class="order__lines">${lines}</p>
        <p class="order__total">${formatCents(order.totalCents)}</p>
      </li>`;
}

/**
 * @param {ReadonlyArray<Order>} orders  Oldest first, as stored.
 * @returns {string}
 */
export function historyTemplate(orders) {
  if (orders.length === 0) {
    return '<p class="history__empty">No orders yet today.</p>';
  }

  const { orderCount, itemCount, revenueCents } = summarizeOrders(orders);
  // reverse() changes the array it is called on, so we reverse a copy.
  const newestFirst = [...orders].reverse();

  return `
    <p class="history__summary">
      ${orderCount} ${orderCount === 1 ? 'order' : 'orders'} · ${itemCount} items ·
      revenue <strong>${formatCents(revenueCents)}</strong>
    </p>
    <ol class="history__list">${newestFirst.map(orderTemplate).join('')}
    </ol>`;
}

/**
 * @param {HTMLElement} container
 * @param {ReadonlyArray<Order>} orders
 * @returns {void}
 */
export function renderHistory(container, orders) {
  container.innerHTML = historyTemplate(orders);
}
