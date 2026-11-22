# Step 02 – The functional cart engine

> Branch: `step-02-functional-cart-engine` (starts from `step-01-manual-setup-and-primitives`)

## Goal

By the end of this step BiteTrack can calculate a real receipt – still without any user interface:

```text
1 × Classic Smash Burger              9,90 €
1 × Hand-Cut Fries                    3,90 €
1 × Cola 0.33 l                       2,90 €
Subtotal                             16,70 €
Meal deal (burger + side + drink)    -1,50 €
Student discount (10 %)              -1,52 €
TOTAL                                13,68 €
incl. 7 % VAT on 11,30 €              0,74 €
incl. 19 % VAT on 2,38 €              0,38 €
```

You will:

- model the cart as plain data and change it only through **pure functions**,
- use `map`, `filter`, `find`, `some` and `reduce` instead of loops with counters,
- update data **immutably** with the spread syntax,
- describe discounts as data instead of `if` chains,
- calculate the VAT contained in gross prices, including discounts, to the exact cent,
- prove all of it with **54 automated tests** using only Node's built-in test runner.

## Prerequisites

- Step 01 finished (or `git switch step-01-manual-setup-and-primitives && npm ci`).
- Read, or keep open: [Primitives vs. references](../concepts/primitives-vs-references.md) and
  [Money as integer cents](../concepts/money-as-integer-cents.md).

## The design in one picture

```mermaid
flowchart LR
  menu["data/menu.js<br/>MENU"]
  discounts["data/discounts.js<br/>MEAL_DEAL, DISCOUNT_CODES"]
  cart["domain/cart.js<br/>addItem, removeItem, …"]
  inventory["domain/inventory.js<br/>isInStock, canAddToCart, …"]
  pricing["domain/pricing.js<br/>calculateTotals"]
  receipt["Totals<br/>(receipt object)"]
  cart --> inventory
  cart --> pricing
  inventory --> pricing
  menu --> pricing
  discounts --> pricing
  pricing --> receipt
```

Three decisions shape every file in this step:

1. **The cart stores only ids and quantities.** Names and prices always come from the menu, so a
   price exists in exactly one place.
2. **Functions never change their arguments.** They return a new cart, or the *same* cart when
   nothing changed. See [Immutability and pure functions](../concepts/immutability-and-pure-functions.md).
3. **No DOM, no storage, no globals in `src/domain/`.** That is what makes the code testable in Node.

## Step 1: Create the branch

```bash
git switch -c step-02-functional-cart-engine
```

## Step 2: Discount rules as data – `src/data/discounts.js`

```js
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
```

- **`import('./menu.js').MenuCategory`** inside a JSDoc comment imports a *type* only. It does not
  load `menu.js` at runtime.
- **`BundleDeal`** – the meal deal is "one item from each of these categories". A cart with
  2 burgers, 3 sides and 1 drink contains **one** complete bundle.
- **`PercentageCode | FixedAmountCode`** – a *discriminated union*: both shapes have a `type`
  property with a different literal value. After checking `rule.type === 'percentage'`, the editor
  knows that `rule.percent` exists.
- **`MEAL_DEAL_CATEGORIES`** gets its own constant with an explicit type. As in Step 01, the type
  checker can only verify the category names when it knows the expected type.

## Step 3: The cart engine – `src/domain/cart.js`

Create `src/domain/cart.js`:

```js
/**
 * The cart engine.
 *
 * Every function in this module is PURE:
 * - it only reads its arguments (no global state, no DOM, no storage),
 * - it never changes its arguments,
 * - it returns a NEW cart whenever something changes,
 * - it returns the SAME cart object when nothing changes.
 *
 * The last rule makes change detection cheap: `newCart !== oldCart`
 * means "something changed". The store in Step 05 relies on it.
 *
 * The cart stores only item ids and quantities. Names and prices are
 * looked up in the menu when the cart is priced (src/domain/pricing.js),
 * so the menu stays the single source of truth for prices.
 */

/**
 * One line of the cart: which item, how many.
 *
 * @typedef {object} CartLine
 * @property {string} itemId    The `id` of a MenuItem.
 * @property {number} quantity  A positive integer.
 */

/**
 * @typedef {object} Cart
 * @property {ReadonlyArray<Readonly<CartLine>>} lines  In the order items were first added.
 * @property {string | null} discountCode               Normalised (trimmed, upper case) or null.
 */

/**
 * Throws if `quantity` is not a positive integer.
 *
 * @param {number} quantity
 * @returns {void}
 * @throws {RangeError}
 */
function assertPositiveQuantity(quantity) {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new RangeError(`Quantity must be a positive integer, received: ${quantity}`);
  }
}

/**
 * Creates an empty cart.
 *
 * @returns {Cart}
 */
export function createCart() {
  return { lines: [], discountCode: null };
}

/**
 * Returns how many units of an item are in the cart (0 if none).
 *
 * @param {Cart} cart
 * @param {string} itemId
 * @returns {number}
 */
export function getQuantity(cart, itemId) {
  const line = cart.lines.find((cartLine) => cartLine.itemId === itemId);
  return line === undefined ? 0 : line.quantity;
}

/**
 * Returns the total number of units in the cart.
 *
 * @example
 * countItems({ lines: [{ itemId: 'a', quantity: 2 }, { itemId: 'b', quantity: 1 }], discountCode: null }); // 3
 *
 * @param {Cart} cart
 * @returns {number}
 */
export function countItems(cart) {
  return cart.lines.reduce((total, line) => total + line.quantity, 0);
}

/**
 * Adds units of an item. If the item is already in the cart,
 * its quantity grows; otherwise a new line is appended.
 *
 * @param {Cart} cart
 * @param {string} itemId
 * @param {number} [quantity=1]  A positive integer.
 * @returns {Cart} A new cart.
 * @throws {RangeError} If `quantity` is not a positive integer.
 */
export function addItem(cart, itemId, quantity = 1) {
  assertPositiveQuantity(quantity);

  const isAlreadyInCart = cart.lines.some((line) => line.itemId === itemId);

  if (!isAlreadyInCart) {
    return {
      ...cart,
      lines: [...cart.lines, { itemId, quantity }],
    };
  }

  return {
    ...cart,
    lines: cart.lines.map((line) =>
      line.itemId === itemId ? { ...line, quantity: line.quantity + quantity } : line,
    ),
  };
}

/**
 * Removes an item completely.
 *
 * @param {Cart} cart
 * @param {string} itemId
 * @returns {Cart} A new cart, or the same cart if the item was not in it.
 */
export function removeItem(cart, itemId) {
  const isInCart = cart.lines.some((line) => line.itemId === itemId);
  if (!isInCart) {
    return cart;
  }

  return {
    ...cart,
    lines: cart.lines.filter((line) => line.itemId !== itemId),
  };
}

/**
 * Sets the quantity of an item that is already in the cart.
 * A quantity of 0 removes the line.
 *
 * @param {Cart} cart
 * @param {string} itemId
 * @param {number} quantity  0 or a positive integer.
 * @returns {Cart} A new cart, or the same cart if nothing changed.
 * @throws {RangeError} If `quantity` is negative or not an integer.
 */
export function setQuantity(cart, itemId, quantity) {
  if (quantity === 0) {
    return removeItem(cart, itemId);
  }
  assertPositiveQuantity(quantity);

  const currentQuantity = getQuantity(cart, itemId);
  if (currentQuantity === 0 || currentQuantity === quantity) {
    return cart;
  }

  return {
    ...cart,
    lines: cart.lines.map((line) => (line.itemId === itemId ? { ...line, quantity } : line)),
  };
}

/**
 * Stores a discount code on the cart, normalised to upper case without
 * surrounding spaces. An empty string or `null` removes the code.
 * Whether the code is valid is decided later, when the cart is priced.
 *
 * @param {Cart} cart
 * @param {string | null} code
 * @returns {Cart} A new cart, or the same cart if the code did not change.
 */
export function setDiscountCode(cart, code) {
  const normalisedCode = code === null || code.trim() === '' ? null : code.trim().toUpperCase();
  if (normalisedCode === cart.discountCode) {
    return cart;
  }
  return { ...cart, discountCode: normalisedCode };
}
```

Go through the functions one by one:

| Function | Array method | Why this one |
|---|---|---|
| `getQuantity` | `find` | We need **one** line (or none). `find` stops at the first match. |
| `countItems` | `reduce` | Many lines → **one** number. |
| `addItem` | `some`, then `map` or spread | `some` answers yes/no. A new item is appended with `[...cart.lines, newLine]`; an existing line is replaced with `map`. |
| `removeItem` | `some`, then `filter` | `filter` keeps every line except one. |
| `setQuantity` | `map` | Same length, one element replaced. |

Three details worth noticing:

- **`{ ...cart, lines: … }`** copies the cart and overwrites one property. The `discountCode` is
  carried over without being mentioned.
- **`line.itemId === itemId ? { ...line, quantity: … } : line`** – unchanged lines are returned
  as they are. The new cart *shares* them with the old one. That is called **structural sharing**:
  cheap, and safe as long as nobody mutates.
- **"Return the same cart when nothing changes."** `removeItem` checks with `some` first and returns
  `cart` itself if there is nothing to remove. `filter` would always create a new array, and a
  new array would look like a change.

`assertPositiveQuantity` is not exported. It throws a `RangeError` (the built-in error type for
"value outside the allowed range") for `0`, `-1`, `1.5` and `NaN`.

## Step 4: Inventory questions – `src/domain/inventory.js`

```js
/**
 * Inventory queries.
 *
 * Small, pure functions that answer questions about the menu and its stock.
 * They never change the menu; in Step 06 the current stock will live in the
 * store, and these same functions will receive updated item objects.
 */
import { getQuantity } from './cart.js';

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('./cart.js').Cart} Cart */

/**
 * Finds a menu item by its id.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {string} itemId
 * @returns {Readonly<MenuItem> | undefined} `undefined` if there is no such item.
 */
export function findMenuItem(menu, itemId) {
  return menu.find((item) => item.id === itemId);
}

/**
 * @param {Readonly<MenuItem>} item
 * @returns {boolean} `true` if at least one unit is left.
 */
export function isInStock(item) {
  return item.stock > 0;
}

/**
 * Returns all items that are not sold out, in menu order.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Array<Readonly<MenuItem>>}
 */
export function getAvailableItems(menu) {
  return menu.filter(isInStock);
}

/**
 * How many more units of `item` can still go into this cart?
 *
 * @param {Readonly<MenuItem>} item
 * @param {Cart} cart
 * @returns {number} 0 or more.
 */
export function getRemainingStock(item, cart) {
  return Math.max(0, item.stock - getQuantity(cart, item.id));
}

/**
 * Can `quantity` more units of `item` be added without selling more than we have?
 *
 * @param {Readonly<MenuItem>} item
 * @param {Cart} cart
 * @param {number} [quantity=1]
 * @returns {boolean}
 */
export function canAddToCart(item, cart, quantity = 1) {
  return quantity <= getRemainingStock(item, cart);
}
```

- `getAvailableItems(menu)` passes `isInStock` **directly** to `filter`. `menu.filter(isInStock)`
  and `menu.filter((item) => isInStock(item))` do the same; the short form works because `filter`
  calls the function with the element as first argument.
- `getRemainingStock` uses `Math.max(0, …)`, so a cart that somehow contains more than the stock
  still reports `0` and never a negative number.
- `cart.js` does not know about stock and `inventory.js` does not change carts. In Step 05 the store
  combines both: "if `canAddToCart`, then `addItem`".

## Step 5: From cart to receipt – `src/domain/pricing.js`

This is the biggest file of the step. Read the header comment first: it shows the pipeline.

```js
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
```

### `priceLines` – `map` + `find`

Each cart line becomes a `PricedLine` with name, category, unit price and line total. An unknown id
is a programming error, so we throw instead of silently skipping the line.

### `countBundles` – `map` + `filter` + `reduce` + `Math.min`

For each category of the deal, `filter` picks the matching lines and `reduce` adds up their
quantities. That gives an array like `[2, 3, 1]` (burgers, sides, drinks). The number of complete
bundles is the **smallest** of these numbers: `Math.min(...[2, 3, 1])` is `1`. The spread `...`
turns the array into separate arguments, because `Math.min` does not accept an array.
`Math.min()` without arguments is `Infinity`, which is why an empty category list returns `0` early.

### `calculateDiscounts` – rules applied in a fixed order

1. The meal deal, automatically, once per complete bundle.
2. At most one code, applied to what is left after the meal deal.

