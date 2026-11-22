# Step 03 – DOM manipulation and rendering

> Branch: `step-03-dom-manipulation-and-rendering` (starts from `step-02-functional-cart-engine`)

## Goal

BiteTrack gets a face. By the end of this step the browser shows:

- a header with the logo and an item counter,
- the menu, grouped by category, as a responsive grid of cards (sold-out items greyed out),
- the cart as a receipt with discounts and the VAT summary,
- a light and a dark theme, switched automatically by the operating system.

You will learn **three ways to put content into the DOM** and when to use which:

| Tool | Used for | Safe with untrusted text? |
|---|---|---|
| `element.textContent = …` | the item counter in the header | yes – never interprets HTML |
| `document.createElement` (via a small `el()` helper) | the menu cards | yes – strings become text nodes |
| template literal + `innerHTML` | the receipt | **only** if every value is escaped |

There is still no interaction – the buttons do nothing until Step 04. The cart shows a fixed demo
order, built in `main.js` with the Step 02 engine.

## Prerequisites

- Step 02 finished (or `git switch step-02-functional-cart-engine && npm ci`).
- Basic HTML and CSS: elements, attributes, classes, selectors.

## Step 1: Create the branch

```bash
git switch -c step-03-dom-manipulation-and-rendering
mkdir -p public src/ui src/styles
```

## Step 2: Semantic HTML – `index.html`

Replace `index.html` completely:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="BiteTrack – point of sale and inventory for a food truck." />
    <meta name="color-scheme" content="light dark" />
    <title>BiteTrack</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="/src/styles/main.css" />
  </head>
  <body>
    <header class="site-header">
      <div class="site-header__brand">
        <img class="site-header__logo" src="/favicon.svg" alt="" width="40" height="40" />
        <div>
          <h1 class="site-header__title">BiteTrack</h1>
          <p class="site-header__tagline">Food truck point of sale</p>
        </div>
      </div>
      <p class="cart-count" id="cart-count">0 items</p>
    </header>

    <main class="layout">
      <section class="menu" aria-labelledby="menu-heading">
        <h2 id="menu-heading">Menu</h2>
        <div id="menu"></div>
      </section>

      <aside class="cart" aria-labelledby="cart-heading">
        <h2 id="cart-heading">Your order</h2>
        <div id="cart" aria-live="polite"></div>
      </aside>
    </main>

    <footer class="site-footer">
      <p>All prices include VAT. Food is taxed at 7 %, drinks at 19 %.</p>
    </footer>

    <noscript>
      <p class="noscript">BiteTrack needs JavaScript to show the menu.</p>
    </noscript>

    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

The page skeleton is written in HTML. JavaScript only **fills** the three empty containers
`#menu`, `#cart` and `#cart-count`. Content that never changes – headings, footer – stays in HTML,
where it is visible even before JavaScript runs.

| Element | Why this one |
|---|---|
| `<header>`, `<main>`, `<footer>` | Landmarks. Screen-reader users can jump between them. |
| `<section aria-labelledby="menu-heading">` | A section is named by its heading. Without a name it is not a landmark. |
| `<aside>` | Content related to the main content: the order next to the menu. |
| `aria-live="polite"` on `#cart` | When the cart changes (from Step 04 on), screen readers announce the new content. |
| `<meta name="color-scheme" content="light dark">` | Tells the browser that we support both themes, so form controls and scrollbars match. |
| `<link rel="stylesheet" href="/src/styles/main.css">` | We link the CSS in HTML instead of `import`ing it in JavaScript: plain HTML, no Vite-specific feature. Vite still processes and bundles it. |
| `<img … alt="">` | The logo is decorative – the heading next to it already says "BiteTrack". An empty `alt` tells screen readers to skip it. |
| `<noscript>` | Shown only when JavaScript is disabled. |

Heading levels form an outline: `h1` BiteTrack → `h2` Menu → `h3` Burgers → `h4` item names,
and `h2` Your order.

## Step 3: The logo – `public/favicon.svg`

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#c2410c"/>
  <path d="M12 30c0-10 9-17 20-17s20 7 20 17z" fill="#f2b705"/>
  <rect x="10" y="33" width="44" height="7" rx="3.5" fill="#5c3317"/>
  <path d="M12 43h40v3a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z" fill="#f2b705"/>
</svg>
```

Files in `public/` are served **as they are** at the root URL: `public/favicon.svg` becomes
`/favicon.svg`, and `npm run build` copies it to `dist/favicon.svg` without renaming it. Use
`public/` for files that must keep their name (favicons, `robots.txt`). The SVG itself is four shapes:
a rounded square, the top bun (a path with a curve), the patty and the bottom bun.

## Step 4: DOM helpers – `src/ui/dom.js`

```js
/**
 * Tiny DOM helpers.
 *
 * Two ways to build HTML live side by side in BiteTrack:
 * - `el()` creates real DOM nodes with document.createElement (used by the menu),
 * - `escapeHtml()` makes text safe for HTML strings in template literals (used by the cart).
 *
 * `escapeHtml` does not touch the DOM, so it also runs (and is tested) in Node.
 */

