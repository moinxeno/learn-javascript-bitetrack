# Money as integer cents

> Used in: [Step 01](../build/01-manual-setup-and-primitives.md) · Essential for Step 02 (totals, discounts, VAT)

## The question

A burger costs 9,90 €. Why do we store `priceCents: 990` instead of `price: 9.9`?

## Mental model

JavaScript has a single `number` type: a 64-bit binary floating-point number (IEEE 754).
Binary fractions can represent halves, quarters and eighths exactly, but **not** tenths or
hundredths – just as decimal cannot write ⅓ exactly (0.333…). So the computer stores the closest
binary value, and tiny errors appear:

```js
0.1 + 0.2;            // 0.30000000000000004
0.07 * 100;           // 7.000000000000001
9.9 * 3;              // 29.700000000000003
```

**Integers**, on the other hand, are exact up to `Number.MAX_SAFE_INTEGER`
(9 007 199 254 740 991). That is about 90 trillion euros in cents – enough for a food truck.

The rule: **calculate with integer cents, format only for display.**

```text
data (cents) ──► calculations (cents) ──► formatCents() ──► "9,90 €" on screen
```

## Minimal example

```js
// Classic burger + halloumi burger + fries
// Floating point: wrong
const total = 9.9 + 10.5 + 3.9;          // 24.299999999999997

// Integer cents: exact
const totalCents = 990 + 1050 + 390;     // 2430
formatCents(totalCents);                 // "24,30 €"
```

## How BiteTrack uses it

- Every price in `src/data/menu.js` is a field named `priceCents`. The unit is part of the name, so
  nobody accidentally mixes euros and cents.
- `formatCents` in `src/domain/money.js` refuses anything that is not an integer
  (`Number.isInteger`). A wrong unit fails loudly instead of showing 0,10 € for a burger.
- Formatting uses the built-in `Intl.NumberFormat` with the `de-DE` locale and currency `EUR`:
  comma as decimal separator, euro sign after the number.
- Prices are **gross** prices (VAT included), as German law requires for consumer prices. VAT rates
  like `0.07` are not money; they stay decimals. Whenever a rate is applied to cents, the result is
  rounded back to whole cents with `Math.round` – you will do this in Step 02 when the receipt
  shows the VAT contained in the total.

## Common pitfalls

- **Rounding too early or too often.** Round once per calculated amount, at a clearly defined
  point (Step 02 discusses per-line vs. per-total rounding).
- **Comparing formatted strings.** `formatCents(990)` returns `"9,90 €"` with a **non-breaking
  space** (U+00A0) before `€`. A test that expects `'9,90 €'` typed with a normal space fails.
  Compare cents, not strings, wherever possible.
- **`toFixed` for money.** `(1.005).toFixed(2)` is `"1.00"`, not `"1.01"`, for the same binary
  reason. Use integer cents and `Intl.NumberFormat`.
- **Parsing user input with `parseFloat`.** Convert input to cents immediately, for example
  `Math.round(Number(input) * 100)`, and validate the result with `Number.isInteger`.
