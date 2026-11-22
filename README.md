# BiteTrack

A hand-built point-of-sale and inventory app for a food truck, written in **vanilla JavaScript**:
no frameworks, no UI libraries, no TypeScript, no scaffolding tools. Every file in this repository
was written by hand and is explained in the tutorial.

## What you will build

- A menu and a shopping cart with price calculation (discounts, German VAT).
- DOM rendering and interactive components without any library.
- A hand-written publish-subscribe store for state management.
- An asynchronous checkout against a mock payment API (`async`/`await`).
- Local persistence of the order history with the Web Storage API.

## Tech stack

| | |
|---|---|
| Language | Modern JavaScript (ES2022+, ES modules), documented with JSDoc |
| Markup & styles | Semantic HTML5, modern CSS (Grid, Flexbox, custom properties) |
| Dev server & bundler | [Vite](https://vite.dev) – configured by hand, the only dependency |
| Runtime | Node.js 26 LTS (minimum 22.12) |
| Environment | Optional Dev Container (`.devcontainer/devcontainer.json`) |

## Quick start

```bash
npm install
npm test               # run the unit tests (Node's built-in test runner)
npm run inspect:menu   # print the menu and a sample receipt in the terminal
npm run dev            # start the dev server on http://localhost:5173
npm run build          # production build in dist/
npm run preview        # serve dist/ on http://localhost:4173
```

## Learning path

The project grows in six steps. Each step is a Git branch that builds on the previous one:

| Branch | Topic |
|---|---|
| `step-01-manual-setup-and-primitives` | Manual setup, menu data, primitives vs. references |
| `step-02-functional-cart-engine` | Cart logic with array methods, immutable updates, discounts |
| `step-03-dom-manipulation-and-rendering` | Rendering with `createElement` and template literals, CSS custom properties |
| `step-04-events-and-delegation` | Event bubbling and event delegation |
| `step-05-custom-state-store` | A pub/sub store in about 25 lines |
| `step-06-async-checkout-and-storage` | Promises, `async`/`await`, `localStorage` |
| `main` | The complete reference project |

Start here: **[tutorial/en/README.md](tutorial/en/README.md)**.

## License

MIT
