# Primitives vs. references

> Used in: [Step 01](../build/01-manual-setup-and-primitives.md) · Foundation for Step 02 (immutable updates)

## The question

Why does `let price = burger.priceCents; price += 100;` leave the menu untouched, while
`const copy = { ...burger }` still shares the `tags` array with the original? And why does
`const` not stop anybody from changing an object?

## Mental model

JavaScript has two kinds of values.

**Primitives** – seven types: `string`, `number`, `bigint`, `boolean`, `undefined`, `null`,
`symbol`. They are **immutable**: `990` can never become `991`; you can only put a *different*
number into a variable. Assigning a primitive copies the value.

**Objects** – everything else: plain objects, arrays, functions, dates, maps …
A variable does not *contain* the object. It contains a **reference** – think of it as an address
of the object in memory. Assigning an object copies the **address**, not the object.

```text
const a = { priceCents: 990 };        a ──┐
const b = a;                          b ──┴──► { priceCents: 990 }

const c = { ...a };                   c ─────► { priceCents: 990 }   (a new object)
```

Two consequences:

1. **Shared mutation.** Changing the object through `b` is visible through `a` – there is only
   one object.
2. **Identity comparison.** `===` on objects compares addresses: `a === b` is `true`,
   `a === c` is `false`, even though `c` looks identical.

> Strictly speaking, JavaScript always copies the value of a variable ("pass by value"). For
> objects that value *is* a reference. That is sometimes called "call by sharing".

## Minimal example

```js
let price = 990;
let newPrice = price;
newPrice = newPrice + 100;
console.log(price, newPrice); // 990 1090  ← primitives are independent

const item = { tags: ['vegan'] };
const sameItem = item;
sameItem.tags.push('spicy');
console.log(item.tags);        // ['vegan', 'spicy']  ← one object, two names

const copy = { ...item };      // shallow copy
console.log(copy === item);            // false – new outer object
console.log(copy.tags === item.tags);  // true  – inner array is shared!
```

### `const` is not `freeze`

```js
const order = { total: 0 };
order.total = 990;  // allowed: the object changes, the binding does not
order = {};         // TypeError: the binding is constant
```

`const` protects the **variable** (it always points to the same object).
`Object.freeze` protects the **object** (its properties cannot change). Neither implies the other.

### Freezing is shallow

`Object.freeze(item)` freezes the properties of `item`. If a property holds another object (like
`tags`), that inner object is still mutable. You have to freeze it as well – which is exactly what
`defineItem` in `src/data/menu.js` does.

## How BiteTrack uses it

`npm run inspect:menu` demonstrates every point:

| Section | Shows |
|---|---|
| 2. Primitives are copied | `price` changes, `burger.priceCents` stays 990. |
| 3. Objects are shared by reference | `sameBurger === MENU[0]` is `true`; the spread copy is a new object but shares `tags`. |
| 4. The menu is frozen | Writing to a frozen property throws in strict mode. |

From Step 02 on, this knowledge becomes a design rule: **we never mutate state – we create new
objects**. Then `oldCart !== newCart` tells us cheaply that something changed, which is the basis
for the store in Step 05.

## Common pitfalls

- **Accidental shared state.** Passing an object into a function and modifying it there changes
  the caller's object, too.
- **Believing spread is a deep copy.** `{ ...obj }` and `[...arr]` copy one level. For a real deep
  copy of plain data use `structuredClone(obj)`.
- **Comparing objects with `===` to check equal content.** It checks identity. Compare the
  properties you care about (for example `a.id === b.id`).
- **Silent failures.** Writing to a frozen object in sloppy mode (the browser console, `node -e`)
  is ignored without an error. Modules are strict and throw.
