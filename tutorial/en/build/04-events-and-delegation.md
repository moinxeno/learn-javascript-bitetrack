# Step 04 – Events and delegation

> Branch: `step-04-events-and-delegation` (starts from `step-03-dom-manipulation-and-rendering`)

## Goal

BiteTrack becomes usable. By the end of this step you can:

- add dishes from the menu,
- change quantities with **−** and **+**, and remove lines,
- apply and remove a discount code with a form,
- operate everything with the keyboard, without losing your place,
- hear what happened with a screen reader (status messages).

The whole menu is handled by **one** click listener, the whole cart by **one** more – no matter how
many buttons there are and how often the cart is re-rendered. That technique is called
**event delegation**. Read [Why event delegation?](../concepts/event-bubbling-and-delegation.md)
before or after this step.

## Prerequisites

- Step 03 finished (or `git switch step-03-dom-manipulation-and-rendering && npm ci`).

## Step 1: Create the branch

```bash
git switch -c step-04-events-and-delegation
```

## Step 2: The delegation helper – `src/ui/delegate.js`

```js
/**
 * Event delegation in one function.
 *
 * Instead of attaching a listener to every button, we attach ONE listener
 * to a container that never gets replaced. Clicks on the buttons inside
 * bubble up to the container; `closest()` finds out which button
 * (if any) the click started in.
 *
 * Because the container stays, the listener survives every re-render,
 * and buttons that are created later work automatically.
 */

/**
 * Calls `handler` for `eventType` events that start inside an element
 * matching `selector` within `root`.
 *
 * @example
 * delegate(menuContainer, 'click', 'button[data-action="add"]', (event, button) => {
 *   console.log(button.dataset.itemId);
 * });
 *
 * @param {HTMLElement} root           The container that receives the bubbling events.
 * @param {string} eventType           e.g. 'click'. Must be an event that bubbles.
 * @param {string} selector            CSS selector for the elements we care about.
 * @param {(event: Event, matchedElement: HTMLElement) => void} handler
 * @returns {() => void}               Call it to remove the listener again.
 */
export function delegate(root, eventType, selector, handler) {
  /** @param {Event} event */
  function listener(event) {
    // The target is the innermost element, e.g. the <span> inside a <button>.
    if (!(event.target instanceof Element)) {
      return;
    }
    // Walk up from the target to the nearest element that matches the selector.
    const matchedElement = event.target.closest(selector);
    // Ignore matches outside our container (closest() can walk past `root`).
    if (matchedElement instanceof HTMLElement && root.contains(matchedElement)) {
      handler(event, matchedElement);
    }
  }

  root.addEventListener(eventType, listener);
  return () => root.removeEventListener(eventType, listener);
}
```

Follow a click on the visually hidden `<span>` inside an "Add" button:

```text
click on <span class="visually-hidden">        ← event.target
  bubbles to <button data-action="add">        ← closest('button[data-action="add"]') finds this
  bubbles to <div class="menu-card__footer">
  bubbles to <article class="menu-card">
  bubbles to <li>
  bubbles to <ul class="menu-grid">
  bubbles to <section class="menu-category">
  bubbles to <div id="menu">                   ← our ONE listener runs here
  bubbles on to <section>, <main>, <body>, …
```

1. **`event.target`** is the innermost element that was clicked – often not the button itself.
2. **`closest(selector)`** walks *up* from the target and returns the first ancestor (or the element
   itself) that matches, or `null`.
3. **`root.contains(matched)`** – `closest` does not stop at our container. Without this check, a
   container *inside* a matching element would react to clicks outside of it.
4. The function **returns a cleanup function** that removes the listener. We do not need it yet, but
   every "subscribe" in this project will follow that pattern – including the store in Step 05.

## Step 3: Keep the focus when re-rendering – `src/ui/dom.js`

Re-rendering the cart with `innerHTML` destroys the button you just pressed. With a mouse that does
not matter. With a keyboard it does: the focus jumps back to `<body>`, and pressing **+** three times
means tabbing all the way back to the cart twice in between. `renderKeepingFocus` fixes that. The
complete file now reads:

