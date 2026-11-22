# Step 01 – Manual setup and primitives

> Branch: `step-01-manual-setup-and-primitives`

## Goal

By the end of this step you will have:

- a project folder that you built **file by file**, without any generator,
- a reproducible development environment (Dev Container) or a local Node setup,
- a hand-written `package.json` and `vite.config.js` that you can explain line by line,
- the BiteTrack menu as a frozen, documented data structure in `src/data/menu.js`,
- proof that the same ES modules run in **Node** (terminal) and in the **browser** (console).

There is no user interface yet. That is deliberate: first data, then logic (Step 02), then the DOM (Step 03).

## Prerequisites

- Git 2.30 or newer.
- **Either** Docker (or a Docker-compatible engine) for the Dev Container route,
  **or** Node.js 22.12+ (we use Node 26 LTS) installed locally.
- An editor. Microsoft VS Code, VSCodium and Code - OSS all work. See
  [Dev containers and editor setup](../concepts/dev-containers-and-editor-setup.md) for the differences.
- Basic terminal skills: `cd`, `mkdir`, running a command.

---

## Step 1: Create an empty folder and a Git repository

```bash
mkdir bitetrack
cd bitetrack
git init -b main
git commit --allow-empty -m "Initial commit"
git switch -c step-01-manual-setup-and-primitives
```

- `git init -b main` creates the hidden `.git/` folder and names the first branch `main`.
- The empty commit gives `main` a starting point. Every step of this tutorial lives on its own
  branch that starts from the previous one, and `main` will hold the finished project.
- `git switch -c …` creates the branch for this step and switches to it.

## Step 2: Editor rules – `.editorconfig`

Create `.editorconfig` in the project root:

```ini
# EditorConfig: one small file that every major editor understands.
# It makes sure everybody on the project saves files the same way.
# https://editorconfig.org

# Stop searching for further .editorconfig files in parent folders.
root = true

# Rules for every file in the repository.
[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

# In Markdown, two trailing spaces mean "line break", so keep them.
[*.md]
trim_trailing_whitespace = false
```

| Line | Meaning |
|---|---|
| `root = true` | This is the top-level config. Editors stop looking in parent folders. |
| `[*]` | The rules below apply to every file. |
| `charset = utf-8` | Save files as UTF-8, so `€` and `ü` survive on every machine. |
| `end_of_line = lf` | Unix line endings. Prevents "every line changed" diffs between Windows and macOS/Linux. |
| `indent_style` / `indent_size` | Two spaces, the most common style in JavaScript projects. |
| `insert_final_newline` | Many Unix tools expect a newline at the end of a file. |
| `trim_trailing_whitespace` | Removes invisible spaces at line ends … |
| `[*.md]` section | … except in Markdown, where two trailing spaces are a line break. |

Most editors need the **EditorConfig** extension to read this file (Step 4 recommends it).

## Step 3: What Git should ignore – `.gitignore`

```gitignore
# Dependencies downloaded by npm. Recreate them with `npm install` or `npm ci`.
node_modules/

# Production build output. Recreate it with `npm run build`.
dist/

# Log files written by npm when something goes wrong.
*.log

# Operating system clutter.
.DS_Store
Thumbs.db
```

- `node_modules/` holds downloaded packages. It is large and can always be recreated from
  `package.json` + `package-lock.json`, so it never belongs in Git.
- `dist/` is build output. It is recreated by `npm run build`.

## Step 4: The development environment

You have two options. Pick one.

### Option A: Dev Container (recommended)

A Dev Container is a Docker container described by one JSON file. Everybody who opens the
project gets the same Node version and the same editor extensions.
Create `.devcontainer/devcontainer.json`:

```json
{
  "name": "BiteTrack",
  "image": "mcr.microsoft.com/devcontainers/javascript-node:5-26-trixie",
  "remoteUser": "node",
  "mounts": [
    "source=bitetrack-${devcontainerId}-node_modules,target=${containerWorkspaceFolder}/node_modules,type=volume"
  ],
  "forwardPorts": [5173, 4173],
  "portsAttributes": {
    "5173": { "label": "Vite dev server", "onAutoForward": "notify" },
    "4173": { "label": "Vite preview", "onAutoForward": "notify" }
  },
  "postCreateCommand": "sudo chown node:node node_modules && if [ -f package-lock.json ]; then npm ci; fi",
  "customizations": {
    "vscode": {
      "extensions": [
        "EditorConfig.EditorConfig",
        "usernamehw.errorlens",
        "DavidAnson.vscode-markdownlint",
        "streetsidesoftware.code-spell-checker",
        "bierner.markdown-mermaid"
      ]
    }
  }
}
```

