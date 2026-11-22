# BiteTrack tutorial

> 🇩🇪 [Deutsche Version](../de/README.md)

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
or whenever a question comes up. The [architecture overview](concepts/architecture-overview.md)
shows the finished picture – useful both as a preview and as a recap.

## Working with the branches

Every step is a Git branch, and `main` holds the finished project. To start at a later step or to
compare your work with the reference:

```bash
git switch step-03-dom-manipulation-and-rendering
npm ci
```

`npm ci` installs exactly the versions listed in `package-lock.json`.

To see everything one step changed, compare two neighbouring branches:

```bash
git diff step-04-events-and-delegation step-05-custom-state-store -- src
```

## Learning path

| Step | Build guide | Concepts | Tests at the end |
|---|---|---|---|
| 01 | [Manual setup and primitives](build/01-manual-setup-and-primitives.md) | [Dev containers and editor setup](concepts/dev-containers-and-editor-setup.md) · [What does `type: module` do?](concepts/package-json-and-type-module.md) · [ES modules](concepts/es-modules-import-export.md) · [What Vite does under the hood](concepts/what-vite-does-under-the-hood.md) · [Primitives vs. references](concepts/primitives-vs-references.md) · [Money as integer cents](concepts/money-as-integer-cents.md) · [JSDoc as type documentation](concepts/jsdoc-as-type-documentation.md) | – |
| 02 | [Functional cart engine](build/02-functional-cart-engine.md) | [Array methods: filter, find and reduce](concepts/array-methods-filter-find-reduce.md) · [Immutability and pure functions](concepts/immutability-and-pure-functions.md) · [Testing with the Node test runner](concepts/testing-with-node-test-runner.md) | 54 |
| 03 | [DOM manipulation and rendering](build/03-dom-manipulation-and-rendering.md) | [The DOM tree and rendering strategies](concepts/dom-tree-and-rendering-strategies.md) · [CSS custom properties](concepts/css-custom-properties.md) | 64 |
| 04 | [Events and delegation](build/04-events-and-delegation.md) | [Why event delegation?](concepts/event-bubbling-and-delegation.md) | 68 |
| 05 | [Custom state store](build/05-custom-state-store.md) | [Closures and private state](concepts/closures-and-private-state.md) · [The observer pattern (pub/sub)](concepts/observer-pattern-pub-sub.md) | 89 |
| 06 | [Async checkout and storage](build/06-async-checkout-and-storage.md) | [The JavaScript event loop and promises](concepts/event-loop-and-promises.md) · [`async`/`await` and error handling](concepts/async-await-and-error-handling.md) · [Web Storage and serialization](concepts/web-storage-and-serialization.md) | 133 |
| – | – | [Architecture overview](concepts/architecture-overview.md) | – |

## All concept pages

**Tooling and setup**
[Dev containers and editor setup](concepts/dev-containers-and-editor-setup.md) ·
[What does `type: module` do?](concepts/package-json-and-type-module.md) ·
[What Vite does under the hood](concepts/what-vite-does-under-the-hood.md) ·
[JSDoc as type documentation](concepts/jsdoc-as-type-documentation.md) ·
[Testing with the Node test runner](concepts/testing-with-node-test-runner.md)

**The language**
[ES modules](concepts/es-modules-import-export.md) ·
[Primitives vs. references](concepts/primitives-vs-references.md) ·
[Money as integer cents](concepts/money-as-integer-cents.md) ·
[Array methods](concepts/array-methods-filter-find-reduce.md) ·
[Immutability and pure functions](concepts/immutability-and-pure-functions.md) ·
[Closures and private state](concepts/closures-and-private-state.md) ·
[The event loop and promises](concepts/event-loop-and-promises.md) ·
[`async`/`await` and error handling](concepts/async-await-and-error-handling.md)

**The browser**
[The DOM tree and rendering strategies](concepts/dom-tree-and-rendering-strategies.md) ·
[CSS custom properties](concepts/css-custom-properties.md) ·
[Why event delegation?](concepts/event-bubbling-and-delegation.md) ·
[Web Storage and serialization](concepts/web-storage-and-serialization.md)

**Architecture**
[The observer pattern (pub/sub)](concepts/observer-pattern-pub-sub.md) ·
[Architecture overview](concepts/architecture-overview.md)

## The ground rule: no magic

- No generators: every file is written by hand.
- No frameworks, no UI libraries, no TypeScript.
- No code omissions: every file in a guide is shown completely.
- One tool, Vite, and you will know what it does.
