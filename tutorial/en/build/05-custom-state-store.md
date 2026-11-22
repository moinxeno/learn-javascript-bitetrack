# Step 05 – A custom state store

> Branch: `step-05-custom-state-store` (starts from `step-04-events-and-delegation`)

## Goal

At the end of Step 04, `main.js` repeated the same two lines in four places: "replace `cart`, then
call `showCart()`". Forget the second line once and the screen shows an outdated cart. In this step
you write a **store** in about 25 lines that ends this for good:

```text
  click ──► action ──► store.setState ──► subscribers ──► DOM
```

- **Event listeners** only translate DOM events into actions.
- **Actions** only compute the next state from the pure domain functions.
- **Subscribers** only render – and only the slice of the state they care about.

Nothing visible changes in the browser. Everything changes in the code: no handler calls a render
function anymore, so no handler can forget it. And the actions run in Node, so 21 new tests check
them without a browser.

## Prerequisites

- Step 04 finished (or `git switch step-04-events-and-delegation && npm ci`).
- Read, or keep open: [Immutability and pure functions](../concepts/immutability-and-pure-functions.md) –
  the store relies on "a new object means something changed".

## Step 1: Create the branch

```bash
git switch -c step-05-custom-state-store
mkdir -p src/store
```

## Step 2: The store – `src/store/createStore.js`

```js
/**
 * A tiny observable store.
 *
 * It holds ONE value (the state), lets you replace it with an updater
 * function, and notifies every subscriber after each change.
 *
 * `state` and `listeners` are local variables of createStore. The returned
 * functions can see them (they are closures), nobody else can: the only way
 * to change the state is setState, so every change notifies the listeners.
 */

/**
 * @template TState
 * @callback Listener
 * @param {TState} state          The new state.
 * @param {TState} previousState  The state before the change.
 * @returns {void}
 */

/**
 * @template TState
 * @typedef {object} Store
 * @property {() => TState} getState
 * @property {(updater: (state: TState) => TState) => void} setState
 * @property {(listener: Listener<TState>) => () => void} subscribe
 */

/**
 * Creates a store.
 *
 * @template TState
 * @param {TState} initialState
 * @returns {Store<TState>}
 */
export function createStore(initialState) {
  let state = initialState;
  /** @type {Set<Listener<TState>>} */
  const listeners = new Set();

  return {
    getState() {
      return state;
    },

    setState(updater) {
      const previousState = state;
      const nextState = updater(previousState);
      if (Object.is(nextState, previousState)) {
        return; // Nothing changed: nobody needs to know.
      }
      state = nextState;
      // Copy first, so listeners that (un)subscribe during the loop cannot disturb it.
      for (const listener of [...listeners]) {
        listener(state, previousState);
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
```

Line by line:

- **`let state = initialState;`** – the only `let` in the store. It is a local variable of
  `createStore`, so it exists once per store and nobody outside can reach it.
- **`const listeners = new Set();`** – a `Set` instead of an array: adding the same function twice
  has no effect, and `delete` is simple.
- **`return { getState, setState, subscribe }`** – the three functions are created *inside*
  `createStore`, so they keep access to `state` and `listeners` after `createStore` has returned.
  They are **closures**. Read [Closures and private state](../concepts/closures-and-private-state.md).
- **`setState(updater)`** takes a *function* that receives the current state and returns the next
  one. The store never mutates anything; it just swaps the reference.
- **`Object.is(nextState, previousState)`** – if the updater returns the same object, nothing
  changed and nobody is notified. `Object.is` is `===` with two corner cases fixed (`NaN` equals
  `NaN`, `+0` differs from `-0`). This one check is why all our domain functions return the *same*
  object when nothing changes.
- **`listener(state, previousState)`** – subscribers get both, so they can compare the parts they
  care about.
- **`[...listeners]`** – we iterate over a **copy**. A listener may subscribe or unsubscribe while
  we are notifying; iterating over the live `Set` would then visit newly added listeners in the same
  round and skip removed ones. Two tests in Step 5 prove this line is needed.
- **`subscribe` returns a function** that unsubscribes – the same pattern as `delegate()` in
  Step 04.