```js
/**
 * Tiny DOM helpers.
 *
 * Two ways to build HTML live side by side in BiteTrack:
 * - `el()` creates real DOM nodes with document.createElement (used by the menu),
 * - `escapeHtml()` makes text safe for HTML strings in template literals (used by the cart).
 * `renderKeepingFocus()` (Step 04) keeps the keyboard focus in place across re-renders.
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

/**
 * Re-renders `container` and puts the keyboard focus back where it was.
 *
 * Replacing the content of a container destroys the element that had the
 * focus, and the focus falls back to <body>. A keyboard user who pressed
 * "+" would have to tab all the way back. To prevent that, focusable
 * elements carry a `data-focus-key` attribute; after rendering we focus
 * the new element with the same key. If it no longer exists (the line was
 * removed), we focus `fallback` instead.
 *
 * @param {HTMLElement} container
 * @param {() => void} render       Replaces the content of `container`.
 * @param {HTMLElement} fallback    Must be focusable (e.g. tabindex="-1").
 * @returns {void}
 */
export function renderKeepingFocus(container, render, fallback) {
  const active = document.activeElement;
  const focusKey =
    active instanceof HTMLElement && container.contains(active) ? active.dataset.focusKey : undefined;

  render();

  if (focusKey === undefined) {
    return;
  }
  const replacement = container.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`);
  if (replacement instanceof HTMLElement && !replacement.matches(':disabled')) {
    replacement.focus();
  } else {
    fallback.focus();
  }
}
```

- Every focusable element in the cart carries a **`data-focus-key`** such as
  `increase:drink-cola`. It describes *which control* it is, independent of the DOM node.
- Before rendering we read the key of the focused element; afterwards we focus the new element with
  the same key.
- If it is gone (the line was removed) or disabled (stock limit reached), the focus moves to the
  `fallback` – the cart heading, which gets `tabindex="-1"` in `index.html` so it can receive focus
  from JavaScript without becoming a tab stop.
- `CSS.escape` makes any string safe to use inside a CSS selector.

## Step 4: Which items are at their stock limit? – `src/domain/inventory.js`

One new pure function at the end of the file:

```js
/**
 * Inventory queries.
 *
 * Small, pure functions that answer questions about the menu and its stock.
 * They never change the menu; in Step 06 the current stock will live in the
 * store, and these same functions will receive updated item objects.
 */
import { getQuantity } from './cart.js';

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('./cart.js').Cart} Cart */

/**
 * Finds a menu item by its id.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {string} itemId
 * @returns {Readonly<MenuItem> | undefined} `undefined` if there is no such item.
 */
export function findMenuItem(menu, itemId) {
  return menu.find((item) => item.id === itemId);
}

/**
 * @param {Readonly<MenuItem>} item
 * @returns {boolean} `true` if at least one unit is left.
 */
export function isInStock(item) {
  return item.stock > 0;
}

/**
 * Returns all items that are not sold out, in menu order.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Array<Readonly<MenuItem>>}
 */
export function getAvailableItems(menu) {
  return menu.filter(isInStock);
}

/**
 * How many more units of `item` can still go into this cart?
 *
 * @param {Readonly<MenuItem>} item
 * @param {Cart} cart
 * @returns {number} 0 or more.
 */
export function getRemainingStock(item, cart) {
  return Math.max(0, item.stock - getQuantity(cart, item.id));
}

/**
 * Can `quantity` more units of `item` be added without selling more than we have?
 *
 * @param {Readonly<MenuItem>} item
 * @param {Cart} cart
 * @param {number} [quantity=1]
 * @returns {boolean}
 */
export function canAddToCart(item, cart, quantity = 1) {
  return quantity <= getRemainingStock(item, cart);
}

/**
 * Returns the ids of all cart items whose whole stock is already in the cart.
 * The cart view disables their "+" button.
 *
 * @param {Cart} cart
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Array<string>}
 */
