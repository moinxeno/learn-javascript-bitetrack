# The observer pattern (pub/sub)

> Used in: [Step 05](../build/05-custom-state-store.md) · Continued in Step 06 (persistence)

## The question

In Step 04, every event handler had to know which parts of the screen to update. Adding a new view
meant editing every handler. How can the code that *changes* data stay ignorant of the code that
*shows* data?

## Mental model

The observer pattern splits the work into two roles:

- the **subject** (our store) holds data and keeps a list of interested parties,
- **observers** (our subscribers) register a function and get called when the data changes.

```mermaid
sequenceDiagram
  participant Button as Click handler
  participant Actions
  participant Store
  participant Receipt as Receipt subscriber
  participant Badge as Badge subscriber
  participant Notice as Notice subscriber
  Button->>Actions: addOne('side-fries')
  Actions->>Store: setState(updater)
  Store->>Store: next = updater(state)<br/>next !== state?
  Store->>Receipt: (state, previousState)
  Store->>Badge: (state, previousState)
  Store->>Notice: (state, previousState)
  Receipt->>Receipt: cart changed → render
  Badge->>Badge: cart changed → render
  Notice->>Notice: notice changed → render
```

The subject does not know what its observers do. The observers do not know who changed the data.
New observers can be added without touching anything else – Step 06 adds one that saves the order
history.

### Observer or publish-subscribe?

The names are often used interchangeably. Strictly speaking:

- **Observer**: subscribers register *directly* with the subject. That is BiteTrack's store.
- **Publish-subscribe**: publishers and subscribers do not know each other at all; a **broker**
  (an "event bus") routes messages by **topic** (`bus.publish('cart:changed', …)`).

Our store is the simpler observer form with a single "topic": *the state changed*. Subscribers
decide themselves which part interests them.

## Minimal example

```js
function createSubject(value) {
  const observers = new Set();
  return {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      for (const observer of [...observers]) observer(value);
    },
    subscribe(observer) {
      observers.add(observer);
      return () => observers.delete(observer);
    },
  };
}

const temperature = createSubject(20);
const stop = temperature.subscribe((celsius) => console.log(`now ${celsius} °C`));
temperature.set(22);   // "now 22 °C"
temperature.set(22);   // nothing – unchanged
stop();
temperature.set(25);   // nothing – unsubscribed
```

## Design decisions in BiteTrack's store

| Decision | Alternative | Why we chose it |
|---|---|---|
| **One state object**, replaced as a whole | One subject per value | One source of truth; actions can change cart and notice in a single, consistent update. |
| **Push** `(state, previousState)` to listeners | Listeners call `getState()` (pull) | Subscribers can compare slices without keeping their own copy of the old state. |
| **Updater functions** `setState((state) => next)` | `setState(nextState)` | The updater always sees the latest state and encourages pure functions. |
| **Change detection with `Object.is`** | Deep comparison | Free, thanks to immutable updates: a new object means a change. |
| **Synchronous** notification | Batching in a microtask or animation frame | Simple and predictable: after `setState` returns, the screen is up to date. |
| **Slice checks in subscribers** (`state.cart !== previousState.cart`) | Selectors with memoisation | Enough for three subscribers; easy to read. |

Libraries such as Redux, Zustand or the "signals" in several frameworks are refinements of exactly
these ideas.

## How BiteTrack uses it

- `src/store/createStore.js` – the subject: `getState`, `setState`, `subscribe`.
- `src/store/actions.js` – the only code that calls `setState`.
- `src/main.js` – three subscribers (receipt, badge, notice); event listeners only call actions.
- The browser console toolbox exposes `subscribe`, so you can attach your own observer and watch
  every change.

## Common pitfalls

- **Forgetting to unsubscribe.** A subscriber of a long-lived store keeps itself (and everything it
  references) alive. Keep the returned function and call it when a view disappears.
- **Mutating the state.** `state.cart.lines.push(…)` followed by `setState((s) => s)` changes the
  data but notifies nobody, because the reference did not change. Always create new objects.
- **Calling `setState` inside a subscriber.** That triggers a nested notification round while the
  first one is still running. It works with our store, but it is easy to build an endless loop.
  Compute everything the action needs in the action's updater instead.
- **Modifying the listener set while notifying.** Our store iterates over a copy
  (`[...listeners]`); without it, listeners added during notification would run in the same round
  and removed ones could be skipped. The tests in `tests/store.test.js` cover both cases.
- **One throwing listener stops the rest.** If a subscriber throws, the loop ends and later
  subscribers miss the change. Keep subscribers small and free of surprises; a production store
  might wrap each call in `try…catch`.
- **Too many notifications.** Several `setState` calls for one user action cause several render
  rounds with in-between states. Combine them into one updater – as every BiteTrack action does.