That is the whole observer pattern. Read
[The observer pattern (pub/sub)](../concepts/observer-pattern-pub-sub.md) for the background.

## Step 3: The actions – `src/store/actions.js`

```js
/**
 * Actions: the only places where BiteTrack changes its state.
 *
 * Each action describes one thing a user can do ("add one burger").
 * It calls store.setState with an updater that combines the pure domain
 * functions from src/domain/ into the next state. Actions know nothing
 * about the DOM: subscribers in main.js take care of rendering.
 *
 * Every updater returns the SAME state object when nothing changes,
 * so the store does not notify anybody.
 */
import { addItem, createCart, getQuantity, removeItem, setDiscountCode, setQuantity } from '../domain/cart.js';
import { canAddToCart, findMenuItem } from '../domain/inventory.js';

/** @typedef {import('../domain/cart.js').Cart} Cart */
/** @typedef {import('../data/menu.js').MenuItem} MenuItem */

/**
 * Everything BiteTrack keeps in its store.
 *
 * @typedef {object} AppState
 * @property {Cart} cart
 * @property {string} notice  Short status message for the user ('' = none).
 */

/**
 * @typedef {import('./createStore.js').Store<AppState>} AppStore
 */

/**
 * @typedef {object} Actions
 * @property {(itemId: string) => void} addOne
 * @property {(itemId: string) => void} removeOne
 * @property {(itemId: string) => void} removeLine
 * @property {(code: string) => void} applyDiscountCode
 */

/**
 * The state BiteTrack starts with.
 *
 * @returns {AppState}
 */
export function createInitialState() {
  return { cart: createCart(), notice: '' };
}

/**
 * Returns `state` with a new notice, or `state` itself if the notice is the same.
 *
 * @param {AppState} state
 * @param {string} notice
 * @returns {AppState}
 */
function withNotice(state, notice) {
  return state.notice === notice ? state : { ...state, notice };
}

/**
 * Creates the actions for a store and a menu.
 * The returned functions remember `store` and `menu` (closures).
 *
 * @param {AppStore} store
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Actions}
 */
export function createActions(store, menu) {
  /**
   * The display name of an item, or its id if it is not on the menu.
   *
   * @param {string} itemId
   * @returns {string}
   */
  function nameOf(itemId) {
    return findMenuItem(menu, itemId)?.name ?? itemId;
  }

  return {
    addOne(itemId) {
      store.setState((state) => {
        const item = findMenuItem(menu, itemId);
        if (item === undefined) {
          return state;
        }
        if (!canAddToCart(item, state.cart)) {
          return withNotice(state, `Sorry, only ${item.stock} × ${item.name} available.`);
        }
        const cart = addItem(state.cart, itemId);
        return { ...state, cart, notice: `${item.name} added. ${getQuantity(cart, itemId)} in your order.` };
      });
    },

    removeOne(itemId) {
      store.setState((state) => {
        const quantity = getQuantity(state.cart, itemId);
        if (quantity === 0) {
          return state;
        }
        const cart = setQuantity(state.cart, itemId, quantity - 1);
        return { ...state, cart, notice: `One ${nameOf(itemId)} removed.` };
      });
    },

    removeLine(itemId) {
      store.setState((state) => {
        const cart = removeItem(state.cart, itemId);
        if (cart === state.cart) {
          return state;
        }
        return { ...state, cart, notice: `${nameOf(itemId)} removed from your order.` };
      });
    },

    applyDiscountCode(code) {
      store.setState((state) => {
        const cart = setDiscountCode(state.cart, code);
        if (cart === state.cart) {
          return state;
        }
        return { ...state, cart, notice: cart.discountCode === null ? 'Discount code removed.' : '' };
      });
    },
  };
}
```

- **`AppState`** has two slices: `cart` and `notice`. The status message now lives in the state,
  too, so the whole screen is a function of the state.
- **One `setState` per action.** `addOne` changes cart *and* notice in a single update, so
  subscribers are notified once, with a consistent state.
- **The updater computes everything from `state`.** It never reads the store from outside, so it
  always works with the latest state.
- **"Same state when nothing changes."** Every branch that changes nothing returns `state` itself:
  unknown item, quantity already 0, same discount code. `withNotice` does the same for an unchanged
  message – adding a sold-out item twice in a row notifies only once.
