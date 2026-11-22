# Closures and private state

> Used in: [Step 05](../build/05-custom-state-store.md) · Already present in Steps 01–04

## The question

`createStore` has finished running long ago, yet `getState()` still returns the current state –
and there is no way to reach that state except through the three returned functions. Where does
the state live, and why can nobody else touch it?

## Mental model

A function in JavaScript is not just code. When it is created, it keeps a link to the
**scope** it was created in – the variables that were visible at that place. That combination of
function and remembered scope is a **closure**.

```text
createStore(initialState) is called
│
├── scope of this call:  state = {…}   listeners = Set{}
│        ▲          ▲          ▲
│        │          │          │
├── getState ───────┘          │      each returned function keeps a link
├── setState ──────────────────┤      to the SAME scope
└── subscribe ─────────────────┘

createStore returns { getState, setState, subscribe } – the scope stays alive,
because the functions still reference it.
```

Two consequences:

1. **The variables live as long as a function that uses them.** The scope is not thrown away when
   `createStore` returns.
2. **Only those functions can see them.** There is no syntax to read `state` from outside. It is
   private – not by convention, but by the rules of the language.

Each **call** creates a new scope. Two stores have two separate `state` variables.

## Minimal example

```js
function createCounter() {
  let count = 0;                 // private
  return {
    increment() {
      count += 1;
      return count;
    },
    current() {
      return count;
    },
  };
}

const a = createCounter();
const b = createCounter();
a.increment();
a.increment();
b.increment();
a.current();   // 2
b.current();   // 1 – separate scope
a.count;       // undefined – not reachable
```

### Closures vs. classes with private fields

Modern JavaScript also has truly private class fields:

```js
class Counter {
  #count = 0;
  increment() {
    this.#count += 1;
  }
}
```

Both work. BiteTrack uses factory functions with closures because:

- there is no `this`, so methods can be passed around freely: `getState: store.getState` in
  `main.js` works; a class method that uses `this` would lose its object when detached;
- there is no `new`, no inheritance, nothing to forget;
- the whole store fits in one small function that reads from top to bottom.

## How BiteTrack uses it

Closures have been in the project since the first step – Step 05 just makes them the main tool:

| Where | What is remembered |
|---|---|
| `src/domain/money.js` (Step 01) | `formatCents` uses `euroFormatter`, a module-level constant – modules are scopes, too. |
| `delegate()` (Step 04) | The inner `listener` remembers `selector` and `handler`; the returned cleanup function remembers `listener`. |
| `getCart: () => cart` (Step 04) | The arrow function reads the **current** value of `cart` every time it is called. |
| `createStore()` (Step 05) | `state` and `listeners`. |
| `createActions(store, menu)` (Step 05) | `store` and `menu`, so `actions.addOne(id)` needs only the id. |
| Updaters in actions | `store.setState((state) => addItem(state.cart, itemId))` – the updater remembers `itemId`. |

## Common pitfalls

- **Capturing a value instead of a variable.** A closure remembers the *variable*, not the value
  at creation time. That is why `getCart: () => cart` in Step 04 always returned the current cart,
  while `cart: cart` would have stored the empty startup cart forever.
- **Stale values in long-lived closures.** The reverse problem: if you copy a value into a local
  `const` and keep using it in a callback later, you see the old value. Read from the source
  (`store.getState()`) when the callback runs.
- **`var` in loops.** `for (var i = 0; i < 3; i++) setTimeout(() => console.log(i));` prints
  `3 3 3`, because there is one `i` for the whole loop. `let` creates a new binding per iteration
  and prints `0 1 2`.
- **Accidental memory retention.** Everything a closure references stays in memory as long as the
  closure does. A subscriber that is never unsubscribed keeps its whole scope alive. Keep the
  function `subscribe` returns, and call it when the subscriber is no longer needed.
- **"Private" is not "immutable".** `getState()` returns the real state object. Callers could
  mutate it – they just should not. Our convention of immutable updates (and frozen test inputs)
  covers that.