Instead of returning `undefined` or throwing for a bad code, the function reports a
**status**: `'none'`, `'applied'`, `'unknown'` or `'minimum-not-reached'`. In Step 04 the UI will
show the matching message.

Note how `rule.type === 'percentage'` narrows the union: inside the `if`, the editor offers
`rule.percent`; after it, only `FixedAmountCode` is left, so `rule.minSubtotalCents` is known.

### `calculateVatBreakdown` – grouping with `reduce`

German receipts must show the VAT contained in the total, per rate. Our prices are gross prices, so
the VAT inside a gross amount is

```text
VAT = gross × rate / (1 + rate)        e.g. 1070 × 0.07 / 1.07 = 70
```

The function works in four steps:

1. **Group** the line totals by tax rate with `reduce`. The accumulator is an object such as
   `{ '0.07': 1380, '0.19': 290 }`. Property keys are always strings, so `[line.taxRate]` turns
   `0.07` into `'0.07'`.
2. **Convert** the object into a sorted array with `Object.entries`, `map` and `sort`.
3. **Share the discount** between the rates in proportion to their amounts. Each share is rounded
   to whole cents, and the last rate takes whatever rounding difference is left. That guarantees
   that the shares add up to the discount **exactly**.
4. **Extract** the VAT from each discounted gross amount and round it once.

The test `keeps the VAT lines consistent with the total` checks the key promise: the gross amounts
of all VAT lines add up to the total, to the cent.

### `calculateTotals` – putting it together

Runs every step and returns one `Totals` object. Note the **destructuring**
`const { discounts, codeStatus } = calculateDiscounts(…)`: it takes two properties out of the
returned object in one line.

## Step 6: Add the test scripts to `package.json`

```json
{
  "name": "bitetrack",
  "version": "0.1.0",
  "description": "A hand-built point-of-sale and inventory app for a food truck. Vanilla JavaScript, no frameworks.",
  "private": true,
  "type": "module",
  "license": "MIT",
  "engines": {
    "node": ">=22.12.0"
  },
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "node --test",
    "test:watch": "node --test --watch",
    "inspect:menu": "node scripts/inspect-menu.js"
  },
  "devDependencies": {
    "vite": "^8.3.8"
  }
}
```

| Script | What it does |
|---|---|
| `test` | `node --test` finds and runs all test files. Without arguments it looks for files named like `*.test.js` (and a few other patterns) everywhere except `node_modules/`. |
| `test:watch` | Re-runs the tests whenever you save a file. Stop it with `Ctrl` + `C`. |

No test framework is installed: `node:test` and `node:assert` ship with Node.
Read [Testing with the Node test runner](../concepts/testing-with-node-test-runner.md).

## Step 7: A test helper – `tests/helpers/deepFreeze.js`

```js
/**
 * Test helper: freezes an object and everything inside it.
 *
 * We freeze the inputs of our tests. Test files are ES modules and
 * therefore run in strict mode, so if a function under test tried to
 * mutate its input, the assignment would throw a TypeError and the
 * test would fail. That turns "does not mutate its arguments" into
 * something we can actually check.
 *
 * This file is not picked up as a test: Node's test runner only runs
 * files whose names match patterns like `*.test.js`.
 *
 * @template T
 * @param {T} value
 * @returns {T} The same value, now deeply frozen.
 */
export function deepFreeze(value) {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
  }
  return value;
}
```

This is how we **prove** that our functions are pure: the test inputs are deep-frozen, so any
attempt to mutate them throws. The file name does not end in `.test.js`, so the runner does not
treat it as a test.

## Step 8: The tests

Create the four test files. Read the expected values in the comments – every number was calculated
by hand first.

`tests/menu.test.js` checks the **data**:

```js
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
```

`tests/cart.test.js`:

```js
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
```

`tests/inventory.test.js`:

```js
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
```

`tests/pricing.test.js`:

```js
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
```

> **Why is `tests/` not in `jsconfig.json`?** The editor has no type information for Node's
> built-in modules such as `node:test` unless we install the `@types/node` package. We keep
> Vite as the only dependency, so the tests are not type-checked. They still run, and the code they
> test is checked.

## Step 9: Run the tests

```bash
npm test
```

The end of the output should read:

```text
ℹ tests 54
ℹ suites 17
ℹ pass 54
ℹ fail 0
```

