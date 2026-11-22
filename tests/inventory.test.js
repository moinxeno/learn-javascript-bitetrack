/**
 * Tests for src/domain/inventory.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { addItem, createCart } from '../src/domain/cart.js';
import {
  canAddToCart,
  findMenuItem,
  getAvailableItems,
  getMaxedOutItemIds,
  getRemainingStock,
  isInStock,
} from '../src/domain/inventory.js';

/**
 * Looks up an item that must exist, so the tests can use it without
 * checking for `undefined` every time.
 *
 * @param {string} itemId
 */
function mustFind(itemId) {
  const item = findMenuItem(MENU, itemId);
  assert.ok(item, `test setup: ${itemId} is missing from the menu`);
  return item;
}

describe('findMenuItem', () => {
  it('finds an item by id', () => {
    assert.equal(findMenuItem(MENU, 'side-fries')?.name, 'Hand-Cut Fries');
  });

  it('returns undefined for an unknown id', () => {
    assert.equal(findMenuItem(MENU, 'pizza'), undefined);
  });
});

describe('isInStock and getAvailableItems', () => {
  it('knows that the sweet potato fries are sold out', () => {
    assert.equal(isInStock(mustFind('side-sweet-potato')), false);
    assert.equal(isInStock(mustFind('side-fries')), true);
  });

  it('filters out sold-out items and keeps the menu order', () => {
    const available = getAvailableItems(MENU);
    assert.equal(available.length, MENU.length - 1);
    assert.ok(available.every((item) => item.stock > 0));
    assert.equal(available[0], MENU[0]);
  });
});

describe('getRemainingStock and canAddToCart', () => {
  const brownie = mustFind('dessert-brownie'); // 12 in stock

  it('subtracts what is already in the cart', () => {
    const cart = addItem(createCart(), 'dessert-brownie', 10);
    assert.equal(getRemainingStock(brownie, cart), 2);
    assert.equal(canAddToCart(brownie, cart, 2), true);
    assert.equal(canAddToCart(brownie, cart, 3), false);
  });

  it('never reports a negative remaining stock', () => {
    const cart = addItem(createCart(), 'dessert-brownie', 20);
    assert.equal(getRemainingStock(brownie, cart), 0);
  });

  it('never allows a sold-out item', () => {
    assert.equal(canAddToCart(mustFind('side-sweet-potato'), createCart()), false);
  });
});

describe('getMaxedOutItemIds', () => {
  it('lists the cart items whose whole stock is in the cart', () => {
    let cart = addItem(createCart(), 'dessert-brownie', 12); // all 12 brownies
    cart = addItem(cart, 'drink-cola', 2); // 48 in stock
    assert.deepEqual(getMaxedOutItemIds(cart, MENU), ['dessert-brownie']);
  });

  it('returns an empty list for an empty cart', () => {
    assert.deepEqual(getMaxedOutItemIds(createCart(), MENU), []);
  });
});
