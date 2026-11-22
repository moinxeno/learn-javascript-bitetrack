/**
 * Tests for src/domain/cart.js.
 *
 * Every input cart is deep-frozen. If a function mutated it,
 * strict mode would throw and the test would fail.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addItem,
  countItems,
  createCart,
  getQuantity,
  removeItem,
  setDiscountCode,
  setQuantity,
} from '../src/domain/cart.js';
import { deepFreeze } from './helpers/deepFreeze.js';

/** A cart with 2 classic burgers and 1 cola. */
const cartWithBurgersAndCola = deepFreeze({
  lines: [
    { itemId: 'burger-classic', quantity: 2 },
    { itemId: 'drink-cola', quantity: 1 },
  ],
  discountCode: null,
});

describe('createCart', () => {
  it('creates an empty cart without a discount code', () => {
    assert.deepEqual(createCart(), { lines: [], discountCode: null });
  });

  it('creates a new object every time', () => {
    assert.notEqual(createCart(), createCart());
  });
});

describe('getQuantity and countItems', () => {
  it('returns the quantity of one item, or 0', () => {
    assert.equal(getQuantity(cartWithBurgersAndCola, 'burger-classic'), 2);
    assert.equal(getQuantity(cartWithBurgersAndCola, 'side-fries'), 0);
  });

  it('counts all units', () => {
    assert.equal(countItems(cartWithBurgersAndCola), 3);
    assert.equal(countItems(createCart()), 0);
  });
});

describe('addItem', () => {
  it('appends a new line for a new item', () => {
    const cart = addItem(cartWithBurgersAndCola, 'side-fries');
    assert.deepEqual(cart.lines, [
      { itemId: 'burger-classic', quantity: 2 },
      { itemId: 'drink-cola', quantity: 1 },
      { itemId: 'side-fries', quantity: 1 },
    ]);
  });

  it('increases the quantity of an existing line', () => {
    const cart = addItem(cartWithBurgersAndCola, 'drink-cola', 2);
    assert.equal(getQuantity(cart, 'drink-cola'), 3);
    assert.equal(cart.lines.length, 2);
  });

  it('returns a new cart and leaves the old one untouched', () => {
    const cart = addItem(cartWithBurgersAndCola, 'drink-cola');
    assert.notEqual(cart, cartWithBurgersAndCola);
    assert.equal(getQuantity(cartWithBurgersAndCola, 'drink-cola'), 1);
  });

  it('reuses unchanged line objects (structural sharing)', () => {
    const cart = addItem(cartWithBurgersAndCola, 'drink-cola');
    assert.equal(cart.lines[0], cartWithBurgersAndCola.lines[0]);
    assert.notEqual(cart.lines[1], cartWithBurgersAndCola.lines[1]);
  });

  it('rejects quantities that are not positive integers', () => {
    for (const quantity of [0, -1, 1.5, Number.NaN]) {
      assert.throws(() => addItem(cartWithBurgersAndCola, 'drink-cola', quantity), RangeError);
    }
  });
});

describe('removeItem', () => {
  it('removes the whole line', () => {
    const cart = removeItem(cartWithBurgersAndCola, 'burger-classic');
    assert.deepEqual(cart.lines, [{ itemId: 'drink-cola', quantity: 1 }]);
  });

  it('returns the same cart if the item is not in it', () => {
    assert.equal(removeItem(cartWithBurgersAndCola, 'side-fries'), cartWithBurgersAndCola);
  });
});

describe('setQuantity', () => {
  it('replaces the quantity', () => {
    const cart = setQuantity(cartWithBurgersAndCola, 'burger-classic', 5);
    assert.equal(getQuantity(cart, 'burger-classic'), 5);
  });

  it('removes the line when the quantity is 0', () => {
    const cart = setQuantity(cartWithBurgersAndCola, 'drink-cola', 0);
    assert.equal(getQuantity(cart, 'drink-cola'), 0);
    assert.equal(cart.lines.length, 1);
  });

  it('returns the same cart when nothing changes', () => {
    assert.equal(setQuantity(cartWithBurgersAndCola, 'burger-classic', 2), cartWithBurgersAndCola);
    assert.equal(setQuantity(cartWithBurgersAndCola, 'side-fries', 3), cartWithBurgersAndCola);
  });

  it('rejects negative and fractional quantities', () => {
    assert.throws(() => setQuantity(cartWithBurgersAndCola, 'drink-cola', -2), RangeError);
    assert.throws(() => setQuantity(cartWithBurgersAndCola, 'drink-cola', 0.5), RangeError);
  });
});

describe('setDiscountCode', () => {
  it('normalises the code to upper case without spaces', () => {
    const cart = setDiscountCode(cartWithBurgersAndCola, '  student10 ');
    assert.equal(cart.discountCode, 'STUDENT10');
  });

  it('removes the code for an empty string or null', () => {
    const withCode = setDiscountCode(cartWithBurgersAndCola, 'LUNCH2');
    assert.equal(setDiscountCode(withCode, '   ').discountCode, null);
    assert.equal(setDiscountCode(withCode, null).discountCode, null);
  });

  it('returns the same cart when the code does not change', () => {
    assert.equal(setDiscountCode(cartWithBurgersAndCola, null), cartWithBurgersAndCola);
  });
});
