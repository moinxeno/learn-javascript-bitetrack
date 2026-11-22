# Architecture overview

> The capstone of the tutorial. Read it after Step 06, or before you start, to see where the
> journey goes.

## The question

Six steps, about 2,400 lines of JavaScript in `src/`, 650 lines of CSS, 133 tests. How do the
pieces fit together, why are they cut the way they are, and what would change in a bigger app?

## The layers

BiteTrack is organised in layers. **Each layer may only import from the layers below it.**

```mermaid
flowchart TB
  main["src/main.js<br/><i>composition root: wires everything, owns the DOM elements</i>"]
  ui["src/ui/<br/><i>views, templates, delegation, focus</i>"]
  store["src/store/<br/><i>createStore, actions</i>"]
  services["src/services/<br/><i>payment API, persistence</i>"]
  domain["src/domain/<br/><i>pure business logic</i>"]
  data["src/data/<br/><i>menu, discount rules</i>"]

  main --> ui
  main --> store
  main --> services
  main --> domain
  main --> data
  store --> domain
  store --> services
  ui --> domain
  domain --> data
```

These are the **runtime** imports, extracted from the source code. Type-only imports in JSDoc
comments (`@typedef {import('…')}`) also exist across layers – for example the checkout view knows
the *type* `CheckoutState` from `store/actions.js` – but they do not load any code.

| Layer | Contains | Knows about | Never touches | Runs in Node |
|---|---|---|---|---|
| `data/` | `MENU`, `TAX_RATES`, `CATEGORIES`, `MEAL_DEAL`, `DISCOUNT_CODES` | nothing | everything else | yes |
| `domain/` | cart, inventory, pricing, orders, money formatting | data | DOM, storage, time, randomness | yes |
| `services/` | `paymentApi`, `persistence` | (types only) | DOM, store | yes, with injected options / storage |
| `store/` | `createStore`, `actions` | domain, services | DOM | yes |
| `ui/` | views and templates, `delegate`, `renderKeepingFocus` | domain | store, storage | templates yes, DOM functions no |
| `main.js` | wiring: elements, subscribers, event listeners, toolbox | everything | – | no |

### Why this direction?

- **The most stable code sits at the bottom.** A tax rule or the cart logic changes rarely and is
  pure. The UI changes often. Dependencies pointing *down* mean that UI changes never break the
  business logic.
- **Everything below `ui/` is testable without a browser.** 133 tests run in Node in well under a
  second, because the domain, the store and the services do not know the DOM exists.
- **There are no cycles.** Cyclic imports cause half-initialised modules; the layering makes them
  impossible by design.

## One click, end to end

What happens when a customer presses **Pay 15,20 €**:

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant DOM as #checkout (delegated listener)
  participant Actions as store/actions.js
  participant Store as store/createStore.js
  participant Subs as subscribers in main.js
  participant Pay as services/paymentApi.js
  participant LS as services/persistence.js

  User->>DOM: click on button[data-action="pay"]
  DOM->>Actions: checkout()
  Actions->>Store: setState → checkout.status = "processing"
  Store->>Subs: (state, previousState)
  Subs->>Subs: spinner, aria-disabled, inert, notice
  Actions->>Pay: await charge(1520)
  Note over Pay: setTimeout 1.5 s – the page stays responsive
  Pay-->>Actions: receipt (or PaymentDeclinedError)
  Actions->>Store: setState → order, empty cart, new stock, status "idle"
  Store->>Subs: (state, previousState)
  Subs->>Subs: menu (stock), receipt, badge, checkout, history, notice
  Subs->>LS: save({ version: 1, stock, orders })