| Key | Meaning |
|---|---|
| `name` | Label shown by the editor. |
| `image` | The container image. `5` = image major version (gets security updates, no breaking changes), `26` = Node.js 26 LTS, `trixie` = Debian 13. Git and npm are included. |
| `remoteUser` | Work as the unprivileged user `node`, not as `root`, so files you create are not owned by root. |
| `mounts` | Puts `node_modules/` on a separate Docker **volume** instead of your project folder. Vite 8 ships native binaries (Rolldown, Lightning CSS) that differ between Linux and macOS/Windows. Without this line, installing inside the container would overwrite the host's `node_modules/` with Linux binaries and break `npm run build` on the host – we hit exactly that while writing this tutorial. `${devcontainerId}` makes the volume name unique per project. |
| `forwardPorts` | The editor makes these container ports reachable on your machine: 5173 for `npm run dev`, 4173 for `npm run preview`. |
| `portsAttributes` | Human-friendly labels for those ports. |
| `postCreateCommand` | Runs once after the container is created. A fresh volume belongs to `root`, so `sudo chown node:node node_modules` hands it to our user first. Then `npm ci` installs exactly what `package-lock.json` lists – but **only if the lock file exists**. Right now it does not, so nothing happens and you will run `npm install` yourself in Step 6. |
| `customizations.vscode.extensions` | Extensions installed inside the container. |

To open it in **Microsoft VS Code**: install the *Dev Containers* extension
(`ms-vscode-remote.remote-containers`), then run *Dev Containers: Reopen in Container* from the
command palette.

> **Important:** the *Dev Containers* extension is proprietary and only works in Microsoft's
> VS Code. VSCodium and Code - OSS cannot use it. The alternatives are described in
> [Dev containers and editor setup](../concepts/dev-containers-and-editor-setup.md#vscodium-and-code---oss-on-linux).

### Option B: Local Node.js

Install Node.js 26 (for example with your system package manager, `fnm`, or `nvm`) and check:

```bash
node --version
npm --version
```

### Extension recommendations for both options

Create `.vscode/extensions.json`, so editors suggest the same extensions even without a container:

```json
{
  "recommendations": [
    "EditorConfig.EditorConfig",
    "usernamehw.errorlens",
    "DavidAnson.vscode-markdownlint",
    "streetsidesoftware.code-spell-checker",
    "bierner.markdown-mermaid"
  ]
}
```

All five are available on the Microsoft Marketplace **and** on Open VSX (the marketplace used by
VSCodium and Code - OSS).

## Step 5: Write `package.json` by hand

`package.json` describes the project to npm and to Node. Create it in the project root:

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
    "inspect:menu": "node scripts/inspect-menu.js"
  },
  "devDependencies": {
    "vite": "^8.3.8"
  }
}
```

| Field | Meaning |
|---|---|
| `name` | Package name: lowercase, no spaces. |
| `version` | [SemVer](https://semver.org) `MAJOR.MINOR.PATCH`. `0.x` signals "still in development". |
| `description` | One sentence for humans. |
| `private: true` | `npm publish` refuses to publish this package. BiteTrack is an app, not a library. |
| `type: "module"` | Node treats every `.js` file in this project as an **ES module**: `import`/`export` work, strict mode is on. Read [What does `type: module` do?](../concepts/package-json-and-type-module.md). |
| `license` | Tells others what they may do with the code. |
| `engines.node` | Documents the minimum Node version (Vite 8 needs 20.19+ or 22.12+). npm warns, it does not block. |
| `scripts` | Named commands for `npm run <name>`. npm adds `node_modules/.bin` to the `PATH`, so `vite` is found without a path. |
| `devDependencies` | Packages needed only while developing and building. `^8.3.8` means "8.3.8 or any later 8.x". |

There are no `dependencies`: the code that reaches the customer's browser is 100 % ours.
JSON allows no comments, which is why the explanations live in this table.

## Step 6: Install Vite

```bash
npm install
```

What happens:

1. npm reads `devDependencies` and finds `vite`.
2. It resolves `^8.3.8` to the newest matching version and downloads Vite **and Vite's own
   dependencies** into `node_modules/`.
3. It writes `package-lock.json`: the exact version and checksum of every installed package.
   Commit this file. It makes the next `npm ci` install bit-for-bit the same tree.
4. It links executables into `node_modules/.bin/` (for example `node_modules/.bin/vite`).

Check it:

```bash
npx vite --version
```

> **On macOS you may see** `npm warn install-scripts … fsevents@2.3.3`. Since npm 11, packages may
> not run install scripts until you allow them. `fsevents` is an optional macOS file watcher;
> Vite works fine without its script, so you can ignore the warning. Not running unknown install
> scripts is a sensible security default – do not approve scripts you have not looked at.

## Step 7: Write `vite.config.js`

```js
import { defineConfig } from 'vite';

