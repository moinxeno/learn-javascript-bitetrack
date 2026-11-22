# Step 05 – Ein eigener State Store

> Branch: `step-05-custom-state-store` (zweigt von `step-04-events-and-delegation` ab)

## Ziel

Am Ende von Step 04 wiederholte `main.js` an vier Stellen dieselben zwei Zeilen: „`cart` ersetzen,
dann `showCart()` aufrufen“. Vergiss die zweite Zeile ein einziges Mal, und der Bildschirm zeigt
einen veralteten Warenkorb. In diesem Step schreibst du einen **Store** in etwa 25 Zeilen, der damit
endgültig Schluss macht:

```text
  Klick ──► Action ──► store.setState ──► Subscriber ──► DOM
```

- **Event-Listener** übersetzen nur DOM-Events in Actions.
- **Actions** berechnen nur den nächsten Zustand aus den reinen Domain-Funktionen.
- **Subscriber** rendern nur – und nur den Teil des Zustands, der sie interessiert.

Im Browser ändert sich nichts Sichtbares. Im Code ändert sich alles: Kein Handler ruft mehr eine
Render-Funktion auf, also kann kein Handler sie vergessen. Und die Actions laufen in Node, also
prüfen 21 neue Tests sie ganz ohne Browser.

## Voraussetzungen

- Step 04 abgeschlossen (oder `git switch step-04-events-and-delegation && npm ci`).
- Lies oder halte geöffnet:
  [Unveränderlichkeit und reine Funktionen](../concepts/immutability-and-pure-functions.md) – der
  Store verlässt sich darauf, dass „ein neues Objekt heißt, dass sich etwas geändert hat“.

## Schritt 1: Den Branch anlegen

```bash
git switch -c step-05-custom-state-store
mkdir -p src/store
```

## Schritt 2: Der Store – `src/store/createStore.js`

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

Zeile für Zeile:

- **`let state = initialState;`** – das einzige `let` im Store. Es ist eine lokale Variable von
  `createStore`, existiert also einmal pro Store, und niemand von außen kommt heran.
- **`const listeners = new Set();`** – ein `Set` statt eines Arrays: Dieselbe Funktion zweimal
  hinzuzufügen hat keine Wirkung, und `delete` ist einfach.
- **`return { getState, setState, subscribe }`** – die drei Funktionen werden *innerhalb* von
  `createStore` erzeugt, behalten also Zugriff auf `state` und `listeners`, nachdem `createStore`
  zurückgekehrt ist. Sie sind **Closures**. Lies
  [Closures und privater Zustand](../concepts/closures-and-private-state.md).
- **`setState(updater)`** nimmt eine *Funktion* entgegen, die den aktuellen Zustand bekommt und den
  nächsten zurückgibt. Der Store verändert nie etwas; er tauscht nur die Referenz aus.
- **`Object.is(nextState, previousState)`** – gibt der Updater dasselbe Objekt zurück, hat sich
  nichts geändert, und niemand wird benachrichtigt. `Object.is` ist `===` mit zwei korrigierten
  Sonderfällen (`NaN` ist gleich `NaN`, `+0` unterscheidet sich von `-0`). Diese eine Prüfung ist der
  Grund, warum alle unsere Domain-Funktionen *dasselbe* Objekt zurückgeben, wenn sich nichts ändert.
- **`listener(state, previousState)`** – Subscriber bekommen beides und können so die Teile
  vergleichen, die sie interessieren.
- **`[...listeners]`** – wir iterieren über eine **Kopie**. Ein Listener kann sich an- oder abmelden,
  während wir benachrichtigen; beim Iterieren über das lebendige `Set` würden dann neu hinzugefügte
  Listener in derselben Runde besucht und entfernte übersprungen. Zwei Tests in Schritt 5 beweisen,
  dass diese Zeile nötig ist.
- **`subscribe` gibt eine Funktion zurück**, die wieder abmeldet – dasselbe Muster wie `delegate()`
  in Step 04.

Das ist das ganze Observer-Pattern. Den Hintergrund liefert
[Das Observer-Pattern (Pub/Sub)](../concepts/observer-pattern-pub-sub.md).

## Schritt 3: Die Actions – `src/store/actions.js`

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

- **`AppState`** hat zwei Teilbereiche: `cart` und `notice`. Die Statusmeldung lebt jetzt ebenfalls
  im Zustand, der ganze Bildschirm ist also eine Funktion des Zustands.
- **Ein `setState` pro Action.** `addOne` ändert Warenkorb *und* Hinweis in einem einzigen Update,
  die Subscriber werden also einmal benachrichtigt, mit einem konsistenten Zustand.
- **Der Updater berechnet alles aus `state`.** Er liest den Store nie von außen und arbeitet daher
  immer mit dem neuesten Zustand.
- **„Derselbe Zustand, wenn sich nichts ändert.“** Jeder Zweig, der nichts ändert, gibt `state` selbst
  zurück: unbekannter Artikel, Menge schon 0, gleicher Rabattcode. `withNotice` macht dasselbe für
  eine unveränderte Meldung – einen ausverkauften Artikel zweimal hintereinander hinzuzufügen
  benachrichtigt nur einmal.
- **`createActions(store, menu)`** gibt ein Objekt aus Funktionen zurück, die sich `store` und `menu`
  merken. Noch eine Closure: `main.js` ruft `actions.addOne('side-fries')` auf, ohne den Store
  herumzureichen.