```

Notice what does **not** happen: the click handler does not render, the action does not touch the
DOM, the payment API does not know about the store, and persistence does not know about payments.
Each piece does one job and talks to its neighbours through plain data.

## The principles, and where you met them

| Principle | Where | Concept page |
|---|---|---|
| Money as integer cents, formatted only for display | `domain/money.js`, every `…Cents` field | [Money as integer cents](./money-as-integer-cents.md) |
| Data as data: menu and discount rules are objects, not code | `data/` | [Primitives vs. references](./primitives-vs-references.md) |
| Pure functions and immutable updates | `domain/`, all updaters | [Immutability and pure functions](./immutability-and-pure-functions.md) |
| "Same object when nothing changes" → cheap change detection | `cart.js`, `actions.js`, `createStore.js` | [Observer pattern](./observer-pattern-pub-sub.md) |
| Safe rendering: text nodes, or escape every value | `ui/dom.js`, all templates | [Rendering strategies](./dom-tree-and-rendering-strategies.md) |
| One listener per container | `ui/delegate.js`, `main.js` | [Event delegation](./event-bubbling-and-delegation.md) |
| Private state through closures | `createStore`, `createActions`, `createPersistence` | [Closures](./closures-and-private-state.md) |
| One-way data flow: event → action → state → subscribers | `main.js` | [Observer pattern](./observer-pattern-pub-sub.md) |
| Lock synchronously before the first `await` | `actions.checkout` | [async/await](./async-await-and-error-handling.md) |
| Inject what is impure (time, randomness, storage) | `paymentApi`, `persistence` | [Testing](./testing-with-node-test-runner.md) |
| Treat stored data as untrusted input | `parsePersistedData` | [Web Storage](./web-storage-and-serialization.md) |
| Accessibility is part of the feature | focus keys, live region, `aria-*`, `inert` | Steps 03–06 |

## Deliberate trade-offs

BiteTrack is a teaching project. Some decisions would change in a production app:

| Here | Why it is fine here | In a larger app |
|---|---|---|
| Containers are re-rendered completely (`innerHTML`, `replaceChildren`) | A few dozen nodes; focus restored with `data-focus-key` | A DOM-diffing library or a framework updates only what changed |
| All state in one store, slices compared by hand in eight subscribers | Easy to follow | Selectors with memoisation, or fine-grained reactivity (signals) |
| A mock payment API | No account, no network, deterministic tests | A real provider SDK, server-side payment intents, webhooks |
| `localStorage` as the only database | One device, a few hundred orders | A backend; `localStorage` at most as an offline cache (IndexedDB for more data) |
| Tests without type checking (no `@types/node`) | Vite stays the only dependency | Add `@types/node`, or switch to TypeScript |
| No linter or formatter | Fewer tools to explain | ESLint and Prettier, run in CI |
| Prices and stock in the client | No backend in this tutorial | The server is the source of truth; the client never decides a price |

## From BiteTrack to frameworks

Everything you built by hand has a counterpart in popular tools. Knowing the hand-made version
makes the tools far less magical:

| BiteTrack | You will meet it as |
|---|---|
| `cartTemplate(totals)` – state in, markup out | Components (React, Vue, Svelte, Lit) |
| `delegate()` on a container | Framework event systems, which delegate internally |
| `createStore` + subscribers | Redux, Zustand, Pinia, signals |
| Actions with updaters | Reducers, store actions |
| `renderKeepingFocus` | Keyed reconciliation (`key` props) |
| `escapeHtml` | Automatic escaping in JSX and templates |
| Injected `paymentApi` / `storage` | Dependency injection, test doubles |

## Where to go from here

- The **exercises** at the end of [Step 06](../build/06-async-checkout-and-storage.md#exercises):
  persist the open cart, sync tabs with the `storage` event, add cash payments.
- **Deploy it.** `npm run build` produces static files in `dist/`; any static web host can serve
  them. If the app lives in a sub-folder (for example `https://example.com/bitetrack/`), set
  `base: '/bitetrack/'` in `vite.config.js`.
- **Add a backend.** Replace `services/paymentApi.js` and `services/persistence.js` with versions
  that talk to a server via `fetch`. Thanks to the layering, nothing in `domain/` or `ui/` changes,
  and `store/actions.js` only gets new services injected.