/**
 * Vite configuration for BiteTrack.
 *
 * Vite works without this file. We still write it by hand so that every
 * setting we rely on is visible instead of hidden in a default.
 * `defineConfig` does nothing at runtime: it returns the object unchanged
 * and only exists so the editor can autocomplete and check our options.
 */
export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: true,
  },
});
```

- `import { defineConfig } from 'vite'` – the config file is itself an ES module. This works
  because of `"type": "module"`.
- `export default` – Vite looks for the default export of this file.
- `server.port` / `preview.port` – the ports from the Dev Container's `forwardPorts`.
- `strictPort: true` – if the port is taken, Vite **fails** instead of silently picking the next
  free port. You always know where your app runs, and the forwarded port always matches.
- `build.outDir: 'dist'` – where `npm run build` writes the result.
- `build.target: 'es2022'` – the oldest JavaScript version the build output may rely on.
- `build.sourcemap: true` – the browser's developer tools show your original source files when you
  debug the production build.

More background: [What Vite does under the hood](../concepts/what-vite-does-under-the-hood.md).

## Step 8: Type checking without TypeScript – `jsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "checkJs": true,
    "strict": true
  },
  "include": ["src", "scripts", "vite.config.js"]
}
```

| Option | Meaning |
|---|---|
| `target` / `lib` | Which JavaScript and browser APIs the editor should know about. `DOM` adds `document`, `window` and friends. |
| `module` / `moduleResolution` | How `import` paths are resolved. `Bundler` matches what Vite does. |
| `checkJs: true` | The editor reads our JSDoc comments as types and **underlines mistakes**. |
| `strict: true` | The strictest checks, for example "this value might be `undefined`". |
| `include` | Which folders the editor checks. |

Nothing is compiled. This file only affects the editor. Read
[JSDoc as type documentation](../concepts/jsdoc-as-type-documentation.md).

## Step 9: The menu data – `src/data/menu.js`

Create the folders `src/data/` and `src/domain/`, then `src/data/menu.js`:

```js
/**
 * BiteTrack menu data.
 *
 * This module contains data, the JSDoc types that describe it and one tiny
 * helper that freezes each item. It has no dependencies, so it runs unchanged
 * in Node (scripts/inspect-menu.js) and in the browser (src/main.js).
 *
 * All prices are GROSS prices (VAT included) in integer euro cents.
 * Example: 990 means 9,90 €.
 */

/**
 * VAT rates used in a German food truck.
 * Takeaway food is taxed at the reduced rate, beverages at the standard rate.
 *
 * @readonly
 * @enum {number}
 */
export const TAX_RATES = Object.freeze({
  REDUCED: 0.07,
  STANDARD: 0.19,
});

/**
 * @typedef {'burgers' | 'sides' | 'drinks' | 'desserts'} MenuCategory
 */

/**
 * All menu categories in the order they are shown to the customer.
 *
 * @type {ReadonlyArray<MenuCategory>}
 */
export const CATEGORIES = Object.freeze(['burgers', 'sides', 'drinks', 'desserts']);

/**
 * @typedef {'vegan' | 'vegetarian' | 'spicy' | 'contains-nuts'} DietaryTag
 */

/**
 * A single dish or drink on the menu.
 *
 * @typedef {object} MenuItem
 * @property {string} id               Stable, unique identifier (never shown to customers).
 * @property {string} name             Display name.
 * @property {string} description      Short description for the menu card.
 * @property {MenuCategory} category   Category the item belongs to.
 * @property {number} priceCents       Gross price in integer euro cents.
 * @property {number} taxRate          VAT rate contained in the gross price (see TAX_RATES).
 * @property {number} stock            Units currently in the truck (inventory).
 * @property {ReadonlyArray<DietaryTag>} tags  Dietary information.
 */

