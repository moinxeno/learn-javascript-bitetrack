# BiteTrack tutorial

Welcome! In this tutorial you build **BiteTrack**, a point-of-sale and inventory app for a food
truck, from an empty folder to a modular browser app – using nothing but JavaScript, HTML, CSS
and one carefully explained build tool.

## How this tutorial is organised

The documentation has two tracks:

| Track | Folder | Use it when … |
|---|---|---|
| **Build** | [`build/`](build/) | … you want to follow along and type the project step by step. |
| **Concepts** | [`concepts/`](concepts/) | … you want to understand *why* something works the way it does. |

Each build guide links to the concepts it relies on. You can read the concepts first, afterwards,
or whenever a question comes up.

## Working with the branches

Every step is a Git branch. To compare your work with the reference or to start at a later step:

```bash
git switch step-01-manual-setup-and-primitives
npm ci
```

`npm ci` installs exactly the versions listed in `package-lock.json`.

## Learning path

| Step | Build guide | Concepts |
|---|---|---|
| 01 | [Manual setup and primitives](build/01-manual-setup-and-primitives.md) | [Dev containers and editor setup](concepts/dev-containers-and-editor-setup.md) · [What does `type: module` do?](concepts/package-json-and-type-module.md) · [ES modules](concepts/es-modules-import-export.md) · [What Vite does under the hood](concepts/what-vite-does-under-the-hood.md) · [Primitives vs. references](concepts/primitives-vs-references.md) · [Money as integer cents](concepts/money-as-integer-cents.md) · [JSDoc as type documentation](concepts/jsdoc-as-type-documentation.md) |
| 02 | [Functional cart engine](build/02-functional-cart-engine.md) | [Array methods: filter, find and reduce](concepts/array-methods-filter-find-reduce.md) · [Immutability and pure functions](concepts/immutability-and-pure-functions.md) · [Testing with the Node test runner](concepts/testing-with-node-test-runner.md) |
| 03 | [DOM manipulation and rendering](build/03-dom-manipulation-and-rendering.md) | [The DOM tree and rendering strategies](concepts/dom-tree-and-rendering-strategies.md) · [CSS custom properties](concepts/css-custom-properties.md) |
| 04 | [Events and delegation](build/04-events-and-delegation.md) | [Why event delegation?](concepts/event-bubbling-and-delegation.md) |
| 05 | [Custom state store](build/05-custom-state-store.md) | [Closures and private state](concepts/closures-and-private-state.md) · [The observer pattern (pub/sub)](concepts/observer-pattern-pub-sub.md) |
| 06 | [Async checkout and storage](build/06-async-checkout-and-storage.md) | [The JavaScript event loop and promises](concepts/event-loop-and-promises.md) · [`async`/`await` and error handling](concepts/async-await-and-error-handling.md) · [Web Storage and serialization](concepts/web-storage-and-serialization.md) |
| – | – | Architecture overview *(coming with `main`)* |

## The ground rule: no magic

- No generators: every file is written by hand.
- No frameworks, no UI libraries, no TypeScript.
- No code omissions: every file in a guide is shown completely.
- One tool, Vite, and you will know what it does.