/**
 * Creates an element, sets its attributes and appends its children.
 *
 * Attribute values:
 * - `true`  → the attribute is present without a value (e.g. `disabled`),
 * - `false` → the attribute is left out,
 * - strings and numbers are set as text.
 *
 * Children can be nodes or strings. Strings become TEXT nodes, never HTML,
 * so `el('p', {}, ['<b>hi</b>'])` shows the angle brackets literally.
 *
 * @example
 * el('button', { type: 'button', class: 'button', disabled: true }, ['Sold out']);
 *
 * @template {keyof HTMLElementTagNameMap} TagName
 * @param {TagName} tagName
 * @param {Record<string, string | number | boolean>} [attributes={}]
 * @param {Array<Node | string>} [children=[]]
 * @returns {HTMLElementTagNameMap[TagName]}
 */
export function el(tagName, attributes = {}, children = []) {
  const element = document.createElement(tagName);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === true) {
      element.setAttribute(name, '');
    } else if (value !== false) {
      element.setAttribute(name, String(value));
    }
  }
  element.append(...children);
  return element;
}

/**
 * The five characters that have a special meaning in HTML.
 *
 * @type {Readonly<Record<string, string>>}
 */
const HTML_ESCAPES = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

/**
 * Replaces HTML special characters with entities, so the value is shown
 * as text instead of being interpreted as markup.
 *
 * Use it for EVERY value you put into an HTML string, even if you
 * "know" it is safe: tomorrow it might come from user input.
 *
 * @example
 * escapeHtml('<img src=x onerror=alert(1)>'); // "&lt;img src=x onerror=alert(1)&gt;"
 *
 * @param {string | number} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}
```

### `el(tagName, attributes, children)`

`document.createElement` gives you an empty element. Setting attributes and appending children
one by one quickly becomes long. `el` does all three in one call:

```js
el('button', { type: 'button', class: 'button', disabled: true }, ['Sold out']);
// <button type="button" class="button" disabled="">Sold out</button>
```

- **Boolean attributes** like `disabled` work by presence, not by value: `disabled="false"` still
  disables the button! That is why `el` *omits* the attribute for `false` instead of writing it.
- **`element.append(...children)`** accepts nodes **and strings**. Strings become text nodes, so
  `el('p', {}, ['<b>hi</b>'])` shows the angle brackets. That makes `el` safe by construction.
- The JSDoc `@template` makes the return type precise: `el('button')` is known to be an
  `HTMLButtonElement`, `el('data')` an `HTMLDataElement`.

### `escapeHtml(value)`

Replaces `&`, `<`, `>`, `"` and `'` with HTML entities. `replace` with a global regular expression
and a callback looks at each character of the **original** string exactly once. So the text `&lt;`
becomes `&amp;lt;` and is displayed literally as "&lt;" – it is never turned back into a `<`. The
test `escapes existing entities again instead of leaving them active` documents that.
(A chain of separate `replace` calls would have to handle `&` first; one pass avoids that trap.)

## Step 5: The menu with `createElement` – `src/ui/menuView.js`

```js
/**
 * Menu view: renders the menu with document.createElement (via `el`).
 *
 * Building nodes is more verbose than writing an HTML string, but it is
 * safe by construction: every text ends up in a text node.
 */
import { isInStock } from '../domain/inventory.js';
import { formatCents } from '../domain/money.js';
import { el } from './dom.js';

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('../data/menu.js').MenuCategory} MenuCategory */
/** @typedef {import('../data/menu.js').DietaryTag} DietaryTag */

/** @type {Readonly<Record<MenuCategory, string>>} */
const CATEGORY_TITLES = Object.freeze({
  burgers: 'Burgers',
  sides: 'Sides',
  drinks: 'Drinks',
  desserts: 'Desserts',
});

/** @type {Readonly<Record<DietaryTag, string>>} */
const TAG_LABELS = Object.freeze({
  vegan: 'Vegan',
  vegetarian: 'Vegetarian',
  spicy: 'Spicy',
  'contains-nuts': 'Contains nuts',
});

/**
 * Creates the card for one menu item.
 *
 * The add button carries `data-action` and `data-item-id`. Nothing listens
 * to it yet: Step 04 adds ONE listener on the whole menu (event delegation)
 * that reads these attributes.
 *
 * @param {Readonly<MenuItem>} item
 * @returns {HTMLLIElement}
 */
