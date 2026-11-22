# JSDoc as type documentation

> Used in: [Step 01](../build/01-manual-setup-and-primitives.md) and every following step

## The question

We do not use TypeScript. How do we still get autocompletion, documentation on hover and
red underlines when we pass the wrong thing – without a compile step?

## Mental model

JSDoc comments are ordinary comments (`/** … */`), so the browser and Node ignore them.
Editors based on VS Code include the TypeScript **language service**, which can read those
comments as types. `jsconfig.json` with `"checkJs": true` switches that checking on for our
project.

```text
your .js file ──► runs in browser / Node   (comments ignored)
      │
      └──────► read by the editor         (comments become types → hints and errors)
```

Nothing is compiled, nothing is installed. The code that runs is exactly the code you wrote.

## Minimal example

```js
/**
 * @typedef {object} Item
 * @property {string} name
 * @property {number} priceCents
 */

/**
 * @param {Item} item
 * @returns {string}
 */
function label(item) {
  return `${item.name}: ${item.priceCents}`;
}

label({ name: 'Fries', priceCents: '390' });
//                                 ~~~~~ Type 'string' is not assignable to type 'number'.
```

## The tags BiteTrack uses

| Tag | Purpose | Example in BiteTrack |
|---|---|---|
| `@typedef` | Name a type (object shape or union). | `MenuItem`, `MenuCategory`, `DietaryTag` |
| `@property` | One field of a `@typedef {object}`. | `@property {number} priceCents` |
| `@param` | Type and meaning of a parameter. | `formatCents(cents)` |
| `@returns` | Type of the return value. | `@returns {string}` |
| `@type` | Type of a variable or constant. | `@type {ReadonlyArray<Readonly<MenuItem>>}` |
| `@enum` / `@readonly` | Document a constant lookup object. | `TAX_RATES` |
| `@throws` | Which errors a function may throw. | `formatCents` throws `TypeError` |
| `@example` | Usage example shown on hover. | `formatCents(990); // "9,90 €"` |
| `// @ts-expect-error` | "The next line is wrong on purpose." Errors if the line is *not* wrong. | `scripts/inspect-menu.js`, section 4 |

Union types of string literals (`'burgers' | 'sides' | …`) are especially useful: the editor
offers the allowed values and rejects typos.

## How BiteTrack uses it

`jsconfig.json` enables `checkJs` and `strict` for `src/`, `scripts/` and `vite.config.js`.
A real example from writing this tutorial: the first version of `menu.js` froze each tags array
inline with `Object.freeze(['vegetarian'])`. The checker reported that this produces a
`readonly string[]`, not a `readonly DietaryTag[]` – so a typo like `'vegtarian'` would have gone
unnoticed. The fix was the small `defineItem(item)` helper: its `@param {MenuItem}` gives every
item literal a known type, and the checker now validates `category` and `tags`.

### Running the check in the terminal (optional)

The editor checks files while you type. To check the whole project at once, you can run the
TypeScript compiler **once, without adding it to the project**:

```bash
npx --yes -p typescript tsc -p jsconfig.json --noEmit
```

`npx -p typescript` downloads the package to a temporary cache, `--noEmit` means "only report
errors, write no files". No output means no errors.

## Common pitfalls

- **Types are not runtime checks.** JSDoc does not stop wrong values coming from outside (user
  input, `localStorage`, network). That is why `formatCents` still has a `Number.isInteger` guard.
- **`{object}` vs. `{Object}`.** Use lowercase `object` for "any non-primitive". Prefer a
  `@typedef` with properties over a bare `object`.
- **Over-annotating.** The checker infers many types itself (`const count = 0` is a number). Annotate
  public functions, exported constants and data shapes; skip the obvious.
- **`@ts-ignore` instead of `@ts-expect-error`.** `@ts-ignore` silences errors forever, even after
  the code is fixed. `@ts-expect-error` complains once the error is gone.