Now break something on purpose to see a failing test. In `src/domain/cart.js`, change `addItem`
so that it mutates the cart:

```js
  if (!isAlreadyInCart) {
    cart.lines.push({ itemId, quantity }); // wrong: mutates the argument
    return cart;
  }
```

Run `npm test` again. The result is surprising: **53 tests still pass**, and exactly one fails with

```text
TypeError [Error]: Cannot add property 2, object is not extensible
```

The failing test is `appends a new line for a new item`, the one whose input cart is deep-frozen.
All other tests build their carts from a fresh `createCart()`, so the mutation goes unnoticed: the
returned cart even has the right content. That is the point of `deepFreeze` – a mutating function
can produce correct-looking results, and only a frozen input exposes it. (It also suggests a habit:
freeze the inputs of every test that checks purity.)

Undo the change and all 54 tests pass again.

## Step 10: Use the engine from Node – `scripts/inspect-menu.js`

Section 5 now asks its questions with `filter` and `reduce` instead of a loop with counters, and a
new section 6 prints the sample receipt from the top of this guide. The complete file:

```js
/**
 * Inspect the BiteTrack menu from the terminal.
 *
 * Run it with:  npm run inspect:menu
 *
 * This script imports the very same modules the browser uses.
 * That only works because package.json declares "type": "module",
 * which tells Node to treat this .js file as an ES module.
 */
import { CATEGORIES, MENU } from '../src/data/menu.js';
import { addItem, createCart, setDiscountCode } from '../src/domain/cart.js';
import { isInStock } from '../src/domain/inventory.js';
import { formatCents } from '../src/domain/money.js';
import { calculateTotals } from '../src/domain/pricing.js';

console.log('=== 1. The menu as a table ===');

/** @type {Array<{ id: string, name: string, category: string, price: string, vat: string, stock: number }>} */
const rows = [];
for (const item of MENU) {
  rows.push({
    id: item.id,
    name: item.name,
    category: item.category,
    price: formatCents(item.priceCents),
    // 0.07 * 100 is 7.000000000000001 in JavaScript, so we round.
    vat: `${Math.round(item.taxRate * 100)} %`,
    stock: item.stock,
  });
}
console.table(rows);

console.log('\n=== 2. Primitives are copied ===');

const burger = MENU[0];
let price = burger.priceCents;
price = price + 100;
console.log('local copy of the price:', price);
console.log('price in the menu:      ', burger.priceCents);

console.log('\n=== 3. Objects are shared by reference ===');

const sameBurger = MENU[0];
const copiedBurger = { ...MENU[0] };
console.log('sameBurger === MENU[0]:            ', sameBurger === MENU[0]);
console.log('copiedBurger === MENU[0]:          ', copiedBurger === MENU[0]);
console.log('copiedBurger.tags === MENU[0].tags:', copiedBurger.tags === MENU[0].tags);

console.log('\n=== 4. The menu is frozen ===');

try {
  // @ts-expect-error -- deliberate: we want to see the runtime error.
  burger.priceCents = 0;
} catch (error) {
  if (error instanceof TypeError) {
    console.log('TypeError:', error.message);
  } else {
    throw error;
  }
}
console.log('price is still:', formatCents(burger.priceCents));

console.log('\n=== 5. A first look at the inventory ===');

// Step 01 used a for…of loop with two counters here.
// Step 02 asks the same questions with array methods: no counters, no mutation.
const soldOutItems = MENU.filter((item) => !isInStock(item));
const unitsInTruck = MENU.reduce((sum, item) => sum + item.stock, 0);

for (const item of soldOutItems) {
  console.log(`sold out: ${item.name}`);
}
console.log(
  `${MENU.length} items in ${CATEGORIES.length} categories, ${soldOutItems.length} sold out, ${unitsInTruck} units in the truck.`,
);

console.log('\n=== 6. A sample order ===');

let cart = createCart();
cart = addItem(cart, 'burger-classic');
cart = addItem(cart, 'side-fries');
cart = addItem(cart, 'drink-cola');
cart = setDiscountCode(cart, 'student10');

const totals = calculateTotals(cart, MENU);
for (const line of totals.lines) {
  console.log(`${line.quantity} × ${line.name.padEnd(30)} ${formatCents(line.lineTotalCents).padStart(9)}`);
}
console.log(`${'Subtotal'.padEnd(34)} ${formatCents(totals.subtotalCents).padStart(9)}`);
for (const discount of totals.discounts) {
  console.log(`${discount.label.padEnd(34)} ${formatCents(-discount.amountCents).padStart(9)}`);
}
console.log(`${'TOTAL'.padEnd(34)} ${formatCents(totals.totalCents).padStart(9)}`);
for (const vat of totals.vat) {
  const label = `incl. ${Math.round(vat.rate * 100)} % VAT on ${formatCents(vat.grossCents)}`;
  console.log(`${label.padEnd(34)} ${formatCents(vat.vatCents).padStart(9)}`);
}
```

