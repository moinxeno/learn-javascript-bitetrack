/**
 * BiteTrack discount rules.
 *
 * Discounts are data, not code: the pricing functions in
 * src/domain/pricing.js read these rules, so adding a new code
 * means adding an object here, not writing a new `if`.
 *
 * All amounts are integer euro cents, like everywhere else in BiteTrack.
 */

/** @typedef {import('./menu.js').MenuCategory} MenuCategory */

/**
 * An automatic bundle discount.
 * One item from each listed category forms one bundle;
 * every complete bundle in the cart reduces the price by `amountCents`.
 *
 * @typedef {object} BundleDeal
 * @property {string} label                          Text shown on the receipt.
 * @property {ReadonlyArray<MenuCategory>} categories Categories that form one bundle.
 * @property {number} amountCents                     Discount per complete bundle.
 */

/**
 * A code that takes a percentage off the amount after the bundle discount.
 *
 * @typedef {object} PercentageCode
 * @property {'percentage'} type
 * @property {string} code      Upper-case code the customer types, e.g. "STUDENT10".
 * @property {string} label     Text shown on the receipt.
 * @property {number} percent   Whole percent: 10 means 10 %.
 */

/**
 * A code that takes a fixed amount off, once the order is big enough.
 *
 * @typedef {object} FixedAmountCode
 * @property {'fixed'} type
 * @property {string} code
 * @property {string} label
 * @property {number} amountCents       Amount taken off.
 * @property {number} minSubtotalCents  The subtotal must be at least this amount.
 */

/**
 * The `type` property tells the two shapes apart ("discriminated union").
 *
 * @typedef {PercentageCode | FixedAmountCode} DiscountCode
 */

/**
 * The categories of the meal deal, in a constant of their own so that
 * the JSDoc type can check every entry against MenuCategory.
 *
 * @type {ReadonlyArray<MenuCategory>}
 */
const MEAL_DEAL_CATEGORIES = Object.freeze(['burgers', 'sides', 'drinks']);

/**
 * Burger + side + drink = 1,50 € off, automatically.
 *
 * @type {Readonly<BundleDeal>}
 */
export const MEAL_DEAL = Object.freeze({
  label: 'Meal deal (burger + side + drink)',
  categories: MEAL_DEAL_CATEGORIES,
  amountCents: 150,
});

/**
 * All discount codes the truck currently accepts.
 *
 * @type {ReadonlyArray<Readonly<DiscountCode>>}
 */
export const DISCOUNT_CODES = Object.freeze([
  Object.freeze({
    type: 'percentage',
    code: 'STUDENT10',
    label: 'Student discount (10 %)',
    percent: 10,
  }),
  Object.freeze({
    type: 'fixed',
    code: 'LUNCH2',
    label: 'Lunch special (2 € off from 15 €)',
    amountCents: 200,
    minSubtotalCents: 1500,
  }),
]);