export function createMenuCard(item) {
  const available = isInStock(item);

  const tags = el(
    'ul',
    { class: 'tag-list', 'aria-label': 'Dietary information' },
    item.tags.map((tag) => el('li', { class: `tag tag--${tag}` }, [TAG_LABELS[tag]])),
  );

  const button = available
    ? el('button', { type: 'button', class: 'button', 'data-action': 'add', 'data-item-id': item.id }, [
        'Add',
        el('span', { class: 'visually-hidden' }, [` ${item.name}`]),
      ])
    : el('button', { type: 'button', class: 'button', disabled: true }, ['Sold out']);

  const card = el('article', { class: available ? 'menu-card' : 'menu-card menu-card--sold-out' }, [
    el('h4', { class: 'menu-card__name' }, [item.name]),
    el('p', { class: 'menu-card__description' }, [item.description]),
    tags,
    el('div', { class: 'menu-card__footer' }, [
      el('data', { class: 'menu-card__price', value: item.priceCents }, [formatCents(item.priceCents)]),
      button,
    ]),
  ]);

  return el('li', {}, [card]);
}

/**
 * Renders all categories with their items into `container`,
 * replacing whatever was there before.
 *
 * @param {HTMLElement} container
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {ReadonlyArray<MenuCategory>} categories  Display order.
 * @returns {void}
 */
export function renderMenu(container, menu, categories) {
  const sections = categories.map((category) => {
    const items = menu.filter((item) => item.category === category);
    const headingId = `category-${category}`;
    return el('section', { class: 'menu-category', 'aria-labelledby': headingId }, [
      el('h3', { class: 'menu-category__title', id: headingId }, [CATEGORY_TITLES[category]]),
      el('ul', { class: 'menu-grid' }, items.map(createMenuCard)),
    ]);
  });

  container.replaceChildren(...sections);
}
```

- **`CATEGORY_TITLES` and `TAG_LABELS`** translate data values (`'contains-nuts'`) into display
  text (`'Contains nuts'`). The type `Record<MenuCategory, string>` makes the editor complain if a
  category is missing.
- **`data-action="add"` and `data-item-id="burger-classic"`** – `data-*` attributes store
  information for JavaScript in the HTML. In Step 04 one click listener on the whole menu reads
  them. Read them in JavaScript with `button.dataset.itemId` (the name is converted to camelCase).
- **The visually hidden item name.** Ten buttons all called "Add" are useless for a screen reader
  user who jumps from button to button. The `<span class="visually-hidden">` makes the accessible
  name "Add Classic Smash Burger", while sighted users still see a short "Add".
- **`<data value="990">9,90 €</data>`** pairs the human-readable price with a machine-readable
  value.
- **`container.replaceChildren(...sections)`** removes all old children and inserts the new ones in
  a single operation. Calling `renderMenu` twice does not duplicate the menu.

## Step 6: The cart with a template literal – `src/ui/cartView.js`

```js
/**
 * Cart view: renders the receipt with a template literal and innerHTML.
 *
 * The HTML is produced by `cartTemplate`, a PURE function that turns the
 * totals into a string. Pure means: no DOM needed, so it runs in Node and
 * is covered by tests/cartView.test.js. Only `renderCart` touches the DOM.
 *
 * Every dynamic value goes through `escapeHtml` or `formatCents` (which
 * only ever returns digits, separators and the euro sign).
 */
import { formatCents } from '../domain/money.js';
import { escapeHtml } from './dom.js';

/** @typedef {import('../domain/pricing.js').Totals} Totals */
/** @typedef {import('../domain/pricing.js').DiscountCodeStatus} DiscountCodeStatus */

/**
 * The message shown below the receipt for a discount code status.
 *
 * @param {DiscountCodeStatus} status
 * @param {string | null} code
 * @returns {string} HTML, or an empty string.
 */
function discountMessageTemplate(status, code) {
  if (status === 'none' || code === null) {
    return '';
  }
  const safeCode = escapeHtml(code);
  if (status === 'applied') {
    return `<p class="cart__message cart__message--success">Code <strong>${safeCode}</strong> applied.</p>`;
  }
  if (status === 'unknown') {
    return `<p class="cart__message cart__message--warning">The code <strong>${safeCode}</strong> is not valid.</p>`;
  }
  return `<p class="cart__message cart__message--warning">The code <strong>${safeCode}</strong> needs a higher order value.</p>`;
}

/**
 * Builds the complete cart HTML.
 *
 * @param {Totals} totals
 * @param {string | null} discountCode  The code stored on the cart.
 * @returns {string}
 */
