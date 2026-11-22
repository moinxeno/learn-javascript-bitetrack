/**
 * Data integrity tests for src/data/menu.js and src/data/discounts.js.
 *
 * Data has no logic, but it can still be wrong: a duplicate id, a price
 * typed as 9.9 instead of 990, a category that does not exist.
 * These tests catch such mistakes before a customer does.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DISCOUNT_CODES, MEAL_DEAL } from '../src/data/discounts.js';
import { CATEGORIES, MENU, TAX_RATES } from '../src/data/menu.js';

describe('MENU', () => {
  it('has unique ids', () => {
    const ids = MENU.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it('stores every price as a positive integer number of cents', () => {
    for (const item of MENU) {
      assert.ok(Number.isInteger(item.priceCents) && item.priceCents > 0, item.id);
    }
  });

  it('only uses known categories and tax rates', () => {
    const knownRates = Object.values(TAX_RATES);
    for (const item of MENU) {
      assert.ok(CATEGORIES.includes(item.category), `${item.id}: ${item.category}`);
      assert.ok(knownRates.includes(item.taxRate), `${item.id}: ${item.taxRate}`);
    }
  });

  it('has a non-negative integer stock for every item', () => {
    for (const item of MENU) {
      assert.ok(Number.isInteger(item.stock) && item.stock >= 0, item.id);
    }
  });

  it('has at least one item in every category', () => {
    for (const category of CATEGORIES) {
      assert.ok(
        MENU.some((item) => item.category === category),
        category,
      );
    }
  });

  it('is frozen, including the nested tags arrays', () => {
    assert.ok(Object.isFrozen(MENU));
    assert.ok(MENU.every((item) => Object.isFrozen(item) && Object.isFrozen(item.tags)));
  });
});

describe('discount rules', () => {
  it('has unique, upper-case codes', () => {
    const codes = DISCOUNT_CODES.map((rule) => rule.code);
    assert.equal(new Set(codes).size, codes.length);
    assert.ok(codes.every((code) => code === code.toUpperCase()));
  });

  it('uses integer cents for every amount', () => {
    assert.ok(Number.isInteger(MEAL_DEAL.amountCents));
    for (const rule of DISCOUNT_CODES) {
      if (rule.type === 'fixed') {
        assert.ok(Number.isInteger(rule.amountCents) && Number.isInteger(rule.minSubtotalCents));
      }
    }
  });

  it('builds the meal deal from existing categories', () => {
    assert.ok(MEAL_DEAL.categories.every((category) => CATEGORIES.includes(category)));
  });
});