- **Die Logik ist von `main.js` hierher umgezogen** – die Bestandsprüfung, die Meldungen, die
  Entscheidung, eine Zeile bei Menge 0 zu entfernen. `main.js` wird viel schlanker.

## Schritt 4: Subscriber statt Rendern von Hand – `src/main.js`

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

Vergleiche mit der Version aus Step 04:

| Step 04 | Step 05 |
|---|---|
| `let cart` in `main.js` | Der `store` besitzt den Zustand |
| Handler ändern `cart` **und** rufen `showCart()` auf | Handler rufen eine Action auf, sonst nichts |
| `showCart()` rendert alles neu, auch wenn sich nichts geändert hat | Drei Subscriber, jeder rendert seinen eigenen Teilbereich neu, nur wenn sich dieser geändert hat |
| Bestandsprüfung und Meldungen in den Handlern | In den Actions, in Node getestet |

Worauf du achten solltest:

- **Drei unabhängige Subscriber** – Bon, Badge, Hinweis. Jeder vergleicht seinen Teilbereich:
  `state.cart !== previousState.cart`. Dank Unveränderlichkeit ist dieser Vergleich ein einziges
  `!==`. Das Badge interessiert sich nicht für den Hinweis; der Hinweis nicht für den Warenkorb.
- **Das erste Rendern passiert von Hand.** Subscriber laufen bei *Änderungen*, und beim Start hat sich
  noch nichts geändert.
- **`getState: store.getState`** – wir können die Funktion für sich allein weitergeben, weil sie
  `this` nicht nutzt. Closures machen das sicher; mit Klassenmethoden ginge es kaputt.
- **Actions aus der Konsole aktualisieren den Bildschirm.** In Step 04 konnte die Werkzeugkiste den
  Warenkorb nur lesen. Jetzt funktioniert `bitetrack.actions.addOne('burger-classic')` genau wie ein
  Klick.

## Schritt 5: Tests

`tests/store.test.js` prüft den Store selbst:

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

`tests/actions.test.js` prüft jede Action mit dem echten Store und dem echten Menü – kein DOM, keine
Mocks:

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

Du solltest 89 bestandene Tests sehen.

### Experiment: Warum die Kopie wichtig ist

Ändere in `createStore.js` die Schleife so, dass sie über das lebendige Set iteriert:

```js
      for (const listener of listeners) {
```

Führe `node --test tests/store.test.js` aus. Zwei Tests schlagen fehl:

```text
✖ copes with a listener that unsubscribes another one during notification
  actual:   [ 'first', 'first' ]
  expected: [ 'first', 'second', 'first' ]
✖ does not call a listener that subscribes during notification until the next change
```

Der zweite Listener war angemeldet, als die Änderung passierte, wurde aber aus dem `Set` gelöscht,
bevor die Schleife ihn erreichte – er hat von der Änderung also nie erfahren. Und ein während der
Schleife hinzugefügter Listener wurde in derselben Runde besucht. Stell `[...listeners]` wieder her,
und beide Tests bestehen wieder.

## Schritt 6: Im Browser ausprobieren

```bash
npm run dev
```

Die App verhält sich genau wie in Step 04. Öffne jetzt die Konsole und beobachte den Store bei der
Arbeit:

```js
const unsubscribe = bitetrack.subscribe((state, previous) => {
  console.log({ cartChanged: state.cart !== previous.cart, noticeChanged: state.notice !== previous.notice });
});

bitetrack.actions.addOne('drink-cola');          // { cartChanged: true,  noticeChanged: true }
bitetrack.actions.addOne('side-sweet-potato');   // { cartChanged: false, noticeChanged: true }  (ausverkauft)
bitetrack.actions.addOne('side-sweet-potato');   // keine Ausgabe – gleicher Hinweis, gleicher Zustand
bitetrack.actions.applyDiscountCode('student10');
bitetrack.actions.applyDiscountCode('STUDENT10'); // keine Ausgabe – gleicher Code

unsubscribe();
```

Klick ein paar Buttons, während dein Subscriber aktiv ist: Klicks und Konsolenaufrufe nehmen genau
denselben Weg.

## Checkpoint

```text
bitetrack/
├── src/
│   ├── main.js                (neu geschrieben: Subscriber und Actions)
│   └── store/                 (neu)
│       ├── actions.js
│       └── createStore.js
└── tests/
    ├── actions.test.js        (neu)
    └── store.test.js          (neu)
```

- [ ] Die App funktioniert genau wie nach Step 04, mit Maus und Tastatur.
- [ ] `npm test` meldet 89 bestandene Tests; `npm run build` läuft durch.
- [ ] Kein Event-Handler in `main.js` ruft eine Render-Funktion auf.
- [ ] Du kannst erklären, warum `createStore` `state` ohne Klasse privat halten kann.

```bash
git add .
git commit -m "Step 05: observable store, actions and subscribers"
```

## Weiterlesen

- [Closures und privater Zustand](../concepts/closures-and-private-state.md)
- [Das Observer-Pattern (Pub/Sub)](../concepts/observer-pattern-pub-sub.md)

Weiter: [Step 06 – asynchroner Checkout und lokaler Speicher](06-async-checkout-and-storage.md). Der
Store macht Persistenz fast trivial: ein weiterer Subscriber, der den Zustand speichert.