- **`createActions(store, menu)`** returns an object of functions that remember `store` and `menu`.
  Another closure: `main.js` calls `actions.addOne('side-fries')` without passing the store around.
- **The logic moved from `main.js` to here** – the stock check, the messages, the decision to remove
  a line at quantity 0. `main.js` becomes much thinner.

## Step 4: Subscribers instead of manual rendering – `src/main.js`

```js
/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * Module scripts run after the HTML has been parsed, so the containers
 * below already exist when this code runs.
 *
 * Step 05 separates "what happened" from "what the screen shows":
 *
 *   click ──► action ──► store.setState ──► subscribers ──► DOM
 *
 * - Event listeners only call actions (src/store/actions.js).
 * - Actions only change the state in the store.
 * - Subscribers only render, and only the part of the state they care about.
 *
 * No handler calls a render function anymore, so no handler can forget it.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { countItems } from './domain/cart.js';
import { getAvailableItems, getMaxedOutItemIds } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { calculateTotals } from './domain/pricing.js';
import { createActions, createInitialState } from './store/actions.js';
import { createStore } from './store/createStore.js';
import { renderCart, renderCartCount } from './ui/cartView.js';
import { delegate } from './ui/delegate.js';
import { renderKeepingFocus } from './ui/dom.js';
import { renderMenu } from './ui/menuView.js';

/** @typedef {import('./domain/cart.js').Cart} Cart */

/**
 * Finds an element by CSS selector and fails loudly if it is missing,
 * instead of failing later with "Cannot read properties of null".
 *
 * @param {string} selector
 * @returns {HTMLElement}
 */
function requireElement(selector) {
  const element = document.querySelector(selector);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`BiteTrack: element ${selector} is missing in index.html`);
  }
  return element;
}

const menuContainer = requireElement('#menu');
const cartContainer = requireElement('#cart');
const cartHeading = requireElement('#cart-heading');
const cartCountElement = requireElement('#cart-count');
const noticeElement = requireElement('#notice');
const discountForm = requireElement('#discount-form');
if (!(discountForm instanceof HTMLFormElement)) {
  throw new Error('BiteTrack: #discount-form must be a <form>');
}

// --- State ------------------------------------------------------------------

const store = createStore(createInitialState());
const actions = createActions(store, MENU);

// --- Render functions: state in, DOM out ------------------------------------

/**
 * @param {Cart} cart
 * @returns {void}
 */
function renderReceipt(cart) {
  const totals = calculateTotals(cart, MENU);
  const maxedOutItemIds = getMaxedOutItemIds(cart, MENU);
  renderKeepingFocus(
    cartContainer,
    () => renderCart(cartContainer, totals, cart.discountCode, maxedOutItemIds),
    cartHeading,
  );
}

/**
 * @param {Cart} cart
 * @returns {void}
 */
function renderBadge(cart) {
  renderCartCount(cartCountElement, countItems(cart));
}

/**
 * @param {string} notice
 * @returns {void}
 */
function renderNotice(notice) {
  noticeElement.textContent = notice;
}

// --- Subscribers: each one watches its own slice of the state ---------------

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart) {
    renderReceipt(state.cart);
  }
});

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart) {
    renderBadge(state.cart);
  }
});

store.subscribe((state, previousState) => {
  if (state.notice !== previousState.notice) {
    renderNotice(state.notice);
  }
});

// --- Events: translate DOM events into actions ------------------------------

delegate(menuContainer, 'click', 'button[data-action="add"]', (_event, button) => {
  const { itemId } = button.dataset;
  if (itemId !== undefined) {
    actions.addOne(itemId);
  }
});

delegate(cartContainer, 'click', 'button[data-action]', (_event, button) => {
  const { action, itemId } = button.dataset;
  if (itemId === undefined) {
    return;
  }
  if (action === 'increase') {
    actions.addOne(itemId);
  } else if (action === 'decrease') {
    actions.removeOne(itemId);
  } else if (action === 'remove') {
    actions.removeLine(itemId);
  }
});

discountForm.addEventListener('submit', (event) => {
  // Without this, the browser would send the form and reload the page.
  event.preventDefault();
  actions.applyDiscountCode(String(new FormData(discountForm).get('code') ?? ''));
});

// --- Initial render ---------------------------------------------------------
// Subscribers only run on CHANGES, so the first render is done by hand.

renderMenu(menuContainer, MENU, CATEGORIES);
const initialState = store.getState();
renderReceipt(initialState.cart);
renderBadge(initialState.cart);
renderNotice(initialState.notice);

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories rendered.`);