export function cartTemplate(totals, discountCode) {
  if (totals.lines.length === 0) {
    return '<p class="cart__empty">Your order is empty. Pick something tasty from the menu.</p>';
  }

  const lines = totals.lines
    .map(
      (line) => `
        <li class="cart-line">
          <span class="cart-line__quantity">${line.quantity} ×</span>
          <span class="cart-line__name">${escapeHtml(line.name)}</span>
          <span class="cart-line__price">${formatCents(line.lineTotalCents)}</span>
        </li>`,
    )
    .join('');

  const discounts = totals.discounts
    .map(
      (discount) => `
        <div class="receipt__row receipt__row--discount">
          <dt>${escapeHtml(discount.label)}</dt>
          <dd>${formatCents(-discount.amountCents)}</dd>
        </div>`,
    )
    .join('');

  const vatLines = totals.vat
    .map(
      (vat) => `
        <div class="receipt__row">
          <dt>incl. ${Math.round(vat.rate * 100)} % VAT on ${formatCents(vat.grossCents)}</dt>
          <dd>${formatCents(vat.vatCents)}</dd>
        </div>`,
    )
    .join('');

  return `
    <ul class="cart-lines">${lines}
    </ul>
    <dl class="receipt">
      <div class="receipt__row">
        <dt>Subtotal</dt>
        <dd>${formatCents(totals.subtotalCents)}</dd>
      </div>${discounts}
      <div class="receipt__row receipt__row--total">
        <dt>Total</dt>
        <dd>${formatCents(totals.totalCents)}</dd>
      </div>
    </dl>
    ${discountMessageTemplate(totals.discountCodeStatus, discountCode)}
    <dl class="receipt receipt--vat">${vatLines}
    </dl>`;
}

/**
 * Replaces the content of `container` with the rendered cart.
 *
 * @param {HTMLElement} container
 * @param {Totals} totals
 * @param {string | null} discountCode
 * @returns {void}
 */
export function renderCart(container, totals, discountCode) {
  container.innerHTML = cartTemplate(totals, discountCode);
}

/**
 * Shows the number of items, e.g. "3 items". Plain text, so textContent
 * is the simplest and safest tool: it never interprets HTML.
 *
 * @param {HTMLElement} element
 * @param {number} itemCount
 * @returns {void}
 */
export function renderCartCount(element, itemCount) {
  element.textContent = itemCount === 1 ? '1 item' : `${itemCount} items`;
}
```

- **`cartTemplate` is a pure function**: totals in, HTML string out. It does not touch the DOM, so
  we can test it in Node (Step 9). Only `renderCart` assigns `innerHTML`.
- **`map(…).join('')`** – `map` turns every line into an HTML string, `join('')` glues them
  together without commas. (Interpolating the array directly would insert commas:
  `${['a', 'b']}` is `"a,b"`.)
- **Escaping.** `line.name`, `discount.label` and the discount code go through `escapeHtml`. The
  names come from our own menu, so they are harmless today – but the rule "escape every value in an
  HTML string" is easier to follow than "escape the dangerous ones". The discount code is typed by
  the customer (Step 04): **that** is a real attack vector.
- **`<dl>` with `<div>` rows** – a description list of term (`dt`) / value (`dd`) pairs fits a
  receipt. HTML allows one `div` around each pair, which makes styling the rows easy.
- **`renderCartCount`** uses `textContent`: for plain text, it is the simplest and safest tool.

Why two different techniques for menu and cart? To compare them on real code. The concept page
[The DOM tree and rendering strategies](../concepts/dom-tree-and-rendering-strategies.md) discusses
the trade-offs.

## Step 7: Styles

All styles live in `src/styles/`. Read
[CSS custom properties](../concepts/css-custom-properties.md) alongside this step.

### `src/styles/main.css` – the entry point

```css
/*
 * Entry stylesheet, linked from index.html.
 *
 * The order matters: later files may use the custom properties from
 * tokens.css and override general rules from base.css.
 * During development the browser loads each @import separately;
 * `npm run build` inlines them into one minified file.
 */
@import url('./tokens.css');
@import url('./base.css');
@import url('./layout.css');
@import url('./components.css');
```

### `src/styles/tokens.css` – design tokens

```css
/*
 * Design tokens: every colour, size and distance BiteTrack uses, in one place.
 *
 * Custom properties (--name) are inherited like `color`: defined on :root,
 * they are available to every element. The rest of the CSS only ever
 * reads them with var(--name), so changing a token here restyles the app.
 */
