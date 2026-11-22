/**
 * Pricing: from a cart to a receipt.
 *
 * The calculation happens in small, pure steps that are easy to test:
 *
 *   cart ──priceLines──► priced lines ──sumLineTotals──► subtotal
 *                              │
 *                              ├──calculateDiscounts──► discounts
 *                              │
 *                              └──calculateVatBreakdown──► VAT per rate
 *
 * calculateTotals() runs all steps and returns one receipt object.
 *
 * Rules:
 * - All amounts are integer euro cents.
 * - Menu prices are GROSS prices (VAT included).
 * - Discounts reduce the gross amount, so they also reduce the VAT.
 *   The discount is shared between the VAT rates in proportion to their amounts.
 */
import { DISCOUNT_CODES, MEAL_DEAL } from '../data/discounts.js';
import { countItems } from './cart.js';
import { findMenuItem } from './inventory.js';

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('../data/menu.js').MenuCategory} MenuCategory */
/** @typedef {import('../data/discounts.js').BundleDeal} BundleDeal */
/** @typedef {import('../data/discounts.js').DiscountCode} DiscountCode */
/** @typedef {import('./cart.js').Cart} Cart */

/**
 * A cart line enriched with everything the receipt needs.
 *
 * @typedef {object} PricedLine
 * @property {string} itemId
 * @property {string} name
 * @property {MenuCategory} category
 * @property {number} quantity
 * @property {number} unitPriceCents   Gross price of one unit.
 * @property {number} lineTotalCents   unitPriceCents × quantity.
 * @property {number} taxRate
 */

/**
 * @typedef {object} AppliedDiscount
 * @property {string} label
 * @property {number} amountCents  Always positive; it is subtracted from the subtotal.
 */

/**
 * What happened to the discount code on the cart?
 *
 * @typedef {'none' | 'applied' | 'unknown' | 'minimum-not-reached'} DiscountCodeStatus
 */

/**
 * @typedef {object} DiscountResult
 * @property {Array<AppliedDiscount>} discounts
 * @property {DiscountCodeStatus} codeStatus
 */

/**
 * The VAT contained in the amount charged at one rate.
 *
 * @typedef {object} VatLine
 * @property {number} rate        e.g. 0.07
 * @property {number} grossCents  Amount charged at this rate, after discounts.
 * @property {number} vatCents    VAT contained in grossCents.
 * @property {number} netCents    grossCents − vatCents.
 */

/**
 * @typedef {object} DiscountRules
 * @property {Readonly<BundleDeal>} bundleDeal
 * @property {ReadonlyArray<Readonly<DiscountCode>>} codes
 */

/**
 * @typedef {object} Totals
 * @property {Array<PricedLine>} lines
 * @property {number} itemCount
 * @property {number} subtotalCents
 * @property {Array<AppliedDiscount>} discounts
 * @property {number} discountCents
 * @property {number} totalCents
 * @property {Array<VatLine>} vat
 * @property {DiscountCodeStatus} discountCodeStatus
 */

/** @type {DiscountRules} */
const DEFAULT_RULES = Object.freeze({ bundleDeal: MEAL_DEAL, codes: DISCOUNT_CODES });

/**
 * Looks up every cart line in the menu and calculates the line totals.
 *
 * @param {Cart} cart
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Array<PricedLine>}
 * @throws {Error} If a cart line refers to an item that is not on the menu.
 */
export function priceLines(cart, menu) {
  return cart.lines.map((line) => {
    const item = findMenuItem(menu, line.itemId);
    if (item === undefined) {
      throw new Error(`Unknown menu item in cart: ${line.itemId}`);
    }
    return {
      itemId: item.id,
      name: item.name,
      category: item.category,
      quantity: line.quantity,
      unitPriceCents: item.priceCents,
      lineTotalCents: item.priceCents * line.quantity,
      taxRate: item.taxRate,
    };
  });
}

/**
 * @param {ReadonlyArray<PricedLine>} pricedLines
 * @returns {number} The sum of all line totals in cents.
 */
export function sumLineTotals(pricedLines) {
  return pricedLines.reduce((sum, line) => sum + line.lineTotalCents, 0);
}

/**
 * Counts how many complete bundles the lines contain.
 * Example: 2 burgers, 3 sides, 1 drink → 1 complete burger + side + drink bundle.
 *
 * @param {ReadonlyArray<PricedLine>} pricedLines
 * @param {ReadonlyArray<MenuCategory>} categories
 * @returns {number}
 */
export function countBundles(pricedLines, categories) {
  if (categories.length === 0) {
    return 0;
  }
  const unitsPerCategory = categories.map((category) =>
    pricedLines
      .filter((line) => line.category === category)
      .reduce((sum, line) => sum + line.quantity, 0),
  );
  return Math.min(...unitsPerCategory);
}

/**
 * Finds a discount code (case-insensitive).
 *
 * @param {string} code
 * @param {ReadonlyArray<Readonly<DiscountCode>>} [codes=DISCOUNT_CODES]
 * @returns {Readonly<DiscountCode> | undefined}
 */
