# Array methods: filter, find and reduce

> Used in: [Step 02](../build/02-functional-cart-engine.md) and every following step

## The question

In Step 01 we counted sold-out items with a `for…of` loop and two `let` counters. Step 02 does the
same with `filter` and `reduce`, and the whole cart engine contains no classic loop at all.
Why is that better, and how do you pick the right method?

## Mental model

A loop says **how** to walk through an array. An array method says **what** you want from it.
Pick the method by the **shape of the answer**:

| You want … | Method | Input → output | BiteTrack example |
|---|---|---|---|
| every element, transformed | `map` | n elements → n elements | cart lines → priced lines |
| some of the elements | `filter` | n elements → 0…n elements | menu → available items |
| the first matching element | `find` | n elements → 1 element or `undefined` | menu → item with id `side-fries` |
| a yes/no answer | `some` / `every` | n elements → `true`/`false` | "is this item already in the cart?" |
| one combined value | `reduce` | n elements → 1 value of any type | lines → subtotal; lines → `{ rate: amount }` |

`map`, `filter` and `reduce` (and `find`, `some`, `every`) **never change the original array**.
`map` and `filter` always return a **new** array. (Beware: `sort`, `reverse`, `push`, `splice`
*do* change the array they are called on.)

## Minimal example

```js
const prices = [990, 390, 290];

prices.map((cents) => cents * 2);                // [1980, 780, 580]
prices.filter((cents) => cents < 500);           // [390, 290]
prices.find((cents) => cents < 500);             // 390
prices.some((cents) => cents > 1000);            // false
prices.reduce((sum, cents) => sum + cents, 0);   // 1670
```

### How `reduce` works

`reduce` carries an **accumulator** through the array. The callback receives the accumulator so
far and the current element, and returns the next accumulator:

```text
reduce((sum, cents) => sum + cents, 0)

step   sum   cents   returns
1        0     990       990
2      990     390      1380
3     1380     290      1670   ← final result
```

The second argument (`0`) is the **initial value**. Always pass it: without it, `reduce` uses the
first element as the start value and throws a `TypeError` on an empty array.

The accumulator does not have to be a number. `calculateVatBreakdown` builds an **object**:

```js
lines.reduce(
  (groups, line) => ({ ...groups, [line.taxRate]: (groups[line.taxRate] ?? 0) + line.lineTotalCents }),
  {},
);
// { '0.07': 1380, '0.19': 290 }
```

`?? 0` ("nullish coalescing") means "use 0 if there is no value yet".

## How BiteTrack uses it

`countBundles` chains three methods and is a good exercise in reading pipelines:

```js
const unitsPerCategory = categories.map((category) =>   // for each category …
  pricedLines
    .filter((line) => line.category === category)       // … take its lines …
    .reduce((sum, line) => sum + line.quantity, 0),     // … and add up the units
);
return Math.min(...unitsPerCategory);                    // smallest count = complete bundles
```

Read it from the inside out, and say each step out loud. If a chain needs more than three methods,
give the intermediate result a name instead.

Compare the Step 01 loop with its Step 02 version in `scripts/inspect-menu.js`:

```js
// Step 01
let soldOut = 0;
let unitsInTruck = 0;
for (const item of MENU) {
  unitsInTruck = unitsInTruck + item.stock;
  if (item.stock === 0) {
    soldOut = soldOut + 1;
  }
}

// Step 02
const soldOutItems = MENU.filter((item) => !isInStock(item));
const unitsInTruck = MENU.reduce((sum, item) => sum + item.stock, 0);
```

The second version has no `let`, no counter that could be updated in the wrong place, and every
line answers exactly one question.

## Common pitfalls

- **Using `map` for side effects.** If you do not use the returned array, you want `for…of` or
  `forEach`, not `map`. (We still use `for…of` for printing – that is a side effect.)
- **`find` vs. `filter`.** `find` returns an element or `undefined`; `filter` returns an array,
  possibly empty. `if (menu.filter(…))` is always true, because an empty array is truthy.
- **Forgetting the initial value of `reduce`.** See above.
- **Returning nothing from an arrow function with braces.** `x => { x * 2 }` returns `undefined`.
  Write `x => x * 2`, or `x => { return x * 2; }`. To return an object literal, wrap it in
  parentheses: `x => ({ value: x })`.
- **Performance worries too early.** A chain like `filter` + `reduce` walks the array twice.
  For a menu of ten items this is irrelevant; clarity wins. Spreading the accumulator in `reduce`
  copies it on every step – also fine for a handful of tax rates, but avoid it for thousands of
  elements.
- **Newer alternatives.** ES2024 added `Object.groupBy(lines, (line) => line.taxRate)`. We use
  `reduce` because it shows what grouping actually does, and because our `jsconfig.json` targets
  ES2022.
