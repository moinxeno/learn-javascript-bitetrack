# Immutability and pure functions

> Used in: [Step 02](../build/02-functional-cart-engine.md) · Foundation for Step 05 (the store)

## The question

`addItem(cart, 'side-fries')` does not add fries to `cart`. It returns a **new** cart that
contains them, and `cart` stays exactly as it was. Isn't that wasteful and awkward? Why would
anybody write code like this?

## Mental model

A **pure function** is like a calculator key:

1. **Same input → same output.** `calculateTotals(cart, MENU)` always returns the same receipt for
   the same cart. It does not depend on the clock, on `localStorage`, on the DOM or on global
   variables.
2. **No side effects.** It does not change its arguments, write to the screen, store anything or
   send requests. Its only effect is its return value.

**Immutability** is the matching rule for data: once created, a value is never changed. To
"change" it, you create a new value with the difference.

```text
cart v1 ──addItem──► cart v2 ──setQuantity──► cart v3
   │                    │                        │
 still there          still there             current
```

What we get in return:

| Benefit | Why |
|---|---|
| **Testable** | No setup, no mocks: call the function, compare the result. Our 54 tests run in about 0.1 s. |
| **Predictable** | Nobody can change your cart behind your back, because nobody can change it at all. |
| **Cheap change detection** | `newCart !== oldCart` means "something changed". No deep comparison needed. Step 05 re-renders the UI exactly when this is true. |
| **History for free** | Old versions stay intact. Undo is "go back to the previous object". |

## Minimal example

```js
// Impure: mutates its argument
function addItemMutating(cart, itemId) {
  cart.lines.push({ itemId, quantity: 1 });
  return cart;
}

// Pure: returns a new cart
function addItem(cart, itemId) {
  return { ...cart, lines: [...cart.lines, { itemId, quantity: 1 }] };
}

const before = { lines: [], discountCode: null };
const after = addItem(before, 'side-fries');

before.lines.length;   // 0 – untouched
after.lines.length;    // 1
before === after;      // false – something changed
```

### The immutable update toolbox

| Goal | Mutating (avoid) | Immutable |
|---|---|---|
| change a property | `obj.a = 1` | `{ ...obj, a: 1 }` |
| append | `arr.push(x)` | `[...arr, x]` |
| remove | `arr.splice(i, 1)` | `arr.filter((el) => el.id !== id)` |
| replace one element | `arr[i] = x` | `arr.map((el) => (el.id === id ? x : el))` |
| sort | `arr.sort(fn)` | `[...arr].sort(fn)` (or `arr.toSorted(fn)`, ES2023) |

### Structural sharing

`{ ...cart, lines: … }` does **not** copy everything. It creates one new cart object and one new
`lines` array, but the **unchanged lines are the same objects** as before. Only the path to the
change is new:

```text
old cart ──► old lines ──► line A ◄── new lines ◄── new cart
                     └───► line B (old)
                                    line B' (new) ◄─┘
```

The test `reuses unchanged line objects (structural sharing)` in `tests/cart.test.js` checks
exactly this: `cart.lines[0] === oldCart.lines[0]` is `true`. Sharing is only safe because nobody
mutates – the two ideas need each other.

### "Return the same object when nothing changes"

Immutability makes `!==` mean "changed" – but only if functions do not create new objects for no
reason. That is why `removeItem` returns `cart` itself when the item is not in it, and
`setQuantity` returns `cart` when the quantity is the same. `filter` would have returned a new,
identical array, and the UI would have re-rendered for nothing.

## How BiteTrack uses it

- Every function in `src/domain/` is pure. The header of `cart.js` states the four rules.
- The test inputs are deep-frozen (`tests/helpers/deepFreeze.js`). Test files are ES modules, so
  strict mode turns every mutation attempt into a `TypeError`.
- Local variables inside a function may still be built step by step – purity is about what a
  function does to the **outside world**, not about never writing `const x = …` twice. We still
  prefer expressions over `let` and `push`, because they are easier to read.
- The impure parts – DOM, `localStorage`, timers, the payment API – will live at the edges of the
  app (`ui/`, `services/`, `store/`), and they call the pure core.

## Common pitfalls

- **Forgetting to keep the result.** `addItem(cart, 'fries');` on its own line does nothing visible.
  Write `cart = addItem(cart, 'fries');`. The store in Step 05 handles this for you.
- **Shallow copies.** `{ ...cart }` copies one level. `copy.lines.push(x)` still mutates the
  original's array. Copy every level you change.
- **Hidden impurity.** `Date.now()`, `Math.random()` or reading a global inside a function make it
  impure. Pass such values in as arguments instead (the payment mock in Step 06 does this).
- **Freezing everything in production code.** `Object.freeze` is a great safety net for constant
  data like the menu and in tests. For data that changes constantly (the cart), the convention
  "never mutate" plus tests is enough.
