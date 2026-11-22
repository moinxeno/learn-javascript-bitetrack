# ES modules: import and export

> Used in: [Step 01](../build/01-manual-setup-and-primitives.md)

## The question

BiteTrack is split into many small files. How does `main.js` get the `MENU` from `menu.js`,
why can't the browser console see it, and why is `euroFormatter` created only once even though
two files import `money.js`?

## Mental model

Think of every module as a **closed box**:

- Everything inside is private by default. Top-level `const`, `let`, `function` do **not** become
  global variables.
- `export` cuts a labelled window into the box.
- `import` looks through another box's window. It sees the **live** value, not a copy.
- Each box is built (evaluated) **exactly once**, the first time anybody imports it. Every later
  import gets the same box.

## Minimal example

```js
// counter.js
export let count = 0;
export function increment() {
  count = count + 1;
}
const secret = 'not exported';
```

```js
// app.js
import { count, increment } from './counter.js';

console.log(count); // 0
increment();
console.log(count); // 1  ← live binding: we see the module's current value
// count = 5;       // TypeError: imports are read-only from the outside
// secret;          // ReferenceError: never exported
```

### Named vs. default exports

```js
export const MENU = [];               // named export   → import { MENU } from './menu.js';
export default defineConfig({});      // default export → import config from './vite.config.js';
```

BiteTrack uses **named exports** everywhere in `src/`. They have one fixed name, so editors can
auto-import them and a typo is an error. `vite.config.js` uses a default export only because Vite
requires it.

### Relative paths vs. bare specifiers

- `'./data/menu.js'` – a **relative path**. Works everywhere.
- `'vite'` – a **bare specifier** (just a package name). Node looks it up in `node_modules/`.
  Browsers do not know `node_modules/`; Vite rewrites bare specifiers for the browser during
  development and bundles them for production.

## How BiteTrack uses it

```js
// src/main.js
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { formatCents } from './domain/money.js';
```

- `menu.js` exports `TAX_RATES`, `CATEGORIES` and `MENU`, but **not** `defineItem`. The helper is an
  implementation detail.
- `money.js` creates `euroFormatter` at the top level. Since a module is evaluated once, Node and
  the browser create it once, and every caller of `formatCents` shares it.
- Typing `MENU` in the browser console gives a `ReferenceError`: the variable lives in the module's
  box, not on `window`. That is why `main.js` deliberately publishes a `bitetrack` object for
  experimenting.

## Common pitfalls

- **Forgetting the `.js` extension** in relative imports (see
  [type: module](./package-json-and-type-module.md#common-pitfalls)).
- **Circular imports.** If `a.js` imports `b.js` and `b.js` imports `a.js`, one of them sees
  uninitialised bindings. Our layering (`data` → `domain` → `store` → `ui`) prevents cycles by design.
- **Opening `index.html` by double-click.** Browsers block module scripts from `file://` URLs.
  Always use a web server such as `npm run dev`.
- **Assuming imports are copies.** They are live, read-only views on the exporting module.
