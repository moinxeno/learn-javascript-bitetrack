# Testing with the Node test runner

> Used in: [Step 02](../build/02-functional-cart-engine.md) and every following step

## The question

Popular JavaScript test frameworks bring hundreds of packages with them. Node has a test runner
built in. What do we get with it, what do we give up, and how do we write good tests for money
calculations?

## Mental model

A test is a small program that calls your code with a known input and **asserts** that the output is
what you expect. If an assertion fails, it throws, and the runner reports the test as failed.

Node provides the pieces:

| Module | Provides |
|---|---|
| `node:test` | `describe` (group tests), `it` or `test` (one test), hooks like `beforeEach`, mocks, the `--watch` mode |
| `node:assert/strict` | `assert.equal`, `assert.deepEqual`, `assert.ok`, `assert.throws`, … |
| `node --test` | Finds test files, runs each in its own process, prints the report |

The `node:` prefix marks a **built-in** module. Nothing to install, nothing in `node_modules/`.

## Minimal example

```js
// tests/example.test.js
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatCents } from '../src/domain/money.js';

describe('formatCents', () => {
  it('formats cents as euros', () => {
    assert.equal(formatCents(990), '9,90 €');
  });

  it('rejects fractional cents', () => {
    assert.throws(() => formatCents(9.9), TypeError);
  });
});
```

```bash
npm test
```

### The assertions we use

| Assertion | Passes when | Use it for |
|---|---|---|
| `assert.equal(a, b)` | `a === b` | numbers, strings, booleans – and **identity** of objects |
| `assert.notEqual(a, b)` | `a !== b` | "a new object was created" |
| `assert.deepEqual(a, b)` | same structure and values | comparing whole objects and arrays |
| `assert.ok(value, message)` | `value` is truthy | custom conditions; the message says what failed |
| `assert.throws(fn, ErrorType)` | `fn()` throws that error type | validation; the second argument can also be a regular expression for the message |

Always import from **`node:assert/strict`**. The non-strict `assert.equal` uses `==`, so
`assert.equal(1, '1')` would pass.

`equal` vs. `deepEqual` mirrors [primitives vs. references](./primitives-vs-references.md):
`assert.equal(newCart, oldCart)` checks that a function returned the *same* object, while
`assert.deepEqual(cart.lines, [...])` checks the *content*. BiteTrack's cart tests use both on
purpose.

## How BiteTrack uses it

- **One test file per module**, in `tests/`, named `<module>.test.js`. `node --test` without
  arguments finds files matching patterns such as `**/*.test.js` and skips `node_modules/`.
  Our helper `tests/helpers/deepFreeze.js` does not match, so it is not run as a test.
- **Test names are sentences.** `it('returns the same cart if the item is not in it')` reads like a
  specification. The report becomes documentation.
- **Hand-calculated expectations.** In `tests/pricing.test.js` the comments show the arithmetic
  (`(1670 − 150) × 10 % = 152`). Never compute the expected value with the code under test – a
  wrong formula would then agree with itself.
- **Invariants.** Besides concrete numbers, some tests check rules that must always hold: the gross
  amounts of all VAT lines add up to the total; `net + vat = gross` for every line.
- **Frozen inputs** prove purity (see [Immutability](./immutability-and-pure-functions.md)).
- **Watch mode** while you work: `npm run test:watch` re-runs the tests on every save.

## Common pitfalls

- **Comparing formatted money strings.** `formatCents` returns a non-breaking space before `€`.
  Compare cents instead, or write `' '` explicitly as in the example above.
- **Floating-point expectations.** `assert.equal(0.1 + 0.2, 0.3)` fails. One more reason for integer
  cents.
- **Testing implementation details.** Test what a function returns, not how it computes it. Then you
  can refactor (Step 01 loop → Step 02 `reduce`) without touching the tests.
- **Tests that depend on each other.** Each `it` must work on its own. Shared fixtures such as
  `cartWithBurgersAndCola` are safe here because they are frozen.
- **No type checking in tests.** Without the `@types/node` package the editor does not know
  `node:test`, so `tests/` is not listed in `jsconfig.json`. That is a deliberate trade-off to keep
  Vite as the only dependency.