:root {
  /* Colours – light theme */
  --color-bg: #fffaf2;
  --color-surface: #ffffff;
  --color-surface-muted: #fbf1e4;
  --color-text: #2b2118;
  --color-text-muted: #6b5d50;
  --color-border: #ead9c6;
  --color-brand: #c2410c;
  --color-brand-hover: #9a3412;
  --color-on-brand: #ffffff;
  --color-accent: #f2b705;
  --color-success: #237032;
  --color-warning: #a14a00;
  --color-disabled: #8a8178;

  /* Typography */
  --font-family: system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  --font-size-s: 0.875rem;
  --font-size-m: 1rem;
  --font-size-l: 1.25rem;
  --font-size-xl: 1.75rem;
  --line-height: 1.5;

  /* Spacing scale (multiples of 0.25rem = 4px) */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-5: 1.5rem;
  --space-6: 2rem;

  /* Shapes */
  --radius-s: 0.375rem;
  --radius-m: 0.75rem;
  --radius-pill: 999px;
  --shadow-card: 0 1px 2px rgb(43 33 24 / 0.08), 0 4px 12px rgb(43 33 24 / 0.06);

  /* Layout */
  --cart-width: 22rem;
  --card-min-width: 15rem;
}

/*
 * Dark theme: we only redefine the colour tokens.
 * Not a single component rule has to change.
 */
@media (prefers-color-scheme: dark) {
  :root {
    --color-bg: #1c1713;
    --color-surface: #27201a;
    --color-surface-muted: #2f2720;
    --color-text: #f5ede4;
    --color-text-muted: #b8a999;
    --color-border: #3d332a;
    --color-brand: #ff8a50;
    --color-brand-hover: #ffa478;
    --color-on-brand: #1c1713;
    --color-accent: #ffd43b;
    --color-success: #69db7c;
    --color-warning: #ffa94d;
    --color-disabled: #7d7268;
    --shadow-card: 0 1px 2px rgb(0 0 0 / 0.4);
  }
}
```

Every colour, size and distance is a **custom property** on `:root`. The dark theme only
redefines the colour tokens inside `@media (prefers-color-scheme: dark)` – not a single component
rule changes. The colour pairs were chosen for a contrast ratio of at least 4.5 : 1 for normal
text (WCAG AA); for example, white on `--color-brand` (`#c2410c`) reaches about 5.2 : 1.

### `src/styles/base.css` – reset and element defaults

```css
/*
 * Base styles: a small reset and the defaults for plain elements.
 */

/* Width and height include padding and border – much easier to reason about. */
*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-height: 100vh;
  font-family: var(--font-family);
  font-size: var(--font-size-m);
  line-height: var(--line-height);
  color: var(--color-text);
  background-color: var(--color-bg);
}

h1,
h2,
h3,
h4,
p,
ul,
dl,
dd {
  margin: 0;
}

h2 {
  font-size: var(--font-size-xl);
  margin-block-end: var(--space-4);
}

h3 {
  font-size: var(--font-size-l);
}

img {
  display: block;
  max-width: 100%;
}

/* Form controls do not inherit fonts by default. */
button,
input {
  font: inherit;
}

/* A clearly visible focus ring for keyboard users, and only for them. */
:focus-visible {
  outline: 3px solid var(--color-accent);
  outline-offset: 2px;
}

/*
 * Hidden on screen, but read by screen readers.
 * Used for "Add <item name>" on the menu buttons.
 */
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
```

- `box-sizing: border-box` makes `width` include padding and border.
- `:focus-visible` shows the focus ring for keyboard navigation, but not after a mouse click.
- `.visually-hidden` hides content visually but keeps it in the accessibility tree. (`display:
  none` would hide it from screen readers, too.)

### `src/styles/layout.css` – Grid and Flexbox

```css
/*
 * Page layout: header, the two-column main area, footer.
 *
 * Mobile first: the default is one column. From 56rem upwards the cart
 * moves into a fixed-width column on the right.
 */

.site-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-5);
  background-color: var(--color-surface);
  border-block-end: 1px solid var(--color-border);
}

.site-header__brand {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.site-header__title {
  font-size: var(--font-size-l);
  line-height: 1.2;
}

.site-header__tagline {
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

.layout {
  display: grid;
  gap: var(--space-6);
  padding: var(--space-5);
  max-width: 80rem;
  margin-inline: auto;
}

/* Custom properties cannot be used inside a media query condition, so 56rem is written out. */
@media (min-width: 56rem) {
  .layout {
    grid-template-columns: minmax(0, 1fr) var(--cart-width);
    align-items: start;
  }

  .cart {
    position: sticky;
    top: var(--space-5);
  }
}

/* As many cards per row as fit, each at least --card-min-width wide. */
.menu-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--card-min-width), 1fr));
  gap: var(--space-4);
  padding: 0;
  list-style: none;
}

.menu-category + .menu-category {
  margin-block-start: var(--space-6);
}

.menu-category__title {
  margin-block-end: var(--space-3);
}

.site-footer {
  padding: var(--space-5);
  text-align: center;
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}
```

