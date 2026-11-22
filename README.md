# BiteTrack

A hand-built point-of-sale and inventory app for a food truck, written in **vanilla JavaScript**:
no frameworks, no UI libraries, no TypeScript, no scaffolding tools. Every file in this repository
was written by hand and is explained, line by line, in the tutorial.

## Features

- Menu with categories, dietary tags and live stock (sold-out items are disabled).
- Cart with quantity controls, an automatic meal deal and discount codes (`STUDENT10`, `LUNCH2`).
- Receipt with gross prices and the VAT contained in them (7 % food, 19 % drinks), exact to the cent.
- Asynchronous checkout against a mock payment API that sometimes declines.
- Order history and stock that survive a page reload (`localStorage`).
- Keyboard-friendly and screen-reader-aware: focus management, live status messages, light and dark theme.

## Tech stack

| | |
|---|---|
| Language | Modern JavaScript (ES2022, ES modules), documented and type-checked with JSDoc |
| Markup & styles | Semantic HTML5, modern CSS (Grid, Flexbox, custom properties) |
| Dev server & bundler | [Vite](https://vite.dev) 8 – configured by hand, the **only** dependency |
| Tests | Node's built-in test runner (`node:test`, `node:assert`) – 133 tests |
| Runtime | Node.js 26 LTS (minimum 22.12) |
| Environment | Optional Dev Container (`.devcontainer/devcontainer.json`) |

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. Add `?payment=approve` or `?payment=decline` to the URL to force the
outcome of the mock payment.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload on port 5173 |
| `npm test` | All unit tests |
| `npm run test:watch` | Tests, re-run on every save |
| `npm run inspect:menu` | Prints the menu and a sample receipt in the terminal |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serves `dist/` on port 4173 |

## Production build

`npm run build` writes plain static files to `dist/` – one HTML file, one CSS file, one JavaScript
file (about 19 kB, 7 kB gzipped) and the favicon. Upload the folder to any static web host. If the app
does not live at the root of the domain, set `base` in `vite.config.js` (for example
`base: '/bitetrack/'`).

There is no backend: menu, prices, payments and storage all run in the browser. That is fine for
learning, not for real money – see the trade-offs in the
[architecture overview](tutorial/en/concepts/architecture-overview.md#deliberate-trade-offs).

## Project structure

```text
bitetrack/
├── .devcontainer/devcontainer.json   Dev Container: Node 26, ports, editor extensions
├── .vscode/extensions.json           Extension recommendations (all available on Open VSX)
├── index.html                        Page skeleton – Vite's entry point
├── public/favicon.svg                Copied to dist/ unchanged
├── scripts/inspect-menu.js           The same modules, run in Node
├── src/
│   ├── main.js                       Wiring: elements, subscribers, event listeners
│   ├── data/                         Menu and discount rules (frozen data)
│   ├── domain/                       Pure business logic: cart, inventory, pricing, orders, money
│   ├── services/                     Mock payment API, localStorage persistence
│   ├── store/                        Observable store and actions
│   ├── styles/                       Design tokens, base, layout, components
│   └── ui/                           Views, templates, event delegation, focus handling
├── tests/                            One test file per module
└── tutorial/                         The tutorial: en/ (English) and de/ (German)
```

Each layer only imports from the layers below it: `data` ← `domain` ← `store`/`ui` ← `main.js`.
Details: [architecture overview](tutorial/en/concepts/architecture-overview.md).

## Learning path

The project grows in six steps. Each step is a Git branch that builds on the previous one:

| Branch | Topic |
|---|---|
| `step-01-manual-setup-and-primitives` | Manual setup, menu data, primitives vs. references |
| `step-02-functional-cart-engine` | Cart logic with array methods, immutable updates, discounts, VAT |
| `step-03-dom-manipulation-and-rendering` | Rendering with `createElement` and template literals, CSS custom properties |
| `step-04-events-and-delegation` | Event bubbling and event delegation |
| `step-05-custom-state-store` | A pub/sub store in about 25 lines |
| `step-06-async-checkout-and-storage` | Promises, `async`/`await`, `localStorage` |
| `main` | The complete reference project (this branch) |

Start here: **[tutorial/en/README.md](tutorial/en/README.md)**.
Auf Deutsch: **[tutorial/de/README.md](tutorial/de/README.md)**.

## Browser support

Current versions of Chrome, Edge, Firefox and Safari. The app uses ES2022, the `inert` attribute,
`:focus-visible` and `crypto.randomUUID()` (with a fallback outside secure contexts).

## License

MIT (as declared in `package.json`).