```bash
npm run inspect:menu
```

`padEnd` and `padStart` fill a string with spaces up to a length. That is how the receipt gets its
columns in the terminal.

## Step 11: Use the engine from the browser – `src/main.js`

The console toolbox now contains the cart functions:

```js
/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * There is still no user interface (that comes in Step 03). In Step 02 we
 * add the cart engine to the console toolbox so you can play with it.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { addItem, createCart, removeItem, setDiscountCode, setQuantity } from './domain/cart.js';
import { getAvailableItems } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { calculateTotals } from './domain/pricing.js';

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories loaded.`);
console.table(MENU);

/*
 * Variables in a module are private to that module. They do NOT end up on
 * `window`, so typing `MENU` in the browser console gives a ReferenceError.
 * For learning purposes only, we deliberately put a read-only "toolbox"
 * on the global object so you can experiment in the console.
 * Object.assign is used because plain `window.bitetrack = ...` would be
 * flagged by the editor's type checker (window has no such property).
 */
Object.assign(globalThis, {
  bitetrack: Object.freeze({
    MENU,
    CATEGORIES,
    TAX_RATES,
    formatCents,
    createCart,
    addItem,
    removeItem,
    setQuantity,
    setDiscountCode,
    getAvailableItems,
    calculateTotals,
  }),
});

console.info(
  "Try it: bitetrack.calculateTotals(bitetrack.addItem(bitetrack.createCart(), 'burger-classic'), bitetrack.MENU)",
);
```

Start `npm run dev`, open the console and build a cart step by step:

```js
let cart = bitetrack.createCart();
cart = bitetrack.addItem(cart, 'burger-black-bean', 2);
cart = bitetrack.addItem(cart, 'drink-lemonade', 2);
cart = bitetrack.setDiscountCode(cart, 'lunch2');
bitetrack.calculateTotals(cart, bitetrack.MENU);
```

Notice the pattern `cart = f(cart, …)`: the functions never change `cart`, so we have to keep the
result. Forget the `cart =` and nothing happens – a mistake every beginner makes once. In Step 05 the
store will do this bookkeeping for us.

## Checkpoint

```text
bitetrack/
├── scripts/
│   └── inspect-menu.js          (changed)
├── src/
│   ├── data/
│   │   ├── discounts.js         (new)
│   │   └── menu.js
│   ├── domain/
│   │   ├── cart.js              (new)
│   │   ├── inventory.js         (new)
│   │   ├── money.js
│   │   └── pricing.js           (new)
│   └── main.js                  (changed)
├── tests/                       (new)
│   ├── helpers/
│   │   └── deepFreeze.js
│   ├── cart.test.js
│   ├── inventory.test.js
│   ├── menu.test.js
│   └── pricing.test.js
└── package.json                 (changed: test scripts)
```

- [ ] `npm test` reports 54 passing tests.
- [ ] `npm run inspect:menu` prints the receipt with a total of 13,68 €.
- [ ] You can explain why `removeItem` returns the *same* cart when the item is missing.
- [ ] You can explain why the VAT lines always add up to the total.

```bash
git add .
git commit -m "Step 02: functional cart engine with discounts, VAT and tests"
```

## Further reading

- [Array methods: filter, find and reduce](../concepts/array-methods-filter-find-reduce.md)
- [Immutability and pure functions](../concepts/immutability-and-pure-functions.md)
- [Testing with the Node test runner](../concepts/testing-with-node-test-runner.md)

Next: [Step 03 – rendering the menu into the DOM](03-dom-manipulation-and-rendering.md).
