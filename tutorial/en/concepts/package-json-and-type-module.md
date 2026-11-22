# What does `type: module` do in package.json?

> Used in: [Step 01](../build/01-manual-setup-and-primitives.md)

## The question

We write `"type": "module"` in `package.json`, and Node runs our `import` statements without
complaint. Remove it, and `npm run inspect:menu` still works – but prints a warning about
"reparsing as ES module". Older Node versions crashed instead. The browser does not care at all.
What exactly does this one line switch, and for whom?

## Mental model

JavaScript has **two module systems**:

| | CommonJS (CJS) | ECMAScript Modules (ESM) |
|---|---|---|
| Origin | Node.js, 2009 | The JavaScript standard (ES2015) |
| Syntax | `const x = require('./x')`, `module.exports = …` | `import { x } from './x.js'`, `export const …` |
| Loading | synchronous, at runtime | static: imports are known before the code runs |
| Strict mode | only with `'use strict'` | **always** |
| Browser support | none | native (`<script type="module">`) |

Node supports both. For every file it has to decide: *is this CommonJS or ESM?*
It decides by file extension first, and by the nearest `package.json` second:

| File | No `type` field (or `"commonjs"`) | `"type": "module"` |
|---|---|---|
| `.js` | CommonJS | **ESM** |
| `.mjs` | ESM | ESM |
| `.cjs` | CommonJS | CommonJS |

So `"type": "module"` means: **"in this package, `.js` files are ES modules."**

The browser never reads `package.json`. For the browser, the only switch is the `type` attribute
of the script tag:

```html
<script type="module" src="/src/main.js"></script>
```

That is the double role: `package.json` configures **Node**, the script tag configures the
**browser**. BiteTrack sets both, so the same file runs in both places.

## Minimal example

```js
// greet.js
export function greet(name) {
  return `Hello, ${name}!`;
}
```

```js
// run.js
import { greet } from './greet.js';
console.log(greet('food truck'));
```

Without `"type": "module"`, Node 22.12+ first tries to parse `run.js` as CommonJS, fails, notices
the `import` syntax, re-parses the file as a module and warns:

```text
[MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///…/run.js is not specified
and it doesn't parse as CommonJS. Reparsing as ES module because module syntax was detected.
This incurs a performance overhead.
```

Node versions before 22 failed outright with
`SyntaxError: Cannot use import statement outside a module`. With the field, Node knows the answer
up front – no guessing, no double parsing.

The guessing has a nasty side effect: a file **without** any `import`/`export` parses fine as
CommonJS, so it is treated as CommonJS – and runs in sloppy mode. Whether a file is strict would
then depend on whether it happens to import something. `"type": "module"` makes the rule simple:
every `.js` file in BiteTrack is a module.

## How BiteTrack uses it

- `scripts/inspect-menu.js` imports `../src/data/menu.js` – plain `.js` files, read as ESM.
- `vite.config.js` uses `import { defineConfig } from 'vite'` and `export default`.
- Because ESM is always strict, assigning to a frozen menu item throws a `TypeError`
  (Step 01, section 4 of the inspect script).

Things that change with ESM in Node:

| CommonJS | ESM replacement |
|---|---|
| `require('./x')` | `import … from './x.js'` (file extension required) |
| `module.exports = …` | `export` / `export default` |
| `__dirname`, `__filename` | `import.meta.dirname`, `import.meta.filename` |
| `require()` inside an `if` | `await import('./x.js')` (dynamic import) |

## Common pitfalls

- **Missing file extension.** `import { MENU } from './data/menu'` fails in the browser and in
  Node. Write `./data/menu.js`. (Vite would resolve it during development, which hides the mistake
  until you run the file in Node.)
- **`node -e` is still CommonJS.** Code passed with `-e` is not part of a file, so `type` does not
  apply. Use `node --input-type=module -e "…"`.
- **Mixing systems.** `require` is not defined in an ES module. If a tool needs a CommonJS
  config file, name it `.cjs`.
- **Expecting the browser to read `type`.** Forget `type="module"` on the script tag and the
  browser reports `Cannot use import statement outside a module`.