- **Mobile first.** Without a media query, `.layout` is a one-column grid. From `56rem` on, the cart
  gets its own column: `grid-template-columns: minmax(0, 1fr) var(--cart-width)`. The `minmax(0, …)`
  allows the menu column to shrink below its content's natural width, which prevents horizontal
  scrolling.
- **`position: sticky`** keeps the cart visible while you scroll through the menu.
- **`repeat(auto-fill, minmax(var(--card-min-width), 1fr))`** – as many columns as fit, each at least
  15rem wide, sharing the remaining space. A responsive grid without a single media query.
- **Flexbox** is used for one-dimensional alignment (the header row), **Grid** for two-dimensional
  layouts (page, card grid).

### `src/styles/components.css` – the building blocks

```css
/*
 * Components: menu cards, tags, buttons, the cart and the receipt.
 * Class names follow a simple block__element--modifier pattern.
 */

/* ---------- Menu card ---------- */

.menu-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  height: 100%;
  padding: var(--space-4);
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
  box-shadow: var(--shadow-card);
}

.menu-card__name {
  font-size: var(--font-size-m);
}

.menu-card__description {
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

/* margin-top: auto pushes the footer to the bottom of the flex column,
   so prices and buttons line up even when descriptions differ in length. */
.menu-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-start: auto;
  padding-block-start: var(--space-2);
}

.menu-card__price {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.menu-card--sold-out {
  opacity: 0.65;
}

/* ---------- Tags ---------- */

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  padding: 0;
  list-style: none;
}

.tag {
  padding: 0 var(--space-2);
  font-size: 0.75rem;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-muted);
  color: var(--color-text-muted);
}

.tag--vegan,
.tag--vegetarian {
  color: var(--color-success);
}

.tag--spicy,
.tag--contains-nuts {
  color: var(--color-warning);
}

/* ---------- Button ---------- */

.button {
  padding: var(--space-2) var(--space-4);
  border: 0;
  border-radius: var(--radius-s);
  background-color: var(--color-brand);
  color: var(--color-on-brand);
  font-weight: 600;
  cursor: pointer;
}

.button:hover {
  background-color: var(--color-brand-hover);
}

.button:disabled {
  background-color: var(--color-disabled);
  cursor: not-allowed;
}

/* ---------- Cart badge in the header ---------- */

.cart-count {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-pill);
  background-color: var(--color-accent);
  color: #2b2118;
  font-weight: 700;
  font-size: var(--font-size-s);
  white-space: nowrap;
}

/* ---------- Cart ---------- */

.cart {
  padding: var(--space-5);
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
  box-shadow: var(--shadow-card);
}

.cart__empty {
  color: var(--color-text-muted);
}

.cart-lines {
  display: grid;
  gap: var(--space-2);
  padding: 0;
  list-style: none;
}

.cart-line {
  display: grid;
  grid-template-columns: 2.5rem 1fr auto;
  gap: var(--space-2);
}

.cart-line__quantity {
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

.cart-line__price {
  font-variant-numeric: tabular-nums;
}

.cart__message {
  margin-block-start: var(--space-3);
  font-size: var(--font-size-s);
}

.cart__message--success {
  color: var(--color-success);
}

.cart__message--warning {
  color: var(--color-warning);
}

/* ---------- Receipt ---------- */

.receipt {
  display: grid;
  gap: var(--space-1);
  margin-block-start: var(--space-4);
  padding-block-start: var(--space-3);
  border-block-start: 1px dashed var(--color-border);
}

.receipt__row {
  display: flex;
  justify-content: space-between;
  gap: var(--space-4);
}

.receipt__row dd {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.receipt__row--discount {
  color: var(--color-success);
}

.receipt__row--total {
  font-size: var(--font-size-l);
  font-weight: 700;
}

.receipt--vat {
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

/* ---------- No JavaScript ---------- */

.noscript {
  padding: var(--space-5);
  text-align: center;
}
```

- **`.menu-card`** is a flex column; `margin-block-start: auto` on the footer pushes price and button
  to the bottom, so they line up across cards with different description lengths.
- **`font-variant-numeric: tabular-nums`** gives all digits the same width, so prices align.
- Class names follow `block__element--modifier` (BEM): `.menu-card`, `.menu-card__price`,
  `.menu-card--sold-out`. Flat, predictable, no specificity battles.
- Logical properties such as `margin-block-start` and `padding-inline` instead of `margin-top`
  and `padding-left` adapt automatically to other writing directions.

## Step 8: Wire it up – `src/main.js`