/**
 * Freezes one menu item and its tags array, then returns it.
 *
 * Object.freeze is shallow: freezing the item does not freeze the tags
 * array inside it. This helper freezes both, so we cannot forget it.
 * The JSDoc @param type also lets the editor check every item literal:
 * a typo such as category: 'burger' or tags: ['vegtarian'] is underlined.
 *
 * @param {MenuItem} item  A freshly written item literal.
 * @returns {Readonly<MenuItem>} The same object, now frozen.
 */
function defineItem(item) {
  Object.freeze(item.tags);
  return Object.freeze(item);
}

/**
 * The complete menu.
 *
 * The array and every item in it are frozen. Because ES modules always run
 * in strict mode, an accidental assignment like `MENU[0].priceCents = 0`
 * throws a TypeError instead of silently changing our prices.
 *
 * @type {ReadonlyArray<Readonly<MenuItem>>}
 */
export const MENU = Object.freeze([
  defineItem({
    id: 'burger-classic',
    name: 'Classic Smash Burger',
    description: 'Two smashed beef patties, cheddar, pickles, house sauce.',
    category: 'burgers',
    priceCents: 990,
    taxRate: TAX_RATES.REDUCED,
    stock: 40,
    tags: [],
  }),
  defineItem({
    id: 'burger-halloumi',
    name: 'Grilled Halloumi Burger',
    description: 'Grilled halloumi, roasted peppers, rocket, honey-mustard.',
    category: 'burgers',
    priceCents: 1050,
    taxRate: TAX_RATES.REDUCED,
    stock: 25,
    tags: ['vegetarian'],
  }),
  defineItem({
    id: 'burger-black-bean',
    name: 'Black Bean Chipotle Burger',
    description: 'Black bean patty, chipotle mayo, pickled onions, lettuce.',
    category: 'burgers',
    priceCents: 1090,
    taxRate: TAX_RATES.REDUCED,
    stock: 20,
    tags: ['vegan', 'spicy'],
  }),
  defineItem({
    id: 'side-fries',
    name: 'Hand-Cut Fries',
    description: 'Skin-on potatoes, sea salt, served with ketchup.',
    category: 'sides',
    priceCents: 390,
    taxRate: TAX_RATES.REDUCED,
    stock: 60,
    tags: ['vegan'],
  }),
  defineItem({
    id: 'side-sweet-potato',
    name: 'Sweet Potato Fries',
    description: 'Crispy sweet potato fries with smoked paprika dip.',
    category: 'sides',
    priceCents: 450,
    taxRate: TAX_RATES.REDUCED,
    stock: 0,
    tags: ['vegetarian'],
  }),
  defineItem({
    id: 'side-slaw',
    name: 'Lime Coleslaw',
    description: 'Crunchy cabbage and carrot slaw with lime and peanuts.',
    category: 'sides',
    priceCents: 350,
    taxRate: TAX_RATES.REDUCED,
    stock: 15,
    tags: ['vegan', 'contains-nuts'],
  }),
  defineItem({
    id: 'drink-lemonade',
    name: 'House Lemonade 0.4 l',
    description: 'Freshly squeezed lemons, mint, a touch of cane sugar.',
    category: 'drinks',
    priceCents: 350,
    taxRate: TAX_RATES.STANDARD,
    stock: 30,
    tags: ['vegan'],
  }),
  defineItem({
    id: 'drink-cola',
    name: 'Cola 0.33 l',
    description: 'Ice-cold glass bottle.',
    category: 'drinks',
    priceCents: 290,
    taxRate: TAX_RATES.STANDARD,
    stock: 48,
    tags: ['vegan'],
  }),
  defineItem({
    id: 'drink-water',
    name: 'Sparkling Water 0.5 l',
    description: 'Regional mineral water.',
    category: 'drinks',
    priceCents: 250,
    taxRate: TAX_RATES.STANDARD,
    stock: 48,
    tags: ['vegan'],
  }),
  defineItem({
    id: 'dessert-brownie',
    name: 'Salted Caramel Brownie',
    description: 'Fudgy chocolate brownie with a salted caramel swirl.',
    category: 'desserts',
    priceCents: 380,
    taxRate: TAX_RATES.REDUCED,
    stock: 12,
    tags: ['vegetarian'],
  }),
]);
```

Walk through it from top to bottom:

1. **`TAX_RATES`** – a frozen object with the two German VAT rates. Using a named constant instead
   of writing `0.07` twenty times means a rate change is a one-line edit.
2. **`@typedef MenuCategory`** – a union of four string literals. The editor now rejects
   `category: 'burger'` (missing "s").
3. **`CATEGORIES`** – the display order. Objects do not guarantee a meaningful order for humans; an
   array does.
4. **`@typedef MenuItem`** – the shape of one item. Note the field names: `priceCents` says *what*
   and *in which unit*. See [Money as integer cents](../concepts/money-as-integer-cents.md).
5. **`defineItem`** – freezes an item **and** its `tags` array (freezing is shallow!). Its
   `@param {MenuItem}` type makes the editor check every item literal you pass in.
6. **`MENU`** – a frozen array of frozen items. One item, *Sweet Potato Fries*, has `stock: 0`; we
   will use it for the "sold out" case later.

Only `TAX_RATES`, `CATEGORIES` and `MENU` are exported. `defineItem` stays private to the module.

## Step 10: Formatting money – `src/domain/money.js`

```js
/**
 * Money helpers.
 *
 * BiteTrack stores every amount as an integer number of euro cents.
 * Integers are exact in JavaScript; decimal fractions like 0.1 are not.
 * We only turn cents into a "9,90 €" string at the very last moment,
 * when we show the amount to a human.
 */