export function getMaxedOutItemIds(cart, menu) {
  return cart.lines
    .filter((line) => {
      const item = findMenuItem(menu, line.itemId);
      return item !== undefined && !canAddToCart(item, cart);
    })
    .map((line) => line.itemId);
}
```

`getMaxedOutItemIds` combines `filter` and `map`: keep the lines that cannot grow, then keep only
their ids. The cart view uses the result to disable the **+** buttons.

## Step 5: Cart lines with controls – `src/ui/cartView.js`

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
 * One cart line with its quantity controls.
 *
 * The buttons carry everything the click handler needs:
 * - `data-action`    what to do ("decrease", "increase", "remove"),
 * - `data-item-id`   which item,
 * - `data-focus-key` a stable name, so the focus can be restored after re-rendering.
 * No button has its own listener: one delegated listener on #cart handles them all.
 *
 * @param {import('../domain/pricing.js').PricedLine} line
 * @param {boolean} isMaxedOut  `true` disables the "+" button.
 * @returns {string}
 */
function cartLineTemplate(line, isMaxedOut) {
  const id = escapeHtml(line.itemId);
  const name = escapeHtml(line.name);
  return `
        <li class="cart-line">
          <span class="cart-line__name">${name}</span>
          <span class="cart-line__price">${formatCents(line.lineTotalCents)}</span>
          <div class="cart-line__controls" role="group" aria-label="Quantity of ${name}">
            <button type="button" class="icon-button" data-action="decrease" data-item-id="${id}"
              data-focus-key="decrease:${id}" aria-label="One ${name} less">−</button>
            <span class="cart-line__quantity">${line.quantity}</span>
            <button type="button" class="icon-button" data-action="increase" data-item-id="${id}"
              data-focus-key="increase:${id}" aria-label="One ${name} more"${isMaxedOut ? ' disabled' : ''}>+</button>
            <button type="button" class="link-button" data-action="remove" data-item-id="${id}"
              data-focus-key="remove:${id}">Remove<span class="visually-hidden"> ${name}</span></button>
          </div>
        </li>`;
}

/**
 * Builds the complete cart HTML.
 *
 * @param {Totals} totals
 * @param {string | null} discountCode           The code stored on the cart.
 * @param {ReadonlyArray<string>} [maxedOutItemIds=[]]  Items whose "+" button is disabled.
 * @returns {string}
 */
export function cartTemplate(totals, discountCode, maxedOutItemIds = []) {
  if (totals.lines.length === 0) {
    return '<p class="cart__empty">Your order is empty. Pick something tasty from the menu.</p>';
  }

  const lines = totals.lines
    .map((line) => cartLineTemplate(line, maxedOutItemIds.includes(line.itemId)))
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
 * @param {ReadonlyArray<string>} [maxedOutItemIds=[]]
 * @returns {void}
 */
export function renderCart(container, totals, discountCode, maxedOutItemIds = []) {
  container.innerHTML = cartTemplate(totals, discountCode, maxedOutItemIds);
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

- The new **`cartLineTemplate`** renders three buttons per line. None of them gets a listener: they
  only *describe* the intended action with `data-action` and `data-item-id`.
- **Accessible names.** A screen reader would announce a lonely "−" as "minus". The `aria-label`
  ("One Hand-Cut Fries less") says what the button does. The `role="group"` with its own label ties
  the three controls to their dish.
- **`${isMaxedOut ? ' disabled' : ''}`** – a boolean attribute is either written or left out.
- `cartTemplate` and `renderCart` get an optional third parameter, `maxedOutItemIds`, with a default
  value of `[]`, so all existing callers and tests keep working.

## Step 6: Status messages and the discount form – `index.html`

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
        <h2 id="cart-heading" tabindex="-1">Your order</h2>
        <p class="notice" id="notice" role="status"></p>
        <div id="cart"></div>
        <form class="discount-form" id="discount-form">
          <label class="discount-form__label" for="discount-code">Discount code</label>
          <div class="discount-form__row">
            <input
              class="discount-form__input"
              id="discount-code"
              name="code"
              type="text"
              autocomplete="off"
              spellcheck="false"
              placeholder="e.g. STUDENT10"
            />
            <button class="button button--secondary" type="submit">Apply</button>
          </div>
        </form>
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

Three changes in the `<aside>`:

| Change | Why |
|---|---|
| `tabindex="-1"` on the cart heading | The focus fallback of `renderKeepingFocus`. |
| `<p id="notice" role="status">` | A **live region**: when its text changes, screen readers announce it politely, without moving the focus. "Hand-Cut Fries added. 1 in your order." |
| `aria-live` removed from `#cart` | In Step 03 the whole cart was a live region. With interaction, every click would make a screen reader read the *entire receipt*. A short status message is far more useful. |
| `<form id="discount-form">` | Outside `#cart` on purpose: if it were inside, every re-render would destroy the input – including what the user is typing. |