export function findDiscountCode(code, codes = DISCOUNT_CODES) {
  const wanted = code.trim().toUpperCase();
  return codes.find((discountCode) => discountCode.code === wanted);
}

/**
 * Calculates all discounts for the priced lines.
 *
 * Order of application:
 * 1. The bundle deal, automatically, once per complete bundle.
 * 2. At most one discount code, on the amount left after step 1.
 *
 * @param {ReadonlyArray<PricedLine>} pricedLines
 * @param {string | null} discountCode
 * @param {DiscountRules} [rules=DEFAULT_RULES]
 * @returns {DiscountResult}
 */
export function calculateDiscounts(pricedLines, discountCode, rules = DEFAULT_RULES) {
  const subtotalCents = sumLineTotals(pricedLines);

  const bundles = countBundles(pricedLines, rules.bundleDeal.categories);
  /** @type {Array<AppliedDiscount>} */
  const bundleDiscounts =
    bundles === 0
      ? []
      : [
          {
            label: bundles === 1 ? rules.bundleDeal.label : `${rules.bundleDeal.label} × ${bundles}`,
            amountCents: Math.min(subtotalCents, bundles * rules.bundleDeal.amountCents),
          },
        ];

  if (discountCode === null) {
    return { discounts: bundleDiscounts, codeStatus: 'none' };
  }

  const rule = findDiscountCode(discountCode, rules.codes);
  if (rule === undefined) {
    return { discounts: bundleDiscounts, codeStatus: 'unknown' };
  }

  const remainingCents =
    subtotalCents - bundleDiscounts.reduce((sum, discount) => sum + discount.amountCents, 0);

  if (rule.type === 'percentage') {
    const amountCents = Math.round((remainingCents * rule.percent) / 100);
    return {
      discounts: [...bundleDiscounts, { label: rule.label, amountCents }],
      codeStatus: 'applied',
    };
  }

  if (subtotalCents < rule.minSubtotalCents) {
    return { discounts: bundleDiscounts, codeStatus: 'minimum-not-reached' };
  }

  return {
    discounts: [
      ...bundleDiscounts,
      { label: rule.label, amountCents: Math.min(rule.amountCents, remainingCents) },
    ],
    codeStatus: 'applied',
  };
}

/**
 * Calculates the VAT contained in the amount charged, grouped by VAT rate.
 *
 * The discount is shared between the rates in proportion to their gross amounts.
 * Each share is rounded to whole cents; the last rate takes the rounding
 * difference, so the shares always add up to exactly `discountCents`.
 *
 * @param {ReadonlyArray<PricedLine>} pricedLines
 * @param {number} discountCents  Total discount, 0 ≤ discountCents ≤ subtotal.
 * @returns {Array<VatLine>} Sorted by rate, lowest first.
 */
export function calculateVatBreakdown(pricedLines, discountCents) {
  const subtotalCents = sumLineTotals(pricedLines);
  if (subtotalCents === 0) {
    return [];
  }

  /** @type {Record<string, number>} */
  const emptyGroups = {};
  const grossByRate = pricedLines.reduce(
    (groups, line) => ({
      ...groups,
      [line.taxRate]: (groups[line.taxRate] ?? 0) + line.lineTotalCents,
    }),
    emptyGroups,
  );

  const groups = Object.entries(grossByRate)
    .map(([rate, grossCents]) => ({ rate: Number(rate), grossCents }))
    .sort((a, b) => a.rate - b.rate);

  const roundedShares = groups.map((group) =>
    Math.round((discountCents * group.grossCents) / subtotalCents),
  );
  const sharesExceptLast = roundedShares.slice(0, -1).reduce((sum, share) => sum + share, 0);

  return groups.map((group, index) => {
    const isLast = index === groups.length - 1;
    const discountShare = isLast ? discountCents - sharesExceptLast : roundedShares[index];
    const grossCents = group.grossCents - discountShare;
    const vatCents = Math.round((grossCents * group.rate) / (1 + group.rate));
    return { rate: group.rate, grossCents, vatCents, netCents: grossCents - vatCents };
  });
}

/**
 * Turns a cart into a complete receipt.
 *
 * @param {Cart} cart
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {DiscountRules} [rules=DEFAULT_RULES]
 * @returns {Totals}
 */
export function calculateTotals(cart, menu, rules = DEFAULT_RULES) {
  const lines = priceLines(cart, menu);
  const subtotalCents = sumLineTotals(lines);
  const { discounts, codeStatus } = calculateDiscounts(lines, cart.discountCode, rules);
  const discountCents = discounts.reduce((sum, discount) => sum + discount.amountCents, 0);

  return {
    lines,
    itemCount: countItems(cart),
    subtotalCents,
    discounts,
    discountCents,
    totalCents: subtotalCents - discountCents,
    vat: calculateVatBreakdown(lines, discountCents),
    discountCodeStatus: codeStatus,
  };
}