/**
 * The truck sells in Germany, so amounts are formatted the German way
 * ("9,90 €"), even though the code and the tutorial are written in English.
 */
const LOCALE = 'de-DE';

/**
 * Creating an Intl.NumberFormat is comparatively expensive,
 * so we create it once when the module is first imported and reuse it.
 */
const euroFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
});

/**
 * Formats an integer amount of euro cents for display.
 *
 * Note: the result contains a non-breaking space (U+00A0) between
 * the number and the euro sign, not a normal space.
 *
 * @example
 * formatCents(990); // "9,90 €"
 *
 * @param {number} cents  Amount in integer euro cents.
 * @returns {string}      The formatted amount, e.g. "9,90 €".
 * @throws {TypeError}    If `cents` is not an integer.
 */
export function formatCents(cents) {
  if (!Number.isInteger(cents)) {
    throw new TypeError(`formatCents expects an integer number of cents, received: ${cents}`);
  }
  return euroFormatter.format(cents / 100);
}
```

- `LOCALE` and `euroFormatter` are **module-level constants**. A module is evaluated only once, no
  matter how many files import it, so the formatter is created once and shared.
- `Number.isInteger(cents)` is a guard. If somebody passes `9.9` instead of `990`, we fail loudly
  instead of printing a wrong price.
- `cents / 100` is the only place where we leave the safe world of integers, and only for display.

## Step 11: The browser entry point – `index.html` and `src/main.js`

`index.html` in the project **root** (not in `src/`): Vite uses it as the entry point of the app.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>BiteTrack</title>
  </head>
  <body>
    <main>
      <h1>BiteTrack</h1>
      <p>Open the developer tools console (F12) to inspect the menu data.</p>
    </main>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

- `<!doctype html>` switches the browser into standards mode.
- `lang="en"` helps screen readers and translation tools.
- `<meta name="viewport" …>` makes the page render correctly on phones.
- `<script type="module" src="/src/main.js">` loads our code as an **ES module**. In the browser
  this attribute, not `package.json`, enables `import`/`export`. Module scripts are deferred
  automatically: they run after the HTML has been parsed.

Now `src/main.js`:

```js
/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * In Step 01 there is no user interface yet: we only prove that the same
 * modules we run in Node also run in the browser.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { formatCents } from './domain/money.js';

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
  bitetrack: Object.freeze({ MENU, CATEGORIES, TAX_RATES, formatCents }),
});

console.info('Try it: bitetrack.formatCents(bitetrack.MENU[0].priceCents)');
```

Start the dev server:

```bash
npm run dev
```

Open <http://localhost:5173>, then the developer tools (F12) → *Console*. You should see:

```text
[vite] connecting...
BiteTrack: 10 menu items in 4 categories loaded.
(a table with 10 rows)
Try it: bitetrack.formatCents(bitetrack.MENU[0].priceCents)
[vite] connected.
```

Experiment in the console:

```js
MENU;                                  // ReferenceError: module variables are not global
bitetrack.MENU[0].name;                // "Classic Smash Burger"
bitetrack.formatCents(1050);           // "10,50 €"
bitetrack.MENU[0].priceCents = 0;      // no error in the console (sloppy mode!) …
bitetrack.MENU[0].priceCents;          // … but still 990, because the object is frozen
```

The last two lines are a great lesson: the browser console runs in **sloppy mode**, so writing to a
frozen property fails *silently*. Inside our modules (strict mode) the same line throws a
`TypeError`. You will see that in the next step.

Stop the server with `Ctrl` + `C`.

> If you see `Error: Port 5173 is already in use`, another program uses the port. That is
> `strictPort` doing its job. Stop the other program or run `npm run dev -- --port 5174`.

## Step 12: The same modules in Node – `scripts/inspect-menu.js`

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
import { formatCents } from '../src/domain/money.js';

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

let soldOut = 0;
let unitsInTruck = 0;
for (const item of MENU) {
  unitsInTruck = unitsInTruck + item.stock;
  if (item.stock === 0) {
    soldOut = soldOut + 1;
    console.log(`sold out: ${item.name}`);
  }
}
console.log(`${MENU.length} items in ${CATEGORIES.length} categories, ${soldOut} sold out, ${unitsInTruck} units in the truck.`);
```