/*
 * Variables in a module are private to that module. They do NOT end up on
 * `window`, so typing `MENU` in the browser console gives a ReferenceError.
 * For learning purposes only, we deliberately put a read-only "toolbox"
 * on the global object so you can experiment in the console.
 * Object.assign is used because plain `window.bitetrack = ...` would be
 * flagged by the editor's type checker (window has no such property).
 * Calling the actions from the console updates the screen, because the
 * subscribers do the rendering – try it!
 */
Object.assign(globalThis, {
  bitetrack: Object.freeze({
    MENU,
    CATEGORIES,
    TAX_RATES,
    formatCents,
    getAvailableItems,
    calculateTotals,
    getState: store.getState,
    subscribe: store.subscribe,
    actions,
  }),
});

console.info("Try it: bitetrack.subscribe(console.log); bitetrack.actions.addOne('burger-classic')");
```

Compare it with the Step 04 version:

| Step 04 | Step 05 |
|---|---|
| `let cart` in `main.js` | `store` owns the state |
| Handlers change `cart` **and** call `showCart()` | Handlers call one action, nothing else |
| `showCart()` re-renders everything, even when nothing changed | Three subscribers, each re-renders its own slice, only when that slice changed |
| Stock check and messages inside handlers | Inside actions, tested in Node |

Things to notice:

- **Three independent subscribers** – receipt, badge, notice. Each compares its slice:
  `state.cart !== previousState.cart`. Thanks to immutability, that comparison is a single `!==`.
  The badge does not care about the notice; the notice does not care about the cart.
- **The initial render is done by hand.** Subscribers run on *changes*, and at startup nothing has
  changed yet.
- **`getState: store.getState`** – we can pass the function on its own because it does not use
  `this`. Closures make this safe; with class methods it would break.
- **Calling actions from the console updates the screen.** In Step 04 the toolbox could only read
  the cart. Now `bitetrack.actions.addOne('burger-classic')` works exactly like a click.

## Step 5: Tests

`tests/store.test.js` checks the store itself:

```js
/**
 * Tests for src/store/createStore.js.
 *
 * Listeners are plain functions that record their calls in an array,
 * so we can check exactly when and with what they were called.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createStore } from '../src/store/createStore.js';

describe('createStore', () => {
  it('returns the initial state', () => {
    const store = createStore({ count: 0 });
    assert.deepEqual(store.getState(), { count: 0 });
  });

  it('replaces the state with the result of the updater', () => {
    const store = createStore({ count: 0 });
    store.setState((state) => ({ count: state.count + 1 }));
    assert.deepEqual(store.getState(), { count: 1 });
  });

  it('calls every listener with the new and the previous state', () => {
    const store = createStore({ count: 0 });
    /** @type {Array<[unknown, unknown]>} */
    const calls = [];
    store.subscribe((state, previousState) => calls.push([state, previousState]));

    store.setState(() => ({ count: 5 }));

    assert.deepEqual(calls, [[{ count: 5 }, { count: 0 }]]);
  });

  it('lets listeners read the NEW state with getState', () => {
    const store = createStore({ count: 0 });
    /** @type {Array<number>} */
    const seen = [];
    store.subscribe(() => seen.push(store.getState().count));
    store.setState(() => ({ count: 1 }));
    assert.deepEqual(seen, [1]);
  });

  it('does not notify anybody when the updater returns the same state', () => {
    const store = createStore({ count: 0 });
    let calls = 0;
    store.subscribe(() => {
      calls += 1;
    });

    store.setState((state) => state);

    assert.equal(calls, 0);
  });

  it('notifies listeners in the order they subscribed', () => {
    const store = createStore(0);
    /** @type {Array<string>} */
    const order = [];
    store.subscribe(() => order.push('first'));
    store.subscribe(() => order.push('second'));
    store.setState((n) => n + 1);
    assert.deepEqual(order, ['first', 'second']);
  });

  it('stops notifying a listener after it unsubscribed', () => {
    const store = createStore(0);
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });

    store.setState((n) => n + 1);
    unsubscribe();
    store.setState((n) => n + 1);

    assert.equal(calls, 1);
  });

  it('copes with a listener that unsubscribes another one during notification', () => {
    const store = createStore(0);
    /** @type {Array<string>} */
    const order = [];
    /** @type {() => void} */
    let unsubscribeSecond = () => {};
    store.subscribe(() => {
      order.push('first');
      unsubscribeSecond();
    });
    unsubscribeSecond = store.subscribe(() => order.push('second'));

    store.setState((n) => n + 1); // both were subscribed when the change happened
    store.setState((n) => n + 1); // now only the first one is left

    assert.deepEqual(order, ['first', 'second', 'first']);
  });

  it('does not call a listener that subscribes during notification until the next change', () => {
    const store = createStore(0);
    /** @type {Array<string>} */
    const order = [];
    const unsubscribe = store.subscribe(() => {
      order.push('outer');
      unsubscribe();
      store.subscribe(() => order.push('inner'));
    });

    store.setState((n) => n + 1);
    assert.deepEqual(order, ['outer']);

    store.setState((n) => n + 1);
    assert.deepEqual(order, ['outer', 'inner']);
  });

  it('keeps the state private', () => {
    const store = createStore({ count: 0 });
    assert.deepEqual(Object.keys(store).sort(), ['getState', 'setState', 'subscribe']);
  });
});
```

`tests/actions.test.js` checks every action with the real store and menu – no DOM, no mocks:

```js
/**
 * Tests for src/store/actions.js.
 *
 * Actions need a store and a menu, but no DOM. We use the real store and
 * the real menu, and observe the state changes through a subscriber.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { getQuantity } from '../src/domain/cart.js';
import { createActions, createInitialState } from '../src/store/actions.js';
import { createStore } from '../src/store/createStore.js';

/**
 * A fresh store, its actions, and a counter of notifications.
 */
