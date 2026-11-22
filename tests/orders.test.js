/**
 * Tests for src/domain/orders.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { addItem, createCart, setDiscountCode } from '../src/domain/cart.js';
import {
  applyStock,
  createInitialStock,
  createOrder,
  deductStock,
  summarizeOrders,
} from '../src/domain/orders.js';
import { calculateTotals } from '../src/domain/pricing.js';
import { deepFreeze } from './helpers/deepFreeze.js';

const PAYMENT = Object.freeze({ transactionId: 'TX-TEST0001', paidAt: '2026-11-22T12:00:00.000Z' });

describe('createInitialStock and applyStock', () => {
  it('reads the stock of every item from the menu', () => {
    const stock = createInitialStock(MENU);
    assert.equal(Object.keys(stock).length, MENU.length);
    assert.equal(stock['dessert-brownie'], 12);
    assert.equal(stock['side-sweet-potato'], 0);
  });

  it('fills the current stock into new menu item objects', () => {
    const menu = applyStock(MENU, { 'dessert-brownie': 2 });
    const brownie = menu.find((item) => item.id === 'dessert-brownie');
    assert.equal(brownie?.stock, 2);
    assert.equal(menu[0].stock, MENU[0].stock); // no entry → menu stock
    assert.notEqual(menu[0], MENU[0]); // the frozen menu is not touched
  });
});

describe('createOrder', () => {
  it('snapshots names, quantities and amounts of the charged totals', () => {
    const cart = setDiscountCode(addItem(createCart(), 'burger-classic', 2), 'STUDENT10');
    const order = createOrder(calculateTotals(cart, MENU), PAYMENT);
    assert.deepEqual(order, {
      id: 'TX-TEST0001',
      paidAt: '2026-11-22T12:00:00.000Z',
      lines: [{ itemId: 'burger-classic', name: 'Classic Smash Burger', quantity: 2, lineTotalCents: 1980 }],
      itemCount: 2,
      subtotalCents: 1980,
      discountCents: 198,
      totalCents: 1782,
    });
  });
});

describe('deductStock', () => {
  it('returns a new stock object with the sold units subtracted', () => {
    const stock = deepFreeze({ 'burger-classic': 40, 'drink-cola': 48 });
    const order = createOrder(
      calculateTotals(addItem(addItem(createCart(), 'burger-classic', 3), 'drink-cola'), MENU),
      PAYMENT,
    );
    const next = deductStock(stock, order);
    assert.deepEqual(next, { 'burger-classic': 37, 'drink-cola': 47 });
    assert.equal(stock['burger-classic'], 40); // unchanged (and frozen)
  });

  it('never goes below zero', () => {
    const order = createOrder(calculateTotals(addItem(createCart(), 'drink-water', 5), MENU), PAYMENT);
    assert.equal(deductStock({ 'drink-water': 2 }, order)['drink-water'], 0);
  });
});

describe('summarizeOrders', () => {
  it('counts orders and items and adds up the revenue', () => {
    const first = createOrder(calculateTotals(addItem(createCart(), 'drink-cola', 2), MENU), PAYMENT);
    const second = createOrder(calculateTotals(addItem(createCart(), 'side-fries'), MENU), PAYMENT);
    assert.deepEqual(summarizeOrders([first, second]), {
      orderCount: 2,
      itemCount: 3,
      revenueCents: 970, // 580 + 390
    });
  });

  it('returns zeros for no orders', () => {
    assert.deepEqual(summarizeOrders([]), { orderCount: 0, itemCount: 0, revenueCents: 0 });
  });
});
