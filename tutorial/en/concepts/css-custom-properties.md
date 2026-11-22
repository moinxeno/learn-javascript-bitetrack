# CSS custom properties

> Used in: [Step 03](../build/03-dom-manipulation-and-rendering.md)

## The question

BiteTrack's dark theme is a single block that redefines fourteen values – no component rule
changes. How does that work, and why are custom properties more than "variables for CSS"?

## Mental model

A custom property is a property whose name starts with `--`. You **define** it like any other
property and **read** it with `var()`:

```css
:root {
  --color-brand: #c2410c;          /* define */
}

.button {
  background-color: var(--color-brand);   /* read */
}
```

Three facts explain everything else:

1. **They cascade and inherit.** A custom property follows the normal cascade (specificity, order)
   and is inherited by all descendants. Defined on `:root` (the `<html>` element), it is available
   everywhere. Redefined on `.cart`, it changes only inside the cart.
2. **They are resolved at runtime, in the browser.** `var(--color-brand)` is looked up when the
   element is styled. Change the value – with a media query, a class or JavaScript – and every user
   updates immediately. (Preprocessor variables such as Sass `$brand` are replaced once, at build
   time.)
3. **The value is just text until it is used.** `--card-min-width: 15rem` is stored as-is and only
   checked when `minmax(var(--card-min-width), 1fr)` uses it.

## Minimal example

```css
:root {
  --color-bg: white;
  --color-text: black;
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-bg: black;
    --color-text: white;
  }
}

body {
  background-color: var(--color-bg);
  color: var(--color-text);
}
```

The `body` rule never mentions dark mode. It reads whichever value is active.

### Fallbacks

`var(--name, fallback)` uses the fallback if the property is not defined:

```css
.tag {
  color: var(--tag-color, var(--color-text-muted));
}
```

### Changing tokens from JavaScript

```js
document.documentElement.style.setProperty('--color-brand', 'rebeccapurple');
getComputedStyle(document.documentElement).getPropertyValue('--color-brand'); // "rebeccapurple"
```

Try it in the BiteTrack console: every button turns purple at once.

## How BiteTrack uses it

`src/styles/tokens.css` is the single source of truth for the design:

| Group | Examples | Used by |
|---|---|---|
| Colours | `--color-bg`, `--color-brand`, `--color-success` | every component |
| Typography | `--font-family`, `--font-size-s` … `--font-size-xl` | `base.css`, components |
| Spacing | `--space-1` (0.25rem) … `--space-6` (2rem) | paddings, gaps, margins |
| Shapes | `--radius-s`, `--radius-m`, `--shadow-card` | cards, buttons, cart |
| Layout | `--cart-width`, `--card-min-width` | `layout.css` |

Naming the tokens by **role** (`--color-brand`, `--color-on-brand`) rather than by appearance
(`--orange`) is what makes theming possible: in the dark theme, `--color-on-brand` is a dark colour,
and the name still fits.

The spacing scale is another kind of benefit: with six allowed distances, the layout stays
consistent without anybody remembering pixel values.

## Common pitfalls

- **Custom properties in media query conditions.** `@media (min-width: var(--breakpoint))` does
  **not** work: media queries are evaluated for the whole document, not for an element, so there is
  nothing to inherit from. That is why `layout.css` writes `56rem` literally, with a comment.
- **Names are case-sensitive.** `--Color-Brand` and `--color-brand` are different properties.
- **Invalid values fail late.** `--space-4: 1 rem` (with a space) is stored without complaint and
  only breaks the property that uses it. That property then behaves as if it were `unset` – it
  inherits or takes its initial value – and no error appears anywhere. Inspect the element in the
  developer tools to see the computed value.
- **Forgetting `var()`.** `padding: --space-4;` is simply invalid. You always need `var(--space-4)`.
- **Contrast in both themes.** Every colour pair must be readable in light **and** dark mode. Check
  text colours against their backgrounds (WCAG AA asks for 4.5 : 1 for normal text).