The form uses a real `<label for="discount-code">`, a `name="code"` (needed by `FormData`) and a
`type="submit"` button, so pressing **Enter** in the input submits it – for free.

## Step 7: Styles for the new controls – `src/styles/components.css`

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

.button--secondary {
  background-color: var(--color-surface-muted);
  color: var(--color-text);
  border: 1px solid var(--color-border);
}

.button--secondary:hover {
  background-color: var(--color-border);
}

/* Small square buttons for − and +. 2rem is a comfortable touch target. */
.icon-button {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-s);
  background-color: var(--color-surface);
  color: var(--color-text);
  font-weight: 700;
  cursor: pointer;
}

.icon-button:hover {
  border-color: var(--color-brand);
  color: var(--color-brand);
}

.icon-button:disabled {
  color: var(--color-disabled);
  border-color: var(--color-border);
  cursor: not-allowed;
}

/* Looks like a link, behaves like a button (it does not navigate). */
.link-button {
  margin-inline-start: auto;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-brand);
  font-size: var(--font-size-s);
  text-decoration: underline;
  cursor: pointer;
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

/* Two rows: name and price on top, the quantity controls below. */
.cart-line {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--space-1) var(--space-2);
  padding-block-end: var(--space-2);
  border-block-end: 1px solid var(--color-border);
}

.cart-line__price {
  font-variant-numeric: tabular-nums;
}