function setup() {
  const store = createStore(createInitialState());
  const actions = createActions(store, MENU);
  const notifications = { count: 0 };
  store.subscribe(() => {
    notifications.count += 1;
  });
  return { store, actions, notifications };
}

describe('createInitialState', () => {
  it('starts with an empty cart and no notice', () => {
    assert.deepEqual(createInitialState(), { cart: { lines: [], discountCode: null }, notice: '' });
  });
});

describe('addOne', () => {
  it('adds the item and announces it in one state change', () => {
    const { store, actions, notifications } = setup();
    actions.addOne('side-fries');
    assert.equal(getQuantity(store.getState().cart, 'side-fries'), 1);
    assert.equal(store.getState().notice, 'Hand-Cut Fries added. 1 in your order.');
    assert.equal(notifications.count, 1);
  });

  it('refuses to sell more than the stock and says why', () => {
    const { store, actions } = setup();
    for (let i = 0; i < 13; i += 1) {
      actions.addOne('dessert-brownie'); // 12 in stock
    }
    assert.equal(getQuantity(store.getState().cart, 'dessert-brownie'), 12);
    assert.equal(store.getState().notice, 'Sorry, only 12 × Salted Caramel Brownie available.');
  });

  it('does not notify for a sold-out item twice in a row', () => {
    const { actions, notifications } = setup();
    actions.addOne('side-sweet-potato'); // sold out: notice changes
    actions.addOne('side-sweet-potato'); // same notice again: no change
    assert.equal(notifications.count, 1);
  });

  it('ignores unknown items without notifying', () => {
    const { store, actions, notifications } = setup();
    const before = store.getState();
    actions.addOne('pizza');
    assert.equal(store.getState(), before);
    assert.equal(notifications.count, 0);
  });
});

