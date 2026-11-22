/**
 * Tests for src/domain/pricing.js.
 *
 * Every expected amount below was calculated by hand. The comments show
 * the arithmetic, so you can follow (and double-check) each number.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { addItem, createCart, setDiscountCode } from '../src/domain/cart.js';
import {
  calculateDiscounts,
  calculateTotals,
  calculateVatBreakdown,
  countBundles,
  findDiscountCode,
  priceLines,
  sumLineTotals,
} from '../src/domain/pricing.js';
import { deepFreeze } from './helpers/deepFreeze.js';

/** Classic burger (9,90 €) + fries (3,90 €) + cola (2,90 €) = 16,70 €. */
const mealCart = deepFreeze(
  addItem(addItem(addItem(createCart(), 'burger-classic'), 'side-fries'), 'drink-cola'),
);

describe('priceLines and sumLineTotals', () => {
  it('looks up names and prices and multiplies by quantity', () => {
    const lines = priceLines(addItem(createCart(), 'burger-halloumi', 2), MENU);
    assert.deepEqual(lines, [
      {
        itemId: 'burger-halloumi',
        name: 'Grilled Halloumi Burger',
        category: 'burgers',
        quantity: 2,
        unitPriceCents: 1050,
        lineTotalCents: 2100,
        taxRate: 0.07,
      },
    ]);
  });

  it('sums the line totals', () => {
    assert.equal(sumLineTotals(priceLines(mealCart, MENU)), 1670); // 990 + 390 + 290
  });

  it('throws for an item that is not on the menu', () => {
    assert.throws(() => priceLines(addItem(createCart(), 'pizza'), MENU), /Unknown menu item/);
  });
});

describe('countBundles', () => {
  it('counts complete burger + side + drink sets', () => {
    let cart = addItem(createCart(), 'burger-classic', 2);
    cart = addItem(cart, 'side-fries', 3);
    cart = addItem(cart, 'drink-water', 2);
    assert.equal(countBundles(priceLines(cart, MENU), ['burgers', 'sides', 'drinks']), 2);
  });

  it('returns 0 if one category is missing', () => {
    const cart = addItem(addItem(createCart(), 'burger-classic'), 'side-fries');
    assert.equal(countBundles(priceLines(cart, MENU), ['burgers', 'sides', 'drinks']), 0);
  });

  it('returns 0 for an empty list of categories', () => {
    assert.equal(countBundles(priceLines(mealCart, MENU), []), 0);
  });
});

describe('findDiscountCode', () => {
  it('ignores case and surrounding spaces', () => {
    assert.equal(findDiscountCode(' student10 ')?.code, 'STUDENT10');
  });

  it('returns undefined for unknown codes', () => {
    assert.equal(findDiscountCode('FREEFOOD'), undefined);
  });
});

describe('calculateDiscounts', () => {
  const mealLines = priceLines(mealCart, MENU);

  it('applies the meal deal automatically', () => {
    assert.deepEqual(calculateDiscounts(mealLines, null), {
      discounts: [{ label: 'Meal deal (burger + side + drink)', amountCents: 150 }],
      codeStatus: 'none',
    });
  });

  it('applies a percentage code to the amount after the meal deal', () => {
    const { discounts, codeStatus } = calculateDiscounts(mealLines, 'STUDENT10');
    assert.equal(codeStatus, 'applied');
    // (1670 − 150) × 10 % = 152
    assert.deepEqual(discounts[1], { label: 'Student discount (10 %)', amountCents: 152 });
  });

  it('reports a fixed code whose minimum is not reached', () => {
    // 1670 ≥ 1500 would be fine, so use a smaller cart: 990 < 1500
    const lines = priceLines(addItem(createCart(), 'burger-classic'), MENU);
    assert.deepEqual(calculateDiscounts(lines, 'LUNCH2'), {
      discounts: [],
      codeStatus: 'minimum-not-reached',
    });
  });

  it('applies a fixed code once the minimum is reached', () => {
    const { discounts } = calculateDiscounts(mealLines, 'LUNCH2');
    assert.deepEqual(discounts[1], { label: 'Lunch special (2 € off from 15 €)', amountCents: 200 });
  });

  it('reports unknown codes and keeps the automatic discounts', () => {
    const result = calculateDiscounts(mealLines, 'FREEFOOD');
    assert.equal(result.codeStatus, 'unknown');
    assert.equal(result.discounts.length, 1);
  });

  it('never takes off more than the remaining amount', () => {
    // Custom rules: no bundle deal, one absurdly large fixed code.
    /** @type {import('../src/domain/pricing.js').DiscountRules} */
    const tinyRules = {
      bundleDeal: { label: 'none', categories: [], amountCents: 0 },
      codes: [
        { type: 'fixed', code: 'HUGE', label: 'Huge', amountCents: 10_000, minSubtotalCents: 0 },
      ],
    };
    const lines = priceLines(addItem(createCart(), 'drink-water'), MENU);
    const { discounts } = calculateDiscounts(lines, 'HUGE', tinyRules);
    assert.equal(discounts[0].amountCents, 250);
  });
});

describe('calculateVatBreakdown', () => {
  it('extracts the VAT from gross prices without a discount', () => {
    const lines = priceLines(addItem(createCart(), 'drink-lemonade'), MENU);
    // 350 × 0.19 / 1.19 = 55.88… → 56
    assert.deepEqual(calculateVatBreakdown(lines, 0), [
      { rate: 0.19, grossCents: 350, vatCents: 56, netCents: 294 },
    ]);
  });

  it('shares the discount between the rates and keeps the cents exact', () => {
    const lines = priceLines(mealCart, MENU);
    // Food 1380 (7 %), drinks 290 (19 %), discount 302.
    // Food share: round(302 × 1380 / 1670) = round(249.56) = 250 → gross 1130
    // Drink share: 302 − 250 = 52                               → gross 238
    // VAT food:  round(1130 × 0.07 / 1.07) = round(73.93) = 74
    // VAT drink: round(238 × 0.19 / 1.19)  = round(38.00) = 38
    assert.deepEqual(calculateVatBreakdown(lines, 302), [
      { rate: 0.07, grossCents: 1130, vatCents: 74, netCents: 1056 },
      { rate: 0.19, grossCents: 238, vatCents: 38, netCents: 200 },
    ]);
  });

  it('returns an empty list for an empty cart', () => {
    assert.deepEqual(calculateVatBreakdown([], 0), []);
  });
});

describe('calculateTotals', () => {
  it('produces a complete receipt', () => {
    const totals = calculateTotals(setDiscountCode(mealCart, 'student10'), MENU);
    assert.equal(totals.itemCount, 3);
    assert.equal(totals.subtotalCents, 1670);
    assert.equal(totals.discountCents, 302); // 150 + 152
    assert.equal(totals.totalCents, 1368);
    assert.equal(totals.discountCodeStatus, 'applied');
  });

  it('keeps the VAT lines consistent with the total', () => {
    const totals = calculateTotals(setDiscountCode(mealCart, 'LUNCH2'), MENU);
    const vatGross = totals.vat.reduce((sum, line) => sum + line.grossCents, 0);
    assert.equal(vatGross, totals.totalCents);
    assert.ok(totals.vat.every((line) => line.netCents + line.vatCents === line.grossCents));
  });

  it('returns zeros for an empty cart', () => {
    const totals = calculateTotals(createCart(), MENU);
    assert.equal(totals.totalCents, 0);
    assert.deepEqual(totals.vat, []);
    assert.deepEqual(totals.discounts, []);
  });
});