.cart-line__controls {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.cart-line__quantity {
  min-width: 2ch;
  text-align: center;
  font-weight: 600;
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

/* ---------- Notice (status messages) ---------- */

.notice {
  margin-block-end: var(--space-3);
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

/*
 * An empty status paragraph takes no space. We remove the margin instead of
 * using display: none – a live region that is hidden with display: none may
 * not be announced by screen readers when text appears in it.
 */
.notice:empty {
  margin: 0;
}

/* ---------- Discount form ---------- */

.discount-form {
  margin-block-start: var(--space-5);
  padding-block-start: var(--space-4);
  border-block-start: 1px solid var(--color-border);
}

.discount-form__label {
  display: block;
  margin-block-end: var(--space-1);
  font-size: var(--font-size-s);
  font-weight: 600;
}

.discount-form__row {
  display: flex;
  gap: var(--space-2);
}

.discount-form__input {
  flex: 1;
  min-width: 0;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-s);
  background-color: var(--color-bg);
  color: var(--color-text);
  text-transform: uppercase;
}

/* The upper-case transform would also apply to the placeholder; keep the hint readable. */
.discount-form__input::placeholder {
  text-transform: none;
  color: var(--color-text-muted);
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

New or changed blocks: `.cart-line` (two rows: name and price on top, controls below),
`.button--secondary`, `.icon-button`, `.link-button`, `.notice` and `.discount-form`.

- **`.link-button`** looks like a link but is a `<button>`: it performs an action and does not
  navigate. Use `<a>` for navigation and `<button>` for actions – and style them however you like.
- **`.notice:empty { margin: 0 }`** – we do *not* hide the empty live region with `display: none`.
  Screen readers may not announce text that appears in an element that was not rendered before.
- **`::placeholder { text-transform: none }`** – the input shows codes in upper case, but that rule
  would otherwise also shout the placeholder.

## Step 8: Wire up the events – `src/main.js`

```js
/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * Module scripts run after the HTML has been parsed, so the containers
 * below already exist when this code runs.
 *
 * Step 04 makes BiteTrack interactive:
 * - ONE delegated click listener on the menu handles all "Add" buttons,
 * - ONE delegated click listener on the cart handles all −, + and Remove buttons,
 * - a submit listener on the discount form applies codes.
 *
 * Watch the pattern in every handler: change `cart`, then call `showCart()`.
 * Forget the second part and the screen shows an outdated cart.
 * Step 05 replaces this manual bookkeeping with a store.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import {
  addItem,
  createCart,
  getQuantity,
  removeItem,
  setDiscountCode,
  setQuantity,
} from './domain/cart.js';
import { canAddToCart, findMenuItem, getAvailableItems, getMaxedOutItemIds } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { calculateTotals } from './domain/pricing.js';
import { renderCart, renderCartCount } from './ui/cartView.js';
import { delegate } from './ui/delegate.js';
import { renderKeepingFocus } from './ui/dom.js';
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
const cartHeading = requireElement('#cart-heading');
const cartCountElement = requireElement('#cart-count');
const noticeElement = requireElement('#notice');
const discountForm = requireElement('#discount-form');
if (!(discountForm instanceof HTMLFormElement)) {
  throw new Error('BiteTrack: #discount-form must be a <form>');
}

/** The current cart. Every handler below replaces it with a new cart. */
let cart = createCart();

/**
 * Shows a short status message. The element has role="status",
 * so screen readers announce the text without moving the focus.
 *
 * @param {string} message
 * @returns {void}
 */
function showNotice(message) {
  noticeElement.textContent = message;
}

/**
 * Renders the current cart into both places that show it:
 * the receipt (keeping the keyboard focus) and the header badge.
 *
 * @returns {void}
 */
function showCart() {
  const totals = calculateTotals(cart, MENU);
  const maxedOutItemIds = getMaxedOutItemIds(cart, MENU);
  renderKeepingFocus(
    cartContainer,
    () => renderCart(cartContainer, totals, cart.discountCode, maxedOutItemIds),
    cartHeading,
  );
  renderCartCount(cartCountElement, totals.itemCount);
}

/**
 * Adds one unit of an item if the stock allows it.
 *
 * @param {string} itemId
 * @returns {void}
 */
function addOne(itemId) {
  const item = findMenuItem(MENU, itemId);
  if (item === undefined) {
    return;
  }
  if (!canAddToCart(item, cart)) {
    showNotice(`Sorry, only ${item.stock} × ${item.name} available.`);
    return;
  }
  cart = addItem(cart, itemId);
  showNotice(`${item.name} added. ${getQuantity(cart, itemId)} in your order.`);
  showCart();
}

// --- Menu: one listener for all "Add" buttons -------------------------------

delegate(menuContainer, 'click', 'button[data-action="add"]', (_event, button) => {
  const { itemId } = button.dataset;
  if (itemId !== undefined) {
    addOne(itemId);
  }
});

// --- Cart: one listener for all −, + and Remove buttons ---------------------

delegate(cartContainer, 'click', 'button[data-action]', (_event, button) => {
  const { action, itemId } = button.dataset;
  if (itemId === undefined) {
    return;
  }
  const name = findMenuItem(MENU, itemId)?.name ?? itemId;

  if (action === 'increase') {
    addOne(itemId);
  } else if (action === 'decrease') {
    cart = setQuantity(cart, itemId, getQuantity(cart, itemId) - 1);
    showNotice(`One ${name} removed.`);
    showCart();
  } else if (action === 'remove') {
    cart = removeItem(cart, itemId);
    showNotice(`${name} removed from your order.`);
    showCart();
  }
});

// --- Discount form: a direct listener, because there is only one form ------

discountForm.addEventListener('submit', (event) => {
  // Without this, the browser would send the form and reload the page.
  event.preventDefault();
  const code = String(new FormData(discountForm).get('code') ?? '');
  cart = setDiscountCode(cart, code);
  showNotice(cart.discountCode === null ? 'Discount code removed.' : '');
  showCart();
});

// --- Initial render ---------------------------------------------------------

renderMenu(menuContainer, MENU, CATEGORIES);
showCart();

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories rendered.`);

/*
 * Variables in a module are private to that module. They do NOT end up on
 * `window`, so typing `MENU` in the browser console gives a ReferenceError.
 * For learning purposes only, we deliberately put a read-only "toolbox"
 * on the global object so you can experiment in the console.
 * Object.assign is used because plain `window.bitetrack = ...` would be
 * flagged by the editor's type checker (window has no such property).
 * `getCart` is a function, so it always returns the CURRENT cart.
 */
Object.assign(globalThis, {
  bitetrack: Object.freeze({
    MENU,
    CATEGORIES,
    TAX_RATES,
    formatCents,
    getAvailableItems,
    calculateTotals,
    getCart: () => cart,
  }),
});

console.info('Try it: click some "Add" buttons, then run bitetrack.getCart()');
```

Read the file from top to bottom:

1. **State.** `let cart = createCart();` is the single current cart. It starts empty; the demo cart
   from Step 03 is gone.
2. **`showCart()`** renders the receipt (keeping the focus) and the badge from the current `cart`.
3. **`addOne(itemId)`** checks the stock with `canAddToCart` *before* changing anything. The
   **+** button is disabled at the limit anyway, but the menu's "Add" button is not, so the check
   is needed – and the UI should never be the only guard.
4. **Menu listener.** `delegate(menuContainer, 'click', 'button[data-action="add"]', …)`.
   `button.dataset.itemId` reads `data-item-id` (dashes become camelCase).
5. **Cart listener.** One listener, three actions, distinguished by `data-action`.
6. **Form listener.** A direct `addEventListener` on the form: there is exactly one form and it is
   never re-rendered, so delegation would add nothing. `event.preventDefault()` stops the browser's
   default behaviour (sending the form and reloading the page). `new FormData(form).get('code')`
   reads the input by its `name`.
7. **Toolbox.** The cart functions are gone from the console toolbox – changing a copy of the cart
   there would not update the screen. Instead, `getCart()` returns the current cart. It is a
   function on purpose: a property `cart: cart` would capture the empty cart from startup forever.

### Notice the repetition

Count how often the pattern "replace `cart`, then call `showCart()`" appears: in `addOne`, in two
branches of the cart listener, in the form listener. Every new feature will add another one, and
forgetting `showCart()` once means the screen lies. Also, `showCart()` re-renders even when nothing
changed (for example, applying the same code twice).

Both problems have the same solution – a store that owns the cart and notifies the UI whenever, and
only when, it changes. That is Step 05.

## Step 9: Tests

The DOM event code needs a browser, but the new pure pieces are tested in Node.
`tests/inventory.test.js` gets a `getMaxedOutItemIds` block:

```js
/**
 * Tests for src/domain/inventory.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { addItem, createCart } from '../src/domain/cart.js';
import {
  canAddToCart,
  findMenuItem,
  getAvailableItems,
  getMaxedOutItemIds,
  getRemainingStock,
  isInStock,
} from '../src/domain/inventory.js';

/**
 * Looks up an item that must exist, so the tests can use it without
 * checking for `undefined` every time.
 *
 * @param {string} itemId
 */
function mustFind(itemId) {
  const item = findMenuItem(MENU, itemId);
  assert.ok(item, `test setup: ${itemId} is missing from the menu`);
  return item;
}

describe('findMenuItem', () => {
  it('finds an item by id', () => {
    assert.equal(findMenuItem(MENU, 'side-fries')?.name, 'Hand-Cut Fries');
  });

  it('returns undefined for an unknown id', () => {
    assert.equal(findMenuItem(MENU, 'pizza'), undefined);
  });
});

describe('isInStock and getAvailableItems', () => {
  it('knows that the sweet potato fries are sold out', () => {
    assert.equal(isInStock(mustFind('side-sweet-potato')), false);
    assert.equal(isInStock(mustFind('side-fries')), true);
  });

  it('filters out sold-out items and keeps the menu order', () => {
    const available = getAvailableItems(MENU);
    assert.equal(available.length, MENU.length - 1);
    assert.ok(available.every((item) => item.stock > 0));
    assert.equal(available[0], MENU[0]);
  });
});

describe('getRemainingStock and canAddToCart', () => {
  const brownie = mustFind('dessert-brownie'); // 12 in stock

  it('subtracts what is already in the cart', () => {
    const cart = addItem(createCart(), 'dessert-brownie', 10);
    assert.equal(getRemainingStock(brownie, cart), 2);
    assert.equal(canAddToCart(brownie, cart, 2), true);
    assert.equal(canAddToCart(brownie, cart, 3), false);
  });

  it('never reports a negative remaining stock', () => {
    const cart = addItem(createCart(), 'dessert-brownie', 20);
    assert.equal(getRemainingStock(brownie, cart), 0);
  });

  it('never allows a sold-out item', () => {
    assert.equal(canAddToCart(mustFind('side-sweet-potato'), createCart()), false);
  });
});

describe('getMaxedOutItemIds', () => {
  it('lists the cart items whose whole stock is in the cart', () => {
    let cart = addItem(createCart(), 'dessert-brownie', 12); // all 12 brownies
    cart = addItem(cart, 'drink-cola', 2); // 48 in stock
    assert.deepEqual(getMaxedOutItemIds(cart, MENU), ['dessert-brownie']);
  });

  it('returns an empty list for an empty cart', () => {
    assert.deepEqual(getMaxedOutItemIds(createCart(), MENU), []);
  });
});
```

`tests/cartView.test.js` checks the new buttons and the disabled state:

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
    assert.ok(html.includes('<span class="cart-line__quantity">2</span>'));
    assert.ok(html.includes('Classic Smash Burger'));
    assert.ok(html.includes(`19,80${NBSP}€`)); // 2 × 990
  });

  it('gives every line −, + and Remove buttons for event delegation', () => {
    const html = render(addItem(createCart(), 'drink-cola'));
    for (const action of ['decrease', 'increase', 'remove']) {
      assert.ok(html.includes(`data-action="${action}" data-item-id="drink-cola"`), action);
      assert.ok(html.includes(`data-focus-key="${action}:drink-cola"`), action);
    }
  });

  it('disables the + button only for maxed-out items', () => {
    const cart = addItem(addItem(createCart(), 'dessert-brownie', 12), 'drink-cola');
    const html = cartTemplate(calculateTotals(cart, MENU), null, ['dessert-brownie']);
    assert.match(html, /data-focus-key="increase:dessert-brownie"[^>]*disabled>/);
    assert.doesNotMatch(html, /data-focus-key="increase:drink-cola"[^>]*disabled>/);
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

You should see 68 passing tests.

## Step 10: Try it in the browser

```bash
npm run dev
```

1. Add a burger, fries and two colas. The badge says "4 items", the meal deal appears.
2. Click **Add** on the brownie 13 times: after 12 the notice says
   "Sorry, only 12 × Salted Caramel Brownie available." and its **+** is disabled.
3. **Keyboard test:** press `Tab` until a **+** button in the cart is focused, then press `Enter`
   several times. The focus stays on the button.
4. Press **−** until a line disappears: the focus moves to the "Your order" heading.
5. Type `student10` into the discount field and press `Enter`. The page does not reload, the code
   is applied. Clear the field and press `Enter` again to remove it.

### See delegation at work

In Chrome's developer tools console (`getEventListeners` is a console-only helper):

```js
getEventListeners(document.querySelector('#menu')).click.length;              // 1
document.querySelectorAll('#menu button[data-action="add"]').length;          // 9 buttons
getEventListeners(document.querySelector('[data-action="add"]')).click;       // undefined – no own listener
```

And watch bubbling directly:

```js
document.body.addEventListener('click', (event) => {
  console.log('body saw a click on', event.target, 'currentTarget is', event.currentTarget);
});
```

Click anywhere: `target` is what you clicked, `currentTarget` is the element whose listener is
running (`<body>`).

## Checkpoint

```text
bitetrack/
├── index.html                  (changed: notice, form, heading tabindex)
├── src/
│   ├── domain/
│   │   └── inventory.js        (changed: getMaxedOutItemIds)
│   ├── main.js                 (rewritten: state and event listeners)
│   ├── styles/
│   │   └── components.css      (changed: controls, notice, form)
│   └── ui/
│       ├── cartView.js         (changed: line controls)
│       ├── delegate.js         (new)
│       └── dom.js              (changed: renderKeepingFocus)
└── tests/
    ├── cartView.test.js        (changed)
    └── inventory.test.js       (changed)
```

- [ ] All interactions from Step 10 work with mouse **and** keyboard.
- [ ] `npm test` reports 68 passing tests; `npm run build` succeeds.
- [ ] You can explain why the "+" buttons keep working after every re-render although none of them
      ever got a listener.

```bash
git add .
git commit -m "Step 04: interactive menu and cart with event delegation"
```

## Further reading

- [Why event delegation? – event bubbling explained](../concepts/event-bubbling-and-delegation.md)
- [The DOM tree and rendering strategies](../concepts/dom-tree-and-rendering-strategies.md) (re-rendering and focus)

Next: [Step 05 – a custom state store](05-custom-state-store.md).
