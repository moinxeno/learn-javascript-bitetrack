# The DOM tree and rendering strategies

> Used in: [Step 03](../build/03-dom-manipulation-and-rendering.md) · Continued in Steps 04 and 05

## The question

BiteTrack renders the menu with `document.createElement`, the receipt with a template literal and
`innerHTML`, and the item counter with `textContent`. Why three techniques, and how do you decide
which one to use?

## Mental model

The browser parses your HTML into a **tree of objects**: the Document Object Model.
Every element is a node; text between tags is a text node; attributes belong to their element.

```text
document
└── html
    ├── head …
    └── body
        ├── header.site-header
        │   └── p#cart-count
        │       └── "4 items"              ← text node
        └── main.layout
            ├── section.menu
            │   └── div#menu               ← filled by renderMenu()
            └── aside.cart
                └── div#cart               ← filled by renderCart()
```

What you see on screen is drawn from this tree, not from the HTML file. JavaScript changes the
page by changing the tree. All three techniques do that – they differ in **how** you describe the
new nodes:

| | `textContent` | `createElement` / `append` | `innerHTML` |
|---|---|---|---|
| You provide | a string | node objects | an HTML string |
| The browser | creates one text node | uses your nodes | **parses** the string into nodes |
| HTML in the input | shown literally | shown literally (strings become text) | **interpreted** |
| Verbosity | minimal | high | low, reads like HTML |
| Testable without a browser | – | no | yes, if the string comes from a pure function |
| Replaces | all children | what you choose (`replaceChildren`, `append`, …) | all children |

## Minimal example

The same list item, three ways:

```js
const name = 'Hand-Cut Fries';

// 1. textContent – for plain text only
li.textContent = name;

// 2. createElement – build nodes
const li2 = document.createElement('li');
const strong = document.createElement('strong');
strong.textContent = name;
li2.append(strong, ' – 3,90 €');

// 3. innerHTML – write HTML, escape every value
list.innerHTML = `<li><strong>${escapeHtml(name)}</strong> – 3,90 €</li>`;
```

## The security rule: never parse untrusted text as HTML

`innerHTML` parses whatever you give it. If a value contains markup, it becomes real elements – and
attributes like `onerror` run JavaScript:

```js
const code = '<img src="x" onerror="alert(document.cookie)">';
cart.innerHTML = `<p>Code ${code} is not valid.</p>`;           // runs the script!
cart.innerHTML = `<p>Code ${escapeHtml(code)} is not valid.</p>`; // shows the text
```

This attack is called **cross-site scripting (XSS)**. Two details people often get wrong:

- `<script>` tags inserted with `innerHTML` do **not** run – which gives a false sense of safety.
  Event handler attributes (`onerror`, `onload`, …) **do** run.
- Escaping is needed for **every** value in an HTML string, including ones you consider safe
  today. Data changes origin over time: our menu names will come from a server one day.

`textContent` and `el()` are safe by construction, because they never parse.

## How BiteTrack uses it

| Place | Technique | Reason |
|---|---|---|
| Item counter (`renderCartCount`) | `textContent` | Plain text, nothing else needed. |
| Menu (`renderMenu`) | `el()` → `createElement` | Many attributes (`data-*`, `disabled`, `aria-*`) and a button that Step 04 interacts with. Safe without thinking about escaping. |
| Receipt (`renderCart`) | template literal → `innerHTML` | Mostly static structure that reads well as HTML. `cartTemplate` is pure, so the whole HTML is tested in Node, including an XSS test. |

### Re-rendering: replace, don't patch

Both views throw away the old content and build the new one completely
(`replaceChildren`, `innerHTML = …`). That is simple and, for a few dozen nodes, fast enough.
The cost shows up elsewhere:

- **Focus and scroll position inside the container are lost**, because the focused element no
  longer exists.
- **Event listeners attached to the old nodes disappear** with them. Step 04 solves this with
  *event delegation*: one listener on the container, which is never replaced.

Frameworks such as React compare old and new trees and patch only the differences (DOM diffing).
For BiteTrack, "re-render the small part that changed" is the right trade-off – and Step 05 makes
sure we re-render only when the data actually changed.

## Common pitfalls

- **`innerHTML +=` in a loop.** Each `+=` serialises the existing content, appends, and re-parses
  everything. Build the full string first (`map(…).join('')`), then assign once.
- **Interpolating arrays.** `` `${items.map(toHtml)}` `` inserts commas between the items. Use
  `.join('')`.
- **`disabled="false"`.** Boolean attributes work by presence. Remove the attribute
  (`removeAttribute('disabled')`) or set the property (`button.disabled = false`).
- **Querying before the element exists.** Classic scripts in `<head>` run before the body is parsed.
  Module scripts are deferred automatically, so `main.js` can query `#menu` directly.
- **Using `innerText` instead of `textContent`.** `innerText` depends on CSS (it skips hidden
  text and triggers layout). For setting text, `textContent` is the predictable choice.
