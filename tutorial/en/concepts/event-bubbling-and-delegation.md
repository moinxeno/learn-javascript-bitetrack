# Why event delegation? – Event bubbling explained

> Used in: [Step 04](../build/04-events-and-delegation.md)

## The question

BiteTrack's cart has three buttons per line and is completely re-rendered after every click. Yet not
a single button ever gets a listener, and all of them work. How?

## Mental model

When you click an element, the browser does not just notify that element. The event travels through
the DOM tree in **three phases**:

```text
            window
              │  1. capture phase (top → down)
            document
              │
            <body>
              │
          <div id="cart">  ◄──────────────┐
              │                           │
          <li class="cart-line">          │ 3. bubble phase (bottom → up)
              │                           │
   2. target  <button data-action="increase">
```

1. **Capture**: from `window` down to the parent of the target. Listeners registered with
   `{ capture: true }` run here. Rarely needed.
2. **Target**: the clicked element itself.
3. **Bubble**: from the target back **up** to `window`. Normal listeners run here.

So a click on a **+** button also "happens" on its `<li>`, on `#cart`, on `<body>` – every ancestor
gets the chance to react. **Event delegation** uses this: put one listener on a stable ancestor,
and inside it, find out which descendant the event came from.

Two properties of the event object make that possible:

| Property | Meaning | In BiteTrack's cart listener |
|---|---|---|
| `event.target` | where the event **started** (innermost element) | the `<button>`, or a `<span>` inside it |
| `event.currentTarget` | the element whose listener is **running right now** | always `#cart` |

`event.target.closest(selector)` then walks up from the target to the element we care about.

## Minimal example

Without delegation – one listener per button, re-attached after every render:

```js
function render() {
  list.innerHTML = items.map((item) => `<li><button data-id="${item.id}">Remove</button></li>`).join('');
  for (const button of list.querySelectorAll('button')) {
    button.addEventListener('click', () => remove(button.dataset.id));   // again and again
  }
}
```

With delegation – one listener, attached once:

```js
list.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-id]');
  if (button && list.contains(button)) {
    remove(button.dataset.id);
  }
});

function render() {
  list.innerHTML = items.map((item) => `<li><button data-id="${item.id}">Remove</button></li>`).join('');
}
```

## Why delegation?

| Benefit | Explanation |
|---|---|
| **Survives re-rendering** | The container is never replaced, so its listener is never lost. Buttons created later work automatically. |
| **No listener bookkeeping** | No forgotten `removeEventListener`, no duplicate listeners after the second render, no leaks. |
| **Fewer listeners** | One instead of hundreds – it matters for long lists, though for BiteTrack the first two points matter more. |
| **Data lives in the HTML** | The button says what it does (`data-action`, `data-item-id`). The handler is generic and easy to read. |

When **not** to delegate: a single, permanent element such as BiteTrack's discount form. A direct
listener is simpler there, and nothing is gained.

## How BiteTrack uses it

`src/ui/delegate.js` wraps the pattern:

```js
delegate(cartContainer, 'click', 'button[data-action]', (event, button) => {
  const { action, itemId } = button.dataset;
  // …
});
```

- `menuContainer` and `cartContainer` come from `index.html` and are never replaced; only their
  **content** is.
- The menu buttons carry `data-action="add"`; the cart buttons `decrease`, `increase` or `remove`.
- Disabled buttons do not fire `click` events at all, so sold-out items and maxed-out **+** buttons
  need no extra check in the listener (we still check the stock – the UI must not be the only guard).
- Native `<button>` elements also fire `click` for the **Enter** and **Space** keys, so keyboard
  users get the same behaviour for free. A clickable `<div>` would not.

## Common pitfalls

- **Assuming `event.target` is the button.** Click the text inside `<button>Add<span>…</span></button>`
  and the target is the `<span>`. Always use `closest()`.
- **Forgetting the `contains` check.** `closest` can find a matching ancestor *outside* your
  container if the container itself sits inside such an element.
- **Events that do not bubble.** `focus`, `blur`, `mouseenter` and `mouseleave` do not bubble. Use
  their bubbling partners `focusin`, `focusout`, `mouseover` and `mouseout` for delegation.
- **`stopPropagation()` breaks delegation.** If some code stops an event on the way up, delegated
  listeners above it never see it. Avoid `stopPropagation` unless you really mean "nobody else may
  react".
- **`preventDefault()` vs. `stopPropagation()`.** They are unrelated: `preventDefault` cancels the
  browser's *default action* (following a link, submitting a form); `stopPropagation` stops the
  *journey* of the event. The discount form needs only `preventDefault`.
- **Re-rendering the element that has focus.** Delegation keeps the listeners alive, but the focused
  button is still replaced. BiteTrack restores focus with `data-focus-key` (`renderKeepingFocus`).