```js
/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * Module scripts run after the HTML has been parsed, so the containers
 * below already exist when this code runs.
 *
 * Step 03 renders the menu and a fixed demo cart. There is no interaction
 * yet: Step 04 makes the buttons work.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { addItem, createCart, removeItem, setDiscountCode, setQuantity } from './domain/cart.js';
import { getAvailableItems } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { calculateTotals } from './domain/pricing.js';
import { renderCart, renderCartCount } from './ui/cartView.js';
import { renderMenu } from './ui/menuView.js';

/**
 * Finds an element by CSS selector and fails loudly if it is missing,
 * instead of failing later with "Cannot read properties of null".
 *
 * @param {string} selector
 * @returns {HTMLElement}
 */
function requireElement(selector) {
  const element = document.querySelector(selector);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`BiteTrack: element ${selector} is missing in index.html`);
  }
  return element;
}

const menuContainer = requireElement('#menu');
const cartContainer = requireElement('#cart');
const cartCountElement = requireElement('#cart-count');

/**
 * Renders a cart into both places that show it: the receipt and the badge.
 *
 * @param {import('./domain/cart.js').Cart} cart
 * @returns {void}
 */
function showCart(cart) {
  const totals = calculateTotals(cart, MENU);
  renderCart(cartContainer, totals, cart.discountCode);
  renderCartCount(cartCountElement, totals.itemCount);
}

renderMenu(menuContainer, MENU, CATEGORIES);

// A fixed demo order, so you can see the cart view before Step 04 adds interaction.
let demoCart = createCart();
demoCart = addItem(demoCart, 'burger-classic');
demoCart = addItem(demoCart, 'side-fries');
demoCart = addItem(demoCart, 'drink-lemonade', 2);
demoCart = setDiscountCode(demoCart, 'STUDENT10');
showCart(demoCart);

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories rendered.`);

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
    showCart,
  }),
});

console.info(
  "Try it: bitetrack.showCart(bitetrack.addItem(bitetrack.createCart(), 'burger-black-bean', 3))",
);
```

- **`requireElement`** fails with a clear message if `index.html` and the JavaScript disagree about
  an id – instead of a confusing `Cannot read properties of null` somewhere later.
- **`showCart(cart)`** renders the cart into **two** places: the receipt and the header badge. Keep
  an eye on this function: in Step 04 it will be called after every click, and in Step 05 we will
  replace this manual bookkeeping with a store.
- The demo cart is built with the Step 02 engine. That is the payoff of separating logic and view:
  the views only need a `Totals` object, no matter where it comes from.

Start the dev server and open <http://localhost:5173>:

```bash
npm run dev
```

Try the console toolbox – note that you have to call `showCart` yourself after every change:

```js
let cart = bitetrack.createCart();
cart = bitetrack.addItem(cart, 'burger-black-bean', 3);
bitetrack.showCart(cart);
cart = bitetrack.setDiscountCode(cart, 'LUNCH2');
bitetrack.showCart(cart);
```

Switch your operating system to dark mode (or use the developer tools' *Rendering* panel →
*Emulate CSS media feature prefers-color-scheme*): the page switches themes immediately.

## Step 9: Test the template in Node

Two new test files. `tests/dom.test.js` covers `escapeHtml`:

```js
/**
 * Tests for the DOM-free part of src/ui/dom.js.
 *
 * `el()` needs a real `document`, which Node does not have; it is checked
 * in the browser instead. `escapeHtml()` is a pure string function.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { escapeHtml } from '../src/ui/dom.js';

describe('escapeHtml', () => {
  it('escapes the five HTML special characters', () => {
    assert.equal(escapeHtml(`<a href="x">Tom & Jerry's</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;');
  });

  it('turns a script injection into harmless text', () => {
    assert.equal(
      escapeHtml('<img src=x onerror=alert(1)>'),
      '&lt;img src=x onerror=alert(1)&gt;',
    );
  });

  it('escapes existing entities again instead of leaving them active', () => {
    assert.equal(escapeHtml('&lt;'), '&amp;lt;');
  });

  it('leaves normal text and numbers alone', () => {
    assert.equal(escapeHtml('Grilled Halloumi Burger'), 'Grilled Halloumi Burger');
    assert.equal(escapeHtml(990), '990');
  });
});
```

`tests/cartView.test.js` renders real carts to HTML strings and checks the important fragments:

```js
/**
 * Tests for cartTemplate in src/ui/cartView.js.
 *
 * Because the template is a pure function from totals to a string,
 * we can test the rendered HTML in Node without any browser.
 * We check for meaningful fragments instead of comparing the whole
 * string, so changes to whitespace or indentation do not break the tests.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { addItem, createCart, setDiscountCode } from '../src/domain/cart.js';
import { calculateTotals } from '../src/domain/pricing.js';
import { cartTemplate } from '../src/ui/cartView.js';

/**
 * Renders a cart the same way main.js does.
 *
 * @param {import('../src/domain/cart.js').Cart} cart
 * @returns {string}
 */
