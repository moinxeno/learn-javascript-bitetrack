/**
 * Checkout view: the pay button and its three states.
 *
 *   idle        → "Pay 16,29 €"
 *   processing  → spinner + "Processing payment …", aria-disabled
 *   failed      → error message above an active "Pay" button (try again)
 *
 * While processing we use aria-disabled="true" instead of the disabled
 * attribute: a disabled button cannot keep the keyboard focus, so the
 * focus would jump to <body> in the middle of the payment. The click
 * handler ignores clicks while processing anyway (the action is locked).
 */
import { formatCents } from '../domain/money.js';
import { escapeHtml } from './dom.js';

/** @typedef {import('../store/actions.js').CheckoutState} CheckoutState */

/**
 * @param {CheckoutState} checkout
 * @param {number} totalCents
 * @param {boolean} isCartEmpty
 * @returns {string} HTML, empty for an empty cart.
 */
export function checkoutTemplate(checkout, totalCents, isCartEmpty) {
  if (isCartEmpty) {
    return '';
  }

  const isProcessing = checkout.status === 'processing';
  const error =
    checkout.status === 'failed' && checkout.error !== null
      ? `<p class="checkout__error">${escapeHtml(checkout.error)}</p>`
      : '';
  const label = isProcessing
    ? '<span class="spinner" aria-hidden="true"></span> Processing payment …'
    : `Pay ${formatCents(totalCents)}`;

  return `
    ${error}
    <button type="button" class="button button--pay" data-action="pay" data-focus-key="pay"${
      isProcessing ? ' aria-disabled="true"' : ''
    }>${label}</button>`;
}

/**
 * @param {HTMLElement} container
 * @param {CheckoutState} checkout
 * @param {number} totalCents
 * @param {boolean} isCartEmpty
 * @returns {void}
 */
export function renderCheckout(container, checkout, totalCents, isCartEmpty) {
  container.innerHTML = checkoutTemplate(checkout, totalCents, isCartEmpty);
}
