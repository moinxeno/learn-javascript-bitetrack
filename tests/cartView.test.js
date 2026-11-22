/**
 * Tests for cartTemplate in src/ui/cartView.js.
 *
 * Because the template is a pure function from totals to a string,
 * we can test the rendered HTML in Node without any browser.
 * We check for meaningful fragments instead of comparing the whole
 * string, so changes to whitespace or indentation do not break the tests.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { addItem, createCart, setDiscountCode } from '../src/domain/cart.js';
import { calculateTotals } from '../src/domain/pricing.js';
import { cartTemplate } from '../src/ui/cartView.js';

/**
 * Renders a cart the same way main.js does.
 *
 * @param {import('../src/domain/cart.js').Cart} cart
 * @returns {string}
 */
function render(cart) {
  return cartTemplate(calculateTotals(cart, MENU), cart.discountCode);
}

const NBSP = ' ';

describe('cartTemplate', () => {
  it('shows a friendly message for an empty cart', () => {
    assert.match(render(createCart()), /Your order is empty/);
  });

  it('renders one list item per cart line with quantity, name and price', () => {
    const html = render(addItem(addItem(createCart(), 'burger-classic', 2), 'drink-cola'));
    assert.equal(html.match(/<li class="cart-line">/g)?.length, 2);
    assert.ok(html.includes('<span class="cart-line__quantity">2</span>'));
    assert.ok(html.includes('Classic Smash Burger'));
    assert.ok(html.includes(`19,80${NBSP}€`)); // 2 × 990
  });

  it('gives every line −, + and Remove buttons for event delegation', () => {
    const html = render(addItem(createCart(), 'drink-cola'));
    for (const action of ['decrease', 'increase', 'remove']) {
      assert.ok(html.includes(`data-action="${action}" data-item-id="drink-cola"`), action);
      assert.ok(html.includes(`data-focus-key="${action}:drink-cola"`), action);
    }
  });

  it('disables the + button only for maxed-out items', () => {
    const cart = addItem(addItem(createCart(), 'dessert-brownie', 12), 'drink-cola');
    const html = cartTemplate(calculateTotals(cart, MENU), null, ['dessert-brownie']);
    assert.match(html, /data-focus-key="increase:dessert-brownie"[^>]*disabled>/);
    assert.doesNotMatch(html, /data-focus-key="increase:drink-cola"[^>]*disabled>/);
  });

  it('shows discounts as negative amounts and the total', () => {
    const cart = addItem(addItem(addItem(createCart(), 'burger-classic'), 'side-fries'), 'drink-cola');
    const html = render(cart);
    assert.ok(html.includes('Meal deal (burger + side + drink)'));
    assert.ok(html.includes(`-1,50${NBSP}€`));
    assert.ok(html.includes(`15,20${NBSP}€`)); // 1670 − 150
  });

  it('lists the VAT per rate', () => {
    const html = render(addItem(createCart(), 'drink-lemonade'));
    assert.ok(html.includes(`incl. 19 % VAT on 3,50${NBSP}€`));
    assert.ok(html.includes(`0,56${NBSP}€`));
  });

  it('reports applied and invalid codes', () => {
    const cart = addItem(createCart(), 'burger-classic');
    assert.match(render(setDiscountCode(cart, 'student10')), /Code <strong>STUDENT10<\/strong> applied/);
    assert.match(render(setDiscountCode(cart, 'nope')), /<strong>NOPE<\/strong> is not valid/);
    assert.match(render(setDiscountCode(cart, 'lunch2')), /needs a higher order value/);
  });

  it('escapes a malicious discount code instead of rendering it as HTML', () => {
    const cart = setDiscountCode(addItem(createCart(), 'burger-classic'), '<img src=x onerror=alert(1)>');
    const html = render(cart);
    assert.ok(!html.includes('<IMG'));
    assert.ok(html.includes('&lt;IMG SRC=X ONERROR=ALERT(1)&gt;'));
  });
});
