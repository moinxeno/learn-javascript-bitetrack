/**
 * Cart view: renders the receipt with a template literal and innerHTML.
 *
 * The HTML is produced by `cartTemplate`, a PURE function that turns the
 * totals into a string. Pure means: no DOM needed, so it runs in Node and
 * is covered by tests/cartView.test.js. Only `renderCart` touches the DOM.
 *
 * Every dynamic value goes through `escapeHtml` or `formatCents` (which
 * only ever returns digits, separators and the euro sign).
 */
import { formatCents } from '../domain/money.js';
import { escapeHtml } from './dom.js';

/** @typedef {import('../domain/pricing.js').Totals} Totals */
/** @typedef {import('../domain/pricing.js').DiscountCodeStatus} DiscountCodeStatus */

/**
 * The message shown below the receipt for a discount code status.
 *
 * @param {DiscountCodeStatus} status
 * @param {string | null} code
 * @returns {string} HTML, or an empty string.
 */
function discountMessageTemplate(status, code) {
  if (status === 'none' || code === null) {
    return '';
  }
  const safeCode = escapeHtml(code);
  if (status === 'applied') {
    return `<p class="cart__message cart__message--success">Code <strong>${safeCode}</strong> applied.</p>`;
  }
  if (status === 'unknown') {
    return `<p class="cart__message cart__message--warning">The code <strong>${safeCode}</strong> is not valid.</p>`;
  }
  return `<p class="cart__message cart__message--warning">The code <strong>${safeCode}</strong> needs a higher order value.</p>`;
}

/**
 * One cart line with its quantity controls.
 *
 * The buttons carry everything the click handler needs:
 * - `data-action`    what to do ("decrease", "increase", "remove"),
 * - `data-item-id`   which item,
 * - `data-focus-key` a stable name, so the focus can be restored after re-rendering.
 * No button has its own listener: one delegated listener on #cart handles them all.
 *
 * @param {import('../domain/pricing.js').PricedLine} line
 * @param {boolean} isMaxedOut  `true` disables the "+" button.
 * @returns {string}
 */
function cartLineTemplate(line, isMaxedOut) {
  const id = escapeHtml(line.itemId);
  const name = escapeHtml(line.name);
  return `
        <li class="cart-line">
          <span class="cart-line__name">${name}</span>
          <span class="cart-line__price">${formatCents(line.lineTotalCents)}</span>
          <div class="cart-line__controls" role="group" aria-label="Quantity of ${name}">
            <button type="button" class="icon-button" data-action="decrease" data-item-id="${id}"
              data-focus-key="decrease:${id}" aria-label="One ${name} less">−</button>
            <span class="cart-line__quantity">${line.quantity}</span>
            <button type="button" class="icon-button" data-action="increase" data-item-id="${id}"
              data-focus-key="increase:${id}" aria-label="One ${name} more"${isMaxedOut ? ' disabled' : ''}>+</button>
            <button type="button" class="link-button" data-action="remove" data-item-id="${id}"
              data-focus-key="remove:${id}">Remove<span class="visually-hidden"> ${name}</span></button>
          </div>
        </li>`;
}

/**
 * Builds the complete cart HTML.
 *
 * @param {Totals} totals
 * @param {string | null} discountCode           The code stored on the cart.
 * @param {ReadonlyArray<string>} [maxedOutItemIds=[]]  Items whose "+" button is disabled.
 * @returns {string}
 */
export function cartTemplate(totals, discountCode, maxedOutItemIds = []) {
  if (totals.lines.length === 0) {
    return '<p class="cart__empty">Your order is empty. Pick something tasty from the menu.</p>';
  }

  const lines = totals.lines
    .map((line) => cartLineTemplate(line, maxedOutItemIds.includes(line.itemId)))
    .join('');

  const discounts = totals.discounts
    .map(
      (discount) => `
        <div class="receipt__row receipt__row--discount">
          <dt>${escapeHtml(discount.label)}</dt>
          <dd>${formatCents(-discount.amountCents)}</dd>
        </div>`,
    )
    .join('');

  const vatLines = totals.vat
    .map(
      (vat) => `
        <div class="receipt__row">
          <dt>incl. ${Math.round(vat.rate * 100)} % VAT on ${formatCents(vat.grossCents)}</dt>
          <dd>${formatCents(vat.vatCents)}</dd>
        </div>`,
    )
    .join('');

  return `
    <ul class="cart-lines">${lines}
    </ul>
    <dl class="receipt">
      <div class="receipt__row">
        <dt>Subtotal</dt>
        <dd>${formatCents(totals.subtotalCents)}</dd>
      </div>${discounts}
      <div class="receipt__row receipt__row--total">
        <dt>Total</dt>
        <dd>${formatCents(totals.totalCents)}</dd>
      </div>
    </dl>
    ${discountMessageTemplate(totals.discountCodeStatus, discountCode)}
    <dl class="receipt receipt--vat">${vatLines}
    </dl>`;
}

/**
 * Replaces the content of `container` with the rendered cart.
 *
 * @param {HTMLElement} container
 * @param {Totals} totals
 * @param {string | null} discountCode
 * @param {ReadonlyArray<string>} [maxedOutItemIds=[]]
 * @returns {void}
 */
export function renderCart(container, totals, discountCode, maxedOutItemIds = []) {
  container.innerHTML = cartTemplate(totals, discountCode, maxedOutItemIds);
}

/**
 * Shows the number of items, e.g. "3 items". Plain text, so textContent
 * is the simplest and safest tool: it never interprets HTML.
 *
 * @param {HTMLElement} element
 * @param {number} itemCount
 * @returns {void}
 */
export function renderCartCount(element, itemCount) {
  element.textContent = itemCount === 1 ? '1 item' : `${itemCount} items`;
}