function render(cart) {
  return cartTemplate(calculateTotals(cart, MENU), cart.discountCode);
}

const NBSP = ' ';

describe('cartTemplate', () => {
  it('shows a friendly message for an empty cart', () => {
    assert.match(render(createCart()), /Your order is empty/);
  });

  it('renders one list item per cart line with quantity, name and price', () => {
    const html = render(addItem(addItem(createCart(), 'burger-classic', 2), 'drink-cola'));
    assert.equal(html.match(/<li class="cart-line">/g)?.length, 2);
    assert.ok(html.includes('2 ×'));
    assert.ok(html.includes('Classic Smash Burger'));
    assert.ok(html.includes(`19,80${NBSP}€`)); // 2 × 990
  });

  it('shows discounts as negative amounts and the total', () => {
    const cart = addItem(addItem(addItem(createCart(), 'burger-classic'), 'side-fries'), 'drink-cola');
    const html = render(cart);
    assert.ok(html.includes('Meal deal (burger + side + drink)'));
    assert.ok(html.includes(`-1,50${NBSP}€`));
    assert.ok(html.includes(`15,20${NBSP}€`)); // 1670 − 150
  });

  it('lists the VAT per rate', () => {
    const html = render(addItem(createCart(), 'drink-lemonade'));
    assert.ok(html.includes(`incl. 19 % VAT on 3,50${NBSP}€`));
    assert.ok(html.includes(`0,56${NBSP}€`));
  });

  it('reports applied and invalid codes', () => {
    const cart = addItem(createCart(), 'burger-classic');
    assert.match(render(setDiscountCode(cart, 'student10')), /Code <strong>STUDENT10<\/strong> applied/);
    assert.match(render(setDiscountCode(cart, 'nope')), /<strong>NOPE<\/strong> is not valid/);
    assert.match(render(setDiscountCode(cart, 'lunch2')), /needs a higher order value/);
  });

  it('escapes a malicious discount code instead of rendering it as HTML', () => {
    const cart = setDiscountCode(addItem(createCart(), 'burger-classic'), '<img src=x onerror=alert(1)>');
    const html = render(cart);
    assert.ok(!html.includes('<IMG'));
    assert.ok(html.includes('&lt;IMG SRC=X ONERROR=ALERT(1)&gt;'));
  });
});
```

```bash
npm test
```

You should see 64 passing tests. The last test is the important one: a "discount code" containing
an `<img onerror=…>` tag appears as harmless text.

> `el()` and `renderMenu()` need a real `document`, which Node does not have. They are checked in
> the browser. Keeping as much as possible in pure functions (`cartTemplate`, `escapeHtml`, the
> whole `domain/` folder) keeps the untestable part small.

## Step 10: See what escaping protects you from

In the browser console, simulate a template **without** escaping:

```js
document.querySelector('#cart').innerHTML = '<img src="x" onerror="alert(\'hacked\')">';
```

An alert appears: the browser created an image, it failed to load, and the `onerror` attribute ran
JavaScript. Now render the same text through our cart view:

```js
let cart = bitetrack.addItem(bitetrack.createCart(), 'burger-classic');
bitetrack.showCart(bitetrack.setDiscountCode(cart, '<img src="x" onerror="alert(1)">'));
```

No alert – the code is displayed as text in the "not valid" message. Reload the page to get the
demo cart back.

## Checkpoint

```text
bitetrack/
├── index.html                 (rewritten)
├── public/
│   └── favicon.svg            (new)
├── src/
│   ├── main.js                (rewritten)
│   ├── styles/                (new)
│   │   ├── base.css
│   │   ├── components.css
│   │   ├── layout.css
│   │   ├── main.css
│   │   └── tokens.css
│   └── ui/                    (new)
│       ├── cartView.js
│       ├── dom.js
│       └── menuView.js
└── tests/
    ├── cartView.test.js       (new)
    └── dom.test.js            (new)
```

- [ ] The menu shows four categories; *Sweet Potato Fries* is greyed out with a disabled "Sold out" button.
- [ ] The cart shows the demo order with a total of 17,37 € and the badge says "4 items".
- [ ] Below 56rem width the cart moves under the menu; there is no horizontal scrollbar.
- [ ] Dark mode works.
- [ ] `npm test` reports 64 passing tests; `npm run build` succeeds.

```bash
git add .
git commit -m "Step 03: render menu and cart into the DOM, styles with custom properties"
```

## Further reading

- [The DOM tree and rendering strategies](../concepts/dom-tree-and-rendering-strategies.md)
- [CSS custom properties](../concepts/css-custom-properties.md)

Next: [Step 04 – events and delegation](04-events-and-delegation.md).