describe('removeOne and removeLine', () => {
  it('decreases the quantity and removes the line at zero', () => {
    const { store, actions } = setup();
    actions.addOne('drink-cola');
    actions.addOne('drink-cola');
    actions.removeOne('drink-cola');
    assert.equal(getQuantity(store.getState().cart, 'drink-cola'), 1);
    actions.removeOne('drink-cola');
    assert.equal(store.getState().cart.lines.length, 0);
    assert.equal(store.getState().notice, 'One Cola 0.33 l removed.');
  });

  it('removes a whole line', () => {
    const { store, actions } = setup();
    actions.addOne('drink-water');
    actions.addOne('drink-water');
    actions.removeLine('drink-water');
    assert.equal(store.getState().cart.lines.length, 0);
    assert.equal(store.getState().notice, 'Sparkling Water 0.5 l removed from your order.');
  });

  it('does nothing for items that are not in the cart', () => {
    const { actions, notifications } = setup();
    actions.removeOne('drink-water');
    actions.removeLine('drink-water');
    assert.equal(notifications.count, 0);
  });
});

describe('applyDiscountCode', () => {
  it('stores the normalised code', () => {
    const { store, actions } = setup();
    actions.applyDiscountCode(' student10 ');
    assert.equal(store.getState().cart.discountCode, 'STUDENT10');
  });

  it('does not notify when the same code is applied again', () => {
    const { actions, notifications } = setup();
    actions.applyDiscountCode('LUNCH2');
    actions.applyDiscountCode('lunch2');
    assert.equal(notifications.count, 1);
  });

  it('announces the removal of a code', () => {
    const { store, actions } = setup();
    actions.applyDiscountCode('LUNCH2');
    actions.applyDiscountCode('');
    assert.equal(store.getState().cart.discountCode, null);
    assert.equal(store.getState().notice, 'Discount code removed.');
  });
});
```

```bash
npm test
```

You should see 89 passing tests.

### Experiment: why the copy matters

In `createStore.js`, change the loop to iterate over the live set:

```js
      for (const listener of listeners) {
```

Run `node --test tests/store.test.js`. Two tests fail:

```text
✖ copes with a listener that unsubscribes another one during notification
  actual:   [ 'first', 'first' ]
  expected: [ 'first', 'second', 'first' ]
✖ does not call a listener that subscribes during notification until the next change
```

The second listener was subscribed when the change happened, but was deleted from the `Set` before
the loop reached it, so it never heard about the change. And a listener added during the loop was
visited in the same round. Restore `[...listeners]` and both pass again.

## Step 6: Try it in the browser

```bash
npm run dev
```

The app behaves exactly as in Step 04. Now open the console and watch the store at work:

```js
const unsubscribe = bitetrack.subscribe((state, previous) => {
  console.log({ cartChanged: state.cart !== previous.cart, noticeChanged: state.notice !== previous.notice });
});

bitetrack.actions.addOne('drink-cola');          // { cartChanged: true,  noticeChanged: true }
bitetrack.actions.addOne('side-sweet-potato');   // { cartChanged: false, noticeChanged: true }  (sold out)
bitetrack.actions.addOne('side-sweet-potato');   // nothing logged – same notice, same state
bitetrack.actions.applyDiscountCode('student10');
bitetrack.actions.applyDiscountCode('STUDENT10'); // nothing logged – same code

unsubscribe();
```

Click some buttons while your subscriber is active: clicks and console calls go through the very
same path.

## Checkpoint

```text
bitetrack/
├── src/
│   ├── main.js                (rewritten: subscribers and actions)
│   └── store/                 (new)
│       ├── actions.js
│       └── createStore.js
└── tests/
    ├── actions.test.js        (new)
    └── store.test.js          (new)
```

- [ ] The app works exactly as after Step 04, with mouse and keyboard.
- [ ] `npm test` reports 89 passing tests; `npm run build` succeeds.
- [ ] No event handler in `main.js` calls a render function.
- [ ] You can explain why `createStore` can keep `state` private without a class.

```bash
git add .
git commit -m "Step 05: observable store, actions and subscribers"
```

## Further reading

- [Closures and private state](../concepts/closures-and-private-state.md)
- [The observer pattern (pub/sub)](../concepts/observer-pattern-pub-sub.md)

Next: [Step 06 – async checkout and local storage](06-async-checkout-and-storage.md). The store will make persistence almost trivial:
one more subscriber that saves the state.