Run it:

```bash
npm run inspect:menu
```

The output has five sections. Read each one and connect it to
[Primitives vs. references](../concepts/primitives-vs-references.md):

1. **Table** – `console.table` works in Node, too. Note the `Math.round`: `0.07 * 100` is
   `7.000000000000001` in JavaScript.
2. **Primitives are copied** – changing `price` does not change `burger.priceCents`.
3. **Objects are shared by reference** – `sameBurger` *is* `MENU[0]`. The spread copy is a new
   object, but its `tags` property still points at the **same** array: a shallow copy.
4. **The menu is frozen** – this file is an ES module, so it runs in strict mode and the assignment
   throws `TypeError: Cannot assign to read only property 'priceCents'`. The
   `// @ts-expect-error` comment tells the editor that this error is intentional.
5. **Inventory** – a classic `for…of` loop with counters. In Step 02 you will replace loops like
   this with `filter` and `reduce`.

Try one more experiment to see the difference between module and sloppy code:

```bash
node -e "import('./src/data/menu.js').then(m => { m.MENU[0].priceCents = 0; console.log(m.MENU[0].priceCents) })"
node --input-type=module -e "import { MENU } from './src/data/menu.js'; MENU[0].priceCents = 0"
```

The first command prints `990` without any error: `node -e` runs CommonJS (sloppy mode), so the
write is ignored silently. The second one runs as a module and throws a `TypeError`.
**Strict mode belongs to the code that does the assignment**, not to the module that owns the object.

## Step 13: Build for production

```bash
npm run build
npm run preview
```

`npm run build` writes `dist/index.html` and `dist/assets/index-<hash>.js`. The hash changes
whenever the content changes, so browsers can cache the file forever without ever showing stale code.
`npm run preview` serves `dist/` on <http://localhost:4173>. Open the console: same output, but now
from the bundled, minified file.

## Checkpoint

Your project should now look like this (plus `node_modules/` and, after a build, `dist/`;
the reference branch additionally contains `README.md` and this `tutorial/` folder):

```text
bitetrack/
├── .devcontainer/
│   └── devcontainer.json
├── .vscode/
│   └── extensions.json
├── .editorconfig
├── .gitignore
├── index.html
├── jsconfig.json
├── package-lock.json
├── package.json
├── scripts/
│   └── inspect-menu.js
├── src/
│   ├── data/
│   │   └── menu.js
│   ├── domain/
│   │   └── money.js
│   └── main.js
└── vite.config.js
```

Check yourself:

- [ ] `npm run inspect:menu` prints the table and the `TypeError` in section 4.
- [ ] `npm run dev` shows the menu in the browser console.
- [ ] Typing `tags: ['vegtarian']` in `menu.js` gets underlined in your editor.
- [ ] `npm run build` creates `dist/` without errors.

Commit your work:

```bash
git add .
git commit -m "Step 01: manual setup, menu data and money formatting"
```

## Further reading

- [Dev containers and editor setup](../concepts/dev-containers-and-editor-setup.md)
- [What does `type: module` do in package.json?](../concepts/package-json-and-type-module.md)
- [ES modules: import and export](../concepts/es-modules-import-export.md)
- [What Vite does under the hood](../concepts/what-vite-does-under-the-hood.md)
- [Primitives vs. references](../concepts/primitives-vs-references.md)
- [Money as integer cents](../concepts/money-as-integer-cents.md)
- [JSDoc as type documentation](../concepts/jsdoc-as-type-documentation.md)

Next: [Step 02 – the functional cart engine](02-functional-cart-engine.md).
