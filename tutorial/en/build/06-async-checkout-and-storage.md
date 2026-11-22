# Step 06 – Async checkout and storage

> Branch: `step-06-async-checkout-and-storage` (starts from `step-05-custom-state-store`)

## Goal

BiteTrack becomes a real point of sale. By the end of this step:

- a **Pay** button charges the order through a mock payment API that takes 1.5 seconds and declines
  about one payment in five,
- while the payment is processing, a spinner turns and the menu and cart are locked,
- a successful payment becomes an **order** in the history, empties the cart and **deducts the stock**,
- a declined payment keeps the cart and shows the error,
- order history and stock **survive a page reload** thanks to `localStorage`,
- **Start a new day** refills the stock and clears the history.

You will learn how promises, `setTimeout` and `async`/`await` work together, how to handle expected
and unexpected errors, and how to store data safely in the browser.

## Prerequisites

- Step 05 finished (or `git switch step-05-custom-state-store && npm ci`).
- Read alongside this step:
  [The event loop and promises](../concepts/event-loop-and-promises.md),
  [async/await and error handling](../concepts/async-await-and-error-handling.md),
  [Web Storage and serialization](../concepts/web-storage-and-serialization.md).

## The plan

```mermaid
flowchart LR
  pay["Click on Pay"] --> checkout["actions.checkout()"]
  checkout -->|"lock: status = processing"| store[(store)]
  checkout -->|"await"| api["paymentApi.charge()<br/>1.5 s, may decline"]
  api -->|"receipt"| order["createOrder + deductStock"]
  api -->|"PaymentDeclinedError"| failed["status = failed"]
  order --> store
  failed --> store
  store --> ui["subscribers:<br/>menu, cart, checkout, history"]
  store --> save["subscriber:<br/>persistence.save()"]
  save --> ls[("localStorage")]
  ls -->|"at startup"| load["persistence.load()"] --> store
```

New state slices: `stock`, `orders` and `checkout`. Everything else follows the Step 05 pattern:
actions change the state, subscribers render – and one more subscriber saves.

## Step 1: Create the branch

```bash
git switch -c step-06-async-checkout-and-storage
mkdir -p src/services
```

## Step 2: Orders and stock – `src/domain/orders.js`

```js
/**
 * Orders and stock after checkout.
 *
 * Pure functions, like everything in src/domain/:
 * - the current stock is a plain object { itemId: unitsLeft },
 * - a paid order is a frozen-in-time snapshot of the receipt,
 * - paying an order produces a NEW stock object.
 */

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('./pricing.js').Totals} Totals */

/**
 * Units left per item id.
 *
 * @typedef {Record<string, number>} Stock
 */

/**
 * One line of a paid order. Name and price are copied, not referenced:
 * if the menu changes tomorrow, yesterday's orders must not change.
 *
 * @typedef {object} OrderLine
 * @property {string} itemId
 * @property {string} name
 * @property {number} quantity
 * @property {number} lineTotalCents
 */

/**
 * @typedef {object} Order
 * @property {string} id              Transaction id from the payment provider.
 * @property {string} paidAt          ISO 8601 timestamp, e.g. "2026-11-22T18:05:00.000Z".
 * @property {Array<OrderLine>} lines
 * @property {number} itemCount
 * @property {number} subtotalCents
 * @property {number} discountCents
 * @property {number} totalCents
 */

/**
 * @typedef {object} OrderSummary
 * @property {number} orderCount
 * @property {number} itemCount
 * @property {number} revenueCents
 */

/**
 * The stock at the start of a day, taken from the menu data.
 *
 * @example
 * createInitialStock(MENU); // { 'burger-classic': 40, 'burger-halloumi': 25, … }
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @returns {Stock}
 */
export function createInitialStock(menu) {
  return Object.fromEntries(menu.map((item) => [item.id, item.stock]));
}

/**
 * Returns the menu with the current stock filled in.
 * Items without an entry in `stock` keep their menu stock.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {Readonly<Stock>} stock
 * @returns {Array<MenuItem>}
 */
export function applyStock(menu, stock) {
  return menu.map((item) => ({ ...item, stock: stock[item.id] ?? item.stock }));
}

/**
 * Turns the totals that were charged into an order snapshot.
 *
 * @param {Totals} totals
 * @param {{ transactionId: string, paidAt: string }} payment
 * @returns {Order}
 */
export function createOrder(totals, payment) {
  return {
    id: payment.transactionId,
    paidAt: payment.paidAt,
    lines: totals.lines.map(({ itemId, name, quantity, lineTotalCents }) => ({
      itemId,
      name,
      quantity,
      lineTotalCents,
    })),
    itemCount: totals.itemCount,
    subtotalCents: totals.subtotalCents,
    discountCents: totals.discountCents,
    totalCents: totals.totalCents,
  };
}

/**
 * Subtracts the sold units of an order from the stock.
 *
 * @param {Readonly<Stock>} stock
 * @param {Order} order
 * @returns {Stock} A new stock object. Never below 0.
 */
export function deductStock(stock, order) {
  return order.lines.reduce(
    (nextStock, line) => ({
      ...nextStock,
      [line.itemId]: Math.max(0, (nextStock[line.itemId] ?? 0) - line.quantity),
    }),
    { ...stock },
  );
}

/**
 * Key figures for the order history.
 *
 * @param {ReadonlyArray<Order>} orders
 * @returns {OrderSummary}
 */
export function summarizeOrders(orders) {
  return {
    orderCount: orders.length,
    itemCount: orders.reduce((sum, order) => sum + order.itemCount, 0),
    revenueCents: orders.reduce((sum, order) => sum + order.totalCents, 0),
  };
}
```

- **`Stock`** is a plain object `{ itemId: unitsLeft }`. Plain objects survive JSON unchanged (a
  `Map` would not, see [Web Storage and serialization](../concepts/web-storage-and-serialization.md)).
- **`createInitialStock`** uses `Object.fromEntries`, the reverse of `Object.entries`: an array of
  `[key, value]` pairs becomes an object.
- **`applyStock`** returns *new* item objects with the current stock. The frozen `MENU` is never
  touched; all existing functions (`canAddToCart`, `renderMenu`, …) simply receive the updated items.
- **`createOrder`** copies name, quantity and amount of every line. An order is a **snapshot**: if
  a price changes tomorrow, yesterday's revenue must stay the same.
- **`deductStock`** is a `reduce` over the order lines that starts with a copy of the stock.

## Step 3: The mock payment API – `src/services/paymentApi.js`

```js
/**
 * A mock payment provider.
 *
 * A real card terminal or payment API answers after a network round trip
 * and sometimes says "no". This mock does the same: it waits a little
 * (setTimeout wrapped in a Promise) and declines some payments at random.
 *
 * Everything that makes the mock unpredictable – the delay, the randomness,
 * the clock and the id generator – is passed in as an option. The browser
 * uses the defaults; the tests pass fixed values and get the same result
 * every time.
 */

/**
 * What a successful payment returns.
 *
 * @typedef {object} PaymentReceipt
 * @property {string} transactionId  e.g. "TX-3F9A1C2B"
 * @property {number} amountCents
 * @property {string} paidAt         ISO 8601 timestamp.
 */

/**
 * @typedef {object} PaymentApiOptions
 * @property {number} [delayMs=1500]        How long a payment takes.
 * @property {number} [declineRate=0.2]     Share of declined payments, 0 … 1.
 * @property {() => number} [random]        Returns a number in [0, 1); default Math.random.
 * @property {() => Date} [now]             Returns the current time; default new Date().
 * @property {() => string} [createId]      Returns a unique transaction id.
 */

/**
 * @typedef {object} PaymentApi
 * @property {(amountCents: number) => Promise<PaymentReceipt>} charge
 */

/**
 * Thrown when the (pretend) bank declines the payment.
 * A class of its own lets callers tell it apart from programming errors
 * with `error instanceof PaymentDeclinedError`.
 */
export class PaymentDeclinedError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = 'PaymentDeclinedError';
  }
}

/**
 * Returns a Promise that fulfils after `ms` milliseconds.
 *
 * This is the classic way to turn a callback API (setTimeout) into a Promise:
 * the executor function receives `resolve` and calls it when the time is up.
 *
 * @param {number} ms
 * @returns {Promise<void>}
 */
export function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Creates a short, readable transaction id like "TX-3F9A1C2B".
 *
 * crypto.randomUUID() only exists in "secure contexts" (https:// or
 * localhost). Opened via a plain http:// IP address – e.g. a phone on the
 * same Wi-Fi – it is missing, so we fall back to Math.random().
 * A mock id does not need to be cryptographically strong.
 *
 * @returns {string}
 */
function createTransactionId() {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replaceAll('-', '')
      : Math.random().toString(16).slice(2).padEnd(8, '0');
  return `TX-${random.slice(0, 8).toUpperCase()}`;
}

/**
 * Creates a mock payment API.
 *
 * @param {PaymentApiOptions} [options={}]
 * @returns {PaymentApi}
 */
export function createPaymentApi(options = {}) {
  const {
    delayMs = 1500,
    declineRate = 0.2,
    random = Math.random,
    now = () => new Date(),
    createId = createTransactionId,
  } = options;

  return {
    async charge(amountCents) {
      if (!Number.isInteger(amountCents) || amountCents <= 0) {
        throw new RangeError(`Amount must be a positive integer number of cents, received: ${amountCents}`);
      }

      await wait(delayMs);

      if (random() < declineRate) {
        throw new PaymentDeclinedError('The card was declined. Please try again or pay another way.');
      }

      return {
        transactionId: createId(),
        amountCents,
        paidAt: now().toISOString(),
      };
    },
  };
}
```

- **`wait(ms)`** wraps `setTimeout` in a promise: the executor receives `resolve` and hands it to the
  timer. This is the classic way to turn a callback API into a promise.
- **`charge` is an `async` function.** It validates synchronously (an invalid amount rejects
  immediately), then `await wait(delayMs)` pauses the function – not the page – for 1.5 seconds.
- **`PaymentDeclinedError extends Error`** – a class of its own lets callers distinguish a declined
  card from a bug with `instanceof`.
- **Everything unpredictable is an option**: `delayMs`, `declineRate`, `random`, `now`, `createId`.
  The browser uses the defaults; tests pass fixed values. That is *dependency injection* – the
  promise from [Immutability and pure functions](../concepts/immutability-and-pure-functions.md)
  ("pass `Math.random` in as an argument") kept.
- **`crypto.randomUUID()`** only exists in secure contexts (`https://` or `localhost`). Opened via a
  plain `http://` IP address – for example from a phone on the same Wi-Fi – it is missing, so we fall
  back to `Math.random()`.

## Step 4: Persistence – `src/services/persistence.js`

```js
/**
 * Persistence: keeps the order history and the stock across page reloads.
 *
 * The Web Storage API (localStorage) stores STRINGS under string keys,
 * synchronously, per origin. We therefore:
 * - serialise with JSON.stringify and parse with JSON.parse,
 * - treat whatever comes back as untrusted (it may be old, broken or edited
 *   by hand in the developer tools) and validate it before use,
 * - catch every storage error (private mode, full storage, blocked cookies),
 *   so BiteTrack keeps working – just without memory.
 *
 * The storage object is passed in ("dependency injection"). The browser
 * passes window.localStorage; the tests pass createMemoryStorage().
 */

/** @typedef {import('../domain/orders.js').Order} Order */
/** @typedef {import('../domain/orders.js').Stock} Stock */

/**
 * The three methods of the Storage interface we actually use.
 *
 * @typedef {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} KeyValueStorage
 */

/**
 * Everything we save, with a version number for future format changes.
 *
 * @typedef {object} PersistedData
 * @property {1} version
 * @property {Stock} stock
 * @property {Array<Order>} orders
 */

/**
 * @typedef {object} Persistence
 * @property {() => PersistedData | null} load    `null` if there is nothing (valid) to load.
 * @property {(data: PersistedData) => boolean} save  `false` if the data could not be stored.
 * @property {() => void} clear
 */

/** The key contains the version, so a new format can live next to the old one. */
export const STORAGE_KEY = 'bitetrack:v1';

/**
 * @param {unknown} value
 * @returns {value is number}
 */
function isNonNegativeInteger(value) {
  return Number.isInteger(value) && Number(value) >= 0;
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Checks the shape of one stored order.
 *
 * @param {unknown} value
 * @returns {value is Order}
 */
function isOrder(value) {
  return (
    isPlainObject(value) &&
    typeof value.id === 'string' &&
    typeof value.paidAt === 'string' &&
    !Number.isNaN(Date.parse(value.paidAt)) &&
    Array.isArray(value.lines) &&
    value.lines.every(
      (line) =>
        isPlainObject(line) &&
        typeof line.itemId === 'string' &&
        typeof line.name === 'string' &&
        isNonNegativeInteger(line.quantity) &&
        isNonNegativeInteger(line.lineTotalCents),
    ) &&
    isNonNegativeInteger(value.itemCount) &&
    isNonNegativeInteger(value.subtotalCents) &&
    isNonNegativeInteger(value.discountCents) &&
    isNonNegativeInteger(value.totalCents)
  );
}

/**
 * Parses and validates stored JSON.
 *
 * @param {string | null} json  What storage.getItem returned.
 * @returns {PersistedData | null}
 */
export function parsePersistedData(json) {
  if (json === null) {
    return null;
  }

  /** @type {unknown} */
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    return null; // Not JSON at all.
  }

  if (
    !isPlainObject(data) ||
    data.version !== 1 ||
    !isPlainObject(data.stock) ||
    !Object.values(data.stock).every(isNonNegativeInteger) ||
    !Array.isArray(data.orders) ||
    !data.orders.every(isOrder)
  ) {
    return null;
  }

  return {
    version: 1,
    stock: /** @type {Stock} */ (data.stock),
    orders: data.orders,
  };
}

/**
 * Creates the persistence layer on top of a storage object.
 *
 * @param {KeyValueStorage} storage
 * @param {string} [key=STORAGE_KEY]
 * @returns {Persistence}
 */
export function createPersistence(storage, key = STORAGE_KEY) {
  return {
    load() {
      try {
        return parsePersistedData(storage.getItem(key));
      } catch {
        return null;
      }
    },

    save(data) {
      try {
        storage.setItem(key, JSON.stringify(data));
        return true;
      } catch {
        return false; // e.g. QuotaExceededError
      }
    },

    clear() {
      try {
        storage.removeItem(key);
      } catch {
        // Nothing we can do – and nothing that breaks the app.
      }
    },
  };
}

/**
 * A storage that only lives in memory. Used by the tests, and as a
 * fallback when the browser does not let us use localStorage.
 *
 * @returns {KeyValueStorage}
 */
export function createMemoryStorage() {
  /** @type {Map<string, string>} */
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, String(value));
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}
```

- **`KeyValueStorage`** is `Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>`: we depend only on
  the three methods we use. `window.localStorage` fits, and so does `createMemoryStorage()`.
- **`STORAGE_KEY = 'bitetrack:v1'`** and **`version: 1`** – if the format ever changes, a `v2` key can
  live next to the old one and migrate it.
- **`parsePersistedData`** never trusts its input: invalid JSON, a wrong version, negative stock, an
  order without `totalCents` or with an unparseable date – all return `null`, and the app starts fresh.
- The **type guards** (`@returns {value is Order}`) tell the editor: after `isOrder(value)` returned
  `true`, `value` is an `Order`.
- **Every storage call is wrapped in `try…catch`.** `setItem` throws when the storage is full, and
  even reading can throw when the browser blocks site data. `save` reports `false`, `load` returns
  `null`, `clear` stays silent – BiteTrack keeps working, just without memory.
- **`catch { … }`** without a variable is allowed since ES2019 when you do not need the error.

## Step 5: Actions with stock, orders and an async checkout – `src/store/actions.js`

```js
/**
 * Actions: the only places where BiteTrack changes its state.
 *
 * Each action describes one thing a user can do ("add one burger", "pay").
 * It calls store.setState with an updater that combines the pure domain
 * functions from src/domain/ into the next state. Actions know nothing
 * about the DOM: subscribers in main.js take care of rendering and saving.
 *
 * Every updater returns the SAME state object when nothing changes,
 * so the store does not notify anybody.
 *
 * Step 06 adds the stock, the order history and the asynchronous checkout.
 * While a payment is processing, the cart is locked: all cart actions
 * leave the state unchanged.
 */
import { addItem, createCart, getQuantity, removeItem, setDiscountCode, setQuantity } from '../domain/cart.js';
import { canAddToCart, findMenuItem } from '../domain/inventory.js';
import { formatCents } from '../domain/money.js';
import { applyStock, createInitialStock, createOrder, deductStock } from '../domain/orders.js';
import { calculateTotals } from '../domain/pricing.js';
import { PaymentDeclinedError } from '../services/paymentApi.js';

/** @typedef {import('../domain/cart.js').Cart} Cart */
/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('../domain/orders.js').Order} Order */
/** @typedef {import('../domain/orders.js').Stock} Stock */
/** @typedef {import('../services/paymentApi.js').PaymentApi} PaymentApi */
/** @typedef {import('../services/persistence.js').PersistedData} PersistedData */

/**
 * Where the checkout currently is.
 *
 * @typedef {object} CheckoutState
 * @property {'idle' | 'processing' | 'failed'} status
 * @property {string | null} error  Message of the last failed payment.
 */

/**
 * Everything BiteTrack keeps in its store.
 *
 * @typedef {object} AppState
 * @property {Cart} cart
 * @property {string} notice          Short status message for the user ('' = none).
 * @property {Stock} stock            Units left per item id.
 * @property {Array<Order>} orders    Paid orders, oldest first.
 * @property {CheckoutState} checkout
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
 * @property {() => Promise<void>} checkout
 * @property {() => void} startNewDay
 */

/** @type {CheckoutState} */
const IDLE = Object.freeze({ status: 'idle', error: null });

/**
 * The state BiteTrack starts with: an empty cart, plus the stock and
 * orders from the last session if there are any.
 *
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {PersistedData | null} [persisted=null]
 * @returns {AppState}
 */
export function createInitialState(menu, persisted = null) {
  return {
    cart: createCart(),
    notice: '',
    // Items added to the menu since the last save get their menu stock.
    stock: { ...createInitialStock(menu), ...persisted?.stock },
    orders: persisted?.orders ?? [],
    checkout: IDLE,
  };
}

/**
 * @param {AppState} state
 * @returns {boolean} `true` while a payment is processing.
 */
export function isCheckoutLocked(state) {
  return state.checkout.status === 'processing';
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
 * Creates the actions for a store, a menu and a payment API.
 * The returned functions remember all three (closures).
 *
 * @param {AppStore} store
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {PaymentApi} paymentApi
 * @returns {Actions}
 */
export function createActions(store, menu, paymentApi) {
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
        if (isCheckoutLocked(state)) {
          return state;
        }
        const item = findMenuItem(applyStock(menu, state.stock), itemId);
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
        if (isCheckoutLocked(state) || quantity === 0) {
          return state;
        }
        const cart = setQuantity(state.cart, itemId, quantity - 1);
        return { ...state, cart, notice: `One ${nameOf(itemId)} removed.` };
      });
    },

    removeLine(itemId) {
      store.setState((state) => {
        const cart = removeItem(state.cart, itemId);
        if (isCheckoutLocked(state) || cart === state.cart) {
          return state;
        }
        return { ...state, cart, notice: `${nameOf(itemId)} removed from your order.` };
      });
    },

    applyDiscountCode(code) {
      store.setState((state) => {
        const cart = setDiscountCode(state.cart, code);
        if (isCheckoutLocked(state) || cart === state.cart) {
          return state;
        }
        return { ...state, cart, notice: cart.discountCode === null ? 'Discount code removed.' : '' };
      });
    },

    async checkout() {
      // 1. Synchronous part: check and lock. No `await` before the lock is set,
      //    so a second click cannot slip in between.
      const before = store.getState();
      if (isCheckoutLocked(before) || before.cart.lines.length === 0) {
        return;
      }
      const totals = calculateTotals(before.cart, menu);
      store.setState((state) => ({
        ...state,
        checkout: { status: 'processing', error: null },
        notice: `Processing payment of ${formatCents(totals.totalCents)} …`,
      }));

      // 2. Asynchronous part: wait for the payment provider.
      try {
        const receipt = await paymentApi.charge(totals.totalCents);
        const order = createOrder(totals, receipt);
        store.setState((state) => ({
          ...state,
          cart: createCart(),
          stock: deductStock(state.stock, order),
          orders: [...state.orders, order],
          checkout: IDLE,
          notice: `Payment of ${formatCents(order.totalCents)} successful (${order.id}). Thank you!`,
        }));
      } catch (error) {
        // A declined card is expected; anything else is a bug or an outage.
        const message =
          error instanceof PaymentDeclinedError ? error.message : 'Payment failed. Please try again.';
        if (!(error instanceof PaymentDeclinedError)) {
          console.error(error);
        }
        store.setState((state) => ({
          ...state,
          checkout: { status: 'failed', error: message },
          notice: message,
        }));
      }
    },

    startNewDay() {
      store.setState((state) => {
        if (isCheckoutLocked(state)) {
          return state;
        }
        return {
          ...state,
          cart: createCart(),
          stock: createInitialStock(menu),
          orders: [],
          checkout: IDLE,
          notice: 'New day started: stock refilled, order history cleared.',
        };
      });
    },
  };
}
```

- **`AppState`** gets `stock`, `orders` and `checkout`. `createInitialState(menu, persisted)` merges
  saved stock over the menu stock, so items added to the menu later still get a stock.
- **Locking.** While `checkout.status` is `'processing'`, every cart action returns the unchanged
  state. The UI will also be locked – but **the UI is never the only guard**.
- **`addOne` uses the current stock**: `findMenuItem(applyStock(menu, state.stock), itemId)`.
- **`checkout()` has two parts.** The synchronous part checks and locks – with no `await` before the
  lock, so a second click cannot start a second payment. The asynchronous part awaits the payment and
  ends in exactly one `setState` for success *or* failure.
- **Error handling** distinguishes the expected `PaymentDeclinedError` (show its message) from
  everything else (log it with `console.error`, show a generic message). Both paths unlock the
  checkout – the app can never get stuck in "Processing".
- **`startNewDay()`** restores the menu stock and clears history and cart.

Read [async/await and error handling](../concepts/async-await-and-error-handling.md) for the details.

## Step 6: Focus keys on the menu – `src/ui/menuView.js`

When an order deducts the stock, the menu is re-rendered (a dish may now be sold out). The add
buttons therefore get a `data-focus-key` like the cart buttons:

```js
/**
 * Menu view: renders the menu with document.createElement (via `el`).
 *
 * Building nodes is more verbose than writing an HTML string, but it is
 * safe by construction: every text ends up in a text node.
 */
import { isInStock } from '../domain/inventory.js';
import { formatCents } from '../domain/money.js';
import { el } from './dom.js';

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('../data/menu.js').MenuCategory} MenuCategory */
/** @typedef {import('../data/menu.js').DietaryTag} DietaryTag */

/** @type {Readonly<Record<MenuCategory, string>>} */
const CATEGORY_TITLES = Object.freeze({
  burgers: 'Burgers',
  sides: 'Sides',
  drinks: 'Drinks',
  desserts: 'Desserts',
});

/** @type {Readonly<Record<DietaryTag, string>>} */
const TAG_LABELS = Object.freeze({
  vegan: 'Vegan',
  vegetarian: 'Vegetarian',
  spicy: 'Spicy',
  'contains-nuts': 'Contains nuts',
});

/**
 * Creates the card for one menu item.
 *
 * The add button carries `data-action` and `data-item-id`. No listener is
 * attached here: ONE listener on the whole menu (event delegation, Step 04)
 * reads these attributes. `data-focus-key` (Step 06) lets the focus survive
 * a re-render of the menu when the stock changes.
 *
 * @param {Readonly<MenuItem>} item
 * @returns {HTMLLIElement}
 */
export function createMenuCard(item) {
  const available = isInStock(item);

  const tags = el(
    'ul',
    { class: 'tag-list', 'aria-label': 'Dietary information' },
    item.tags.map((tag) => el('li', { class: `tag tag--${tag}` }, [TAG_LABELS[tag]])),
  );

  const button = available
    ? el('button', {
        type: 'button',
        class: 'button',
        'data-action': 'add',
        'data-item-id': item.id,
        'data-focus-key': `add:${item.id}`,
      }, [
        'Add',
        el('span', { class: 'visually-hidden' }, [` ${item.name}`]),
      ])
    : el('button', { type: 'button', class: 'button', disabled: true }, ['Sold out']);

  const card = el('article', { class: available ? 'menu-card' : 'menu-card menu-card--sold-out' }, [
    el('h4', { class: 'menu-card__name' }, [item.name]),
    el('p', { class: 'menu-card__description' }, [item.description]),
    tags,
    el('div', { class: 'menu-card__footer' }, [
      el('data', { class: 'menu-card__price', value: item.priceCents }, [formatCents(item.priceCents)]),
      button,
    ]),
  ]);

  return el('li', {}, [card]);
}

/**
 * Renders all categories with their items into `container`,
 * replacing whatever was there before.
 *
 * @param {HTMLElement} container
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {ReadonlyArray<MenuCategory>} categories  Display order.
 * @returns {void}
 */
export function renderMenu(container, menu, categories) {
  const sections = categories.map((category) => {
    const items = menu.filter((item) => item.category === category);
    const headingId = `category-${category}`;
    return el('section', { class: 'menu-category', 'aria-labelledby': headingId }, [
      el('h3', { class: 'menu-category__title', id: headingId }, [CATEGORY_TITLES[category]]),
      el('ul', { class: 'menu-grid' }, items.map(createMenuCard)),
    ]);
  });

  container.replaceChildren(...sections);
}
```

## Step 7: The checkout view – `src/ui/checkoutView.js`

```js
/**
 * Checkout view: the pay button and its three states.
 *
 *   idle        → "Pay 16,29 €"
 *   processing  → spinner + "Processing payment …", aria-disabled
 *   failed      → error message above an active "Pay" button (try again)
 *
 * While processing we use aria-disabled="true" instead of the disabled
 * attribute: a disabled button cannot keep the keyboard focus, so the
 * focus would jump to <body> in the middle of the payment. The click
 * handler ignores clicks while processing anyway (the action is locked).
 */
import { formatCents } from '../domain/money.js';
import { escapeHtml } from './dom.js';

/** @typedef {import('../store/actions.js').CheckoutState} CheckoutState */

/**
 * @param {CheckoutState} checkout
 * @param {number} totalCents
 * @param {boolean} isCartEmpty
 * @returns {string} HTML, empty for an empty cart.
 */
export function checkoutTemplate(checkout, totalCents, isCartEmpty) {
  if (isCartEmpty) {
    return '';
  }

  const isProcessing = checkout.status === 'processing';
  const error =
    checkout.status === 'failed' && checkout.error !== null
      ? `<p class="checkout__error">${escapeHtml(checkout.error)}</p>`
      : '';
  const label = isProcessing
    ? '<span class="spinner" aria-hidden="true"></span> Processing payment …'
    : `Pay ${formatCents(totalCents)}`;

  return `
    ${error}
    <button type="button" class="button button--pay" data-action="pay" data-focus-key="pay"${
      isProcessing ? ' aria-disabled="true"' : ''
    }>${label}</button>`;
}

/**
 * @param {HTMLElement} container
 * @param {CheckoutState} checkout
 * @param {number} totalCents
 * @param {boolean} isCartEmpty
 * @returns {void}
 */
export function renderCheckout(container, checkout, totalCents, isCartEmpty) {
  container.innerHTML = checkoutTemplate(checkout, totalCents, isCartEmpty);
}
```

Three states, one pure template. The key decision is **`aria-disabled="true"` instead of
`disabled`** while processing: a disabled button cannot hold the focus, so a keyboard user's focus
would jump to `<body>` the moment they press **Pay**. With `aria-disabled` the button stays focused,
screen readers announce it as unavailable, and the locked action ignores further clicks.

## Step 8: The history view – `src/ui/historyView.js`

```js
/**
 * Order history view: a summary line and the paid orders, newest first.
 *
 * Like the cart view, the HTML comes from a pure template function, so it is
 * tested in Node. Every value goes through escapeHtml – the orders come from
 * localStorage, which anybody can edit in the developer tools.
 */
import { formatCents } from '../domain/money.js';
import { summarizeOrders } from '../domain/orders.js';
import { escapeHtml } from './dom.js';

/** @typedef {import('../domain/orders.js').Order} Order */

/** Created once, reused for every order (like the euro formatter). */
const dateTimeFormatter = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'short',
  timeStyle: 'short',
});

/**
 * @param {string} isoTimestamp
 * @returns {string} e.g. "22.11.26, 19:05"
 */
export function formatDateTime(isoTimestamp) {
  return dateTimeFormatter.format(new Date(isoTimestamp));
}

/**
 * @param {Order} order
 * @returns {string}
 */
function orderTemplate(order) {
  const lines = order.lines.map((line) => `${line.quantity} × ${escapeHtml(line.name)}`).join(', ');
  return `
      <li class="order">
        <div class="order__header">
          <span class="order__id">${escapeHtml(order.id)}</span>
          <time datetime="${escapeHtml(order.paidAt)}">${escapeHtml(formatDateTime(order.paidAt))}</time>
        </div>
        <p class="order__lines">${lines}</p>
        <p class="order__total">${formatCents(order.totalCents)}</p>
      </li>`;
}

/**
 * @param {ReadonlyArray<Order>} orders  Oldest first, as stored.
 * @returns {string}
 */
export function historyTemplate(orders) {
  if (orders.length === 0) {
    return '<p class="history__empty">No orders yet today.</p>';
  }

  const { orderCount, itemCount, revenueCents } = summarizeOrders(orders);
  // reverse() changes the array it is called on, so we reverse a copy.
  const newestFirst = [...orders].reverse();

  return `
    <p class="history__summary">
      ${orderCount} ${orderCount === 1 ? 'order' : 'orders'} · ${itemCount} items ·
      revenue <strong>${formatCents(revenueCents)}</strong>
    </p>
    <ol class="history__list">${newestFirst.map(orderTemplate).join('')}
    </ol>`;
}

/**
 * @param {HTMLElement} container
 * @param {ReadonlyArray<Order>} orders
 * @returns {void}
 */
export function renderHistory(container, orders) {
  container.innerHTML = historyTemplate(orders);
}
```

- **`summarizeOrders`** gives the key figures of the day.
- **`[...orders].reverse()`** – `reverse()` mutates the array it is called on. Reversing the array
  from the state would mutate the state! We reverse a copy. (ES2023's `toReversed()` does the same
  without the copy, but our `jsconfig.json` targets ES2022.)
- **`<time datetime="…">`** pairs the human-readable date with the machine-readable ISO timestamp.
- **Everything is escaped**: the orders come from `localStorage`, which anybody can edit.

## Step 9: HTML and styles

`index.html` gets the checkout container, the history section and a `tabindex="-1"` on the menu
heading (the focus fallback for menu re-renders):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="BiteTrack – point of sale and inventory for a food truck." />
    <meta name="color-scheme" content="light dark" />
    <title>BiteTrack</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="/src/styles/main.css" />
  </head>
  <body>
    <header class="site-header">
      <div class="site-header__brand">
        <img class="site-header__logo" src="/favicon.svg" alt="" width="40" height="40" />
        <div>
          <h1 class="site-header__title">BiteTrack</h1>
          <p class="site-header__tagline">Food truck point of sale</p>
        </div>
      </div>
      <p class="cart-count" id="cart-count">0 items</p>
    </header>

    <main class="layout">
      <section class="menu" aria-labelledby="menu-heading">
        <h2 id="menu-heading" tabindex="-1">Menu</h2>
        <div id="menu"></div>
      </section>

      <aside class="cart" aria-labelledby="cart-heading">
        <h2 id="cart-heading" tabindex="-1">Your order</h2>
        <p class="notice" id="notice" role="status"></p>
        <div id="cart"></div>
        <form class="discount-form" id="discount-form">
          <label class="discount-form__label" for="discount-code">Discount code</label>
          <div class="discount-form__row">
            <input
              class="discount-form__input"
              id="discount-code"
              name="code"
              type="text"
              autocomplete="off"
              spellcheck="false"
              placeholder="e.g. STUDENT10"
            />
            <button class="button button--secondary" type="submit">Apply</button>
          </div>
        </form>
        <div class="checkout" id="checkout"></div>
      </aside>

      <section class="history" aria-labelledby="history-heading">
        <div class="history__header">
          <h2 id="history-heading">Order history</h2>
          <button class="link-button" id="start-new-day" type="button">Start a new day</button>
        </div>
        <div id="history"></div>
      </section>
    </main>

    <footer class="site-footer">
      <p>All prices include VAT. Food is taxed at 7 %, drinks at 19 %.</p>
    </footer>

    <noscript>
      <p class="noscript">BiteTrack needs JavaScript to show the menu.</p>
    </noscript>

    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

`src/styles/layout.css` lets the history span both columns and lays out the order cards as a grid:

```css
/*
 * Page layout: header, the two-column main area, footer.
 *
 * Mobile first: the default is one column. From 56rem upwards the cart
 * moves into a fixed-width column on the right.
 */

.site-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-5);
  background-color: var(--color-surface);
  border-block-end: 1px solid var(--color-border);
}

.site-header__brand {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.site-header__title {
  font-size: var(--font-size-l);
  line-height: 1.2;
}

.site-header__tagline {
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

.layout {
  display: grid;
  gap: var(--space-6);
  padding: var(--space-5);
  max-width: 80rem;
  margin-inline: auto;
}

/* Custom properties cannot be used inside a media query condition, so 56rem is written out. */
@media (min-width: 56rem) {
  .layout {
    grid-template-columns: minmax(0, 1fr) var(--cart-width);
    align-items: start;
  }

  .cart {
    position: sticky;
    top: var(--space-5);
  }
}

/* As many cards per row as fit, each at least --card-min-width wide. */
.menu-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--card-min-width), 1fr));
  gap: var(--space-4);
  padding: 0;
  list-style: none;
}

.menu-category + .menu-category {
  margin-block-start: var(--space-6);
}

.menu-category__title {
  margin-block-end: var(--space-3);
}

/* The order history spans both columns, below menu and cart. */
.history {
  grid-column: 1 / -1;
}

.history__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-4);
}

.history__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--card-min-width), 1fr));
  gap: var(--space-3);
  padding: 0;
  list-style: none;
}

.site-footer {
  padding: var(--space-5);
  text-align: center;
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}
```

`src/styles/components.css` adds the pay button, the error box, the spinner, the `[inert]` style
and the order cards:

```css
/*
 * Components: menu cards, tags, buttons, the cart and the receipt.
 * Class names follow a simple block__element--modifier pattern.
 */

/* ---------- Menu card ---------- */

.menu-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  height: 100%;
  padding: var(--space-4);
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
  box-shadow: var(--shadow-card);
}

.menu-card__name {
  font-size: var(--font-size-m);
}

.menu-card__description {
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

/* margin-top: auto pushes the footer to the bottom of the flex column,
   so prices and buttons line up even when descriptions differ in length. */
.menu-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-start: auto;
  padding-block-start: var(--space-2);
}

.menu-card__price {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.menu-card--sold-out {
  opacity: 0.65;
}

/* ---------- Tags ---------- */

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  padding: 0;
  list-style: none;
}

.tag {
  padding: 0 var(--space-2);
  font-size: 0.75rem;
  border-radius: var(--radius-pill);
  background-color: var(--color-surface-muted);
  color: var(--color-text-muted);
}

.tag--vegan,
.tag--vegetarian {
  color: var(--color-success);
}

.tag--spicy,
.tag--contains-nuts {
  color: var(--color-warning);
}

/* ---------- Button ---------- */

.button {
  padding: var(--space-2) var(--space-4);
  border: 0;
  border-radius: var(--radius-s);
  background-color: var(--color-brand);
  color: var(--color-on-brand);
  font-weight: 600;
  cursor: pointer;
}

.button:hover {
  background-color: var(--color-brand-hover);
}

.button:disabled {
  background-color: var(--color-disabled);
  cursor: not-allowed;
}

.button--secondary {
  background-color: var(--color-surface-muted);
  color: var(--color-text);
  border: 1px solid var(--color-border);
}

.button--secondary:hover {
  background-color: var(--color-border);
}

/* Small square buttons for − and +. 2rem is a comfortable touch target. */
.icon-button {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-s);
  background-color: var(--color-surface);
  color: var(--color-text);
  font-weight: 700;
  cursor: pointer;
}

.icon-button:hover {
  border-color: var(--color-brand);
  color: var(--color-brand);
}

.icon-button:disabled {
  color: var(--color-disabled);
  border-color: var(--color-border);
  cursor: not-allowed;
}

/* Looks like a link, behaves like a button (it does not navigate). */
.link-button {
  margin-inline-start: auto;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-brand);
  font-size: var(--font-size-s);
  text-decoration: underline;
  cursor: pointer;
}

/* ---------- Cart badge in the header ---------- */

.cart-count {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-pill);
  background-color: var(--color-accent);
  color: #2b2118;
  font-weight: 700;
  font-size: var(--font-size-s);
  white-space: nowrap;
}

/* ---------- Cart ---------- */

.cart {
  padding: var(--space-5);
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
  box-shadow: var(--shadow-card);
}

.cart__empty {
  color: var(--color-text-muted);
}

.cart-lines {
  display: grid;
  gap: var(--space-2);
  padding: 0;
  list-style: none;
}

/* Two rows: name and price on top, the quantity controls below. */
.cart-line {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--space-1) var(--space-2);
  padding-block-end: var(--space-2);
  border-block-end: 1px solid var(--color-border);
}

.cart-line__price {
  font-variant-numeric: tabular-nums;
}

.cart-line__controls {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.cart-line__quantity {
  min-width: 2ch;
  text-align: center;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.cart__message {
  margin-block-start: var(--space-3);
  font-size: var(--font-size-s);
}

.cart__message--success {
  color: var(--color-success);
}

.cart__message--warning {
  color: var(--color-warning);
}

/* ---------- Notice (status messages) ---------- */

.notice {
  margin-block-end: var(--space-3);
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

/*
 * An empty status paragraph takes no space. We remove the margin instead of
 * using display: none – a live region that is hidden with display: none may
 * not be announced by screen readers when text appears in it.
 */
.notice:empty {
  margin: 0;
}

/* ---------- Discount form ---------- */

.discount-form {
  margin-block-start: var(--space-5);
  padding-block-start: var(--space-4);
  border-block-start: 1px solid var(--color-border);
}

.discount-form__label {
  display: block;
  margin-block-end: var(--space-1);
  font-size: var(--font-size-s);
  font-weight: 600;
}

.discount-form__row {
  display: flex;
  gap: var(--space-2);
}

.discount-form__input {
  flex: 1;
  min-width: 0;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-s);
  background-color: var(--color-bg);
  color: var(--color-text);
  text-transform: uppercase;
}

/* The upper-case transform would also apply to the placeholder; keep the hint readable. */
.discount-form__input::placeholder {
  text-transform: none;
  color: var(--color-text-muted);
}

/* ---------- Checkout ---------- */

.checkout:not(:empty) {
  margin-block-start: var(--space-4);
}

.button--pay {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  padding-block: var(--space-3);
  font-size: var(--font-size-l);
}

/* Looks inactive while processing, but keeps the focus (unlike :disabled). */
.button--pay[aria-disabled='true'] {
  background-color: var(--color-disabled);
  cursor: progress;
}

.checkout__error {
  margin-block-end: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-inline-start: 4px solid var(--color-warning);
  background-color: var(--color-surface-muted);
  color: var(--color-warning);
  font-size: var(--font-size-s);
}

/* A rotating ring, drawn with a border; one side is transparent. */
.spinner {
  width: 1em;
  height: 1em;
  border: 2px solid currentColor;
  border-inline-end-color: transparent;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* Respect users who asked their system for less motion. */
@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation: none;
  }
}

/* While a payment runs, menu and cart are inert (see main.js). */
[inert] {
  opacity: 0.6;
}

/* ---------- Order history ---------- */

.history__summary {
  margin-block-end: var(--space-3);
  color: var(--color-text-muted);
}

.history__empty {
  color: var(--color-text-muted);
}

.order {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-3) var(--space-4);
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
}

.order__header {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

.order__id {
  font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
}

.order__lines {
  font-size: var(--font-size-s);
}

.order__total {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* ---------- Receipt ---------- */

.receipt {
  display: grid;
  gap: var(--space-1);
  margin-block-start: var(--space-4);
  padding-block-start: var(--space-3);
  border-block-start: 1px dashed var(--color-border);
}

.receipt__row {
  display: flex;
  justify-content: space-between;
  gap: var(--space-4);
}

.receipt__row dd {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.receipt__row--discount {
  color: var(--color-success);
}

.receipt__row--total {
  font-size: var(--font-size-l);
  font-weight: 700;
}

.receipt--vat {
  font-size: var(--font-size-s);
  color: var(--color-text-muted);
}

/* ---------- No JavaScript ---------- */

.noscript {
  padding: var(--space-5);
  text-align: center;
}
```

- **The spinner** is a circle with a border, one side transparent, rotated by a `@keyframes`
  animation. `@media (prefers-reduced-motion: reduce)` stops it for people who asked their system
  for less motion.
- **`.button--pay[aria-disabled='true']`** styles the busy state, because `:disabled` does not match
  `aria-disabled`.
- **`[inert]`** dims the locked sections, so the lock is visible, not just effective.

## Step 10: Wire it up – `src/main.js`

```js
/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * Module scripts run after the HTML has been parsed, so the containers
 * below already exist when this code runs.
 *
 * The data flow (Step 05) stays the same in Step 06:
 *
 *   event ──► action ──► store.setState ──► subscribers ──► DOM / localStorage
 *
 * New in Step 06:
 * - the checkout action is asynchronous (it awaits the mock payment API),
 * - the stock and the order history live in the store,
 * - one more subscriber saves them to localStorage, and they are loaded at startup.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { countItems } from './domain/cart.js';
import { getAvailableItems, getMaxedOutItemIds } from './domain/inventory.js';
import { formatCents } from './domain/money.js';
import { applyStock } from './domain/orders.js';
import { calculateTotals } from './domain/pricing.js';
import { createPaymentApi } from './services/paymentApi.js';
import { createMemoryStorage, createPersistence } from './services/persistence.js';
import { createActions, createInitialState, isCheckoutLocked } from './store/actions.js';
import { createStore } from './store/createStore.js';
import { renderCart, renderCartCount } from './ui/cartView.js';
import { renderCheckout } from './ui/checkoutView.js';
import { delegate } from './ui/delegate.js';
import { renderKeepingFocus } from './ui/dom.js';
import { renderHistory } from './ui/historyView.js';
import { renderMenu } from './ui/menuView.js';

/** @typedef {import('./store/actions.js').AppState} AppState */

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
const menuHeading = requireElement('#menu-heading');
const cartContainer = requireElement('#cart');
const cartHeading = requireElement('#cart-heading');
const cartCountElement = requireElement('#cart-count');
const noticeElement = requireElement('#notice');
const checkoutContainer = requireElement('#checkout');
const historyContainer = requireElement('#history');
const startNewDayButton = requireElement('#start-new-day');
const discountForm = requireElement('#discount-form');
if (!(discountForm instanceof HTMLFormElement)) {
  throw new Error('BiteTrack: #discount-form must be a <form>');
}

// --- Services ---------------------------------------------------------------

/**
 * Even reading `window.localStorage` can throw (e.g. when the browser blocks
 * site data). In that case BiteTrack still works, it just forgets on reload.
 *
 * @returns {import('./services/persistence.js').KeyValueStorage}
 */
function getBrowserStorage() {
  try {
    return window.localStorage;
  } catch {
    console.warn('BiteTrack: localStorage is not available, data will not be saved.');
    return createMemoryStorage();
  }
}

/**
 * For trying out both outcomes: ?payment=decline always fails,
 * ?payment=approve always succeeds. Without the parameter, 20 % fail.
 *
 * @returns {number}
 */
function getDeclineRate() {
  const mode = new URLSearchParams(window.location.search).get('payment');
  if (mode === 'decline') {
    return 1;
  }
  if (mode === 'approve') {
    return 0;
  }
  return 0.2;
}

const persistence = createPersistence(getBrowserStorage());
const paymentApi = createPaymentApi({ declineRate: getDeclineRate() });

// --- State ------------------------------------------------------------------

const store = createStore(createInitialState(MENU, persistence.load()));
const actions = createActions(store, MENU, paymentApi);

// --- Render functions: state in, DOM out ------------------------------------

/**
 * @param {AppState} state
 * @returns {void}
 */
function renderMenuSection(state) {
  renderKeepingFocus(
    menuContainer,
    () => renderMenu(menuContainer, applyStock(MENU, state.stock), CATEGORIES),
    menuHeading,
  );
}

/**
 * @param {AppState} state
 * @returns {void}
 */
function renderReceipt(state) {
  const totals = calculateTotals(state.cart, MENU);
  const maxedOutItemIds = getMaxedOutItemIds(state.cart, applyStock(MENU, state.stock));
  renderKeepingFocus(
    cartContainer,
    () => renderCart(cartContainer, totals, state.cart.discountCode, maxedOutItemIds),
    cartHeading,
  );
}

/**
 * @param {AppState} state
 * @returns {void}
 */
function renderCheckoutSection(state) {
  const { totalCents } = calculateTotals(state.cart, MENU);
  renderKeepingFocus(
    checkoutContainer,
    () => renderCheckout(checkoutContainer, state.checkout, totalCents, state.cart.lines.length === 0),
    cartHeading,
  );
}

/**
 * While a payment is processing, the menu, the cart and the discount form
 * become `inert`: not clickable, not focusable, ignored by screen readers.
 * The actions are locked as well – the UI is never the only guard.
 *
 * @param {AppState} state
 * @returns {void}
 */
function renderLock(state) {
  const locked = isCheckoutLocked(state);
  menuContainer.inert = locked;
  cartContainer.inert = locked;
  discountForm.inert = locked;
}

/**
 * @param {AppState} state
 * @returns {void}
 */
function renderAll(state) {
  renderMenuSection(state);
  renderReceipt(state);
  renderCartCount(cartCountElement, countItems(state.cart));
  noticeElement.textContent = state.notice;
  renderCheckoutSection(state);
  renderLock(state);
  renderHistory(historyContainer, state.orders);
}

// --- Subscribers: each one watches its own slice of the state ---------------

store.subscribe((state, previousState) => {
  if (state.stock !== previousState.stock) {
    renderMenuSection(state);
  }
});

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart || state.stock !== previousState.stock) {
    renderReceipt(state);
  }
});

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart) {
    renderCartCount(cartCountElement, countItems(state.cart));
  }
});

store.subscribe((state, previousState) => {
  if (state.notice !== previousState.notice) {
    noticeElement.textContent = state.notice;
  }
});

store.subscribe((state, previousState) => {
  if (state.cart !== previousState.cart || state.checkout !== previousState.checkout) {
    renderCheckoutSection(state);
  }
});

store.subscribe((state, previousState) => {
  if (state.checkout !== previousState.checkout) {
    renderLock(state);
  }
});

store.subscribe((state, previousState) => {
  if (state.orders !== previousState.orders) {
    renderHistory(historyContainer, state.orders);
  }
});

// Persistence is just another subscriber.
store.subscribe((state, previousState) => {
  if (state.orders !== previousState.orders || state.stock !== previousState.stock) {
    const saved = persistence.save({ version: 1, stock: state.stock, orders: state.orders });
    if (!saved) {
      console.warn('BiteTrack: could not save to localStorage (storage full or blocked).');
    }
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

delegate(checkoutContainer, 'click', 'button[data-action="pay"]', () => {
  // The action returns a Promise. We do not need to wait for it here:
  // every outcome ends up in the store, and the subscribers render it.
  void actions.checkout();
});

discountForm.addEventListener('submit', (event) => {
  // Without this, the browser would send the form and reload the page.
  event.preventDefault();
  actions.applyDiscountCode(String(new FormData(discountForm).get('code') ?? ''));
});

startNewDayButton.addEventListener('click', () => {
  actions.startNewDay();
});

// --- Initial render ---------------------------------------------------------
// Subscribers only run on CHANGES, so the first render is done by hand.

renderAll(store.getState());

console.info(`BiteTrack: ${MENU.length} menu items, ${store.getState().orders.length} saved orders.`);

/*
 * Variables in a module are private to that module. They do NOT end up on
 * `window`, so typing `MENU` in the browser console gives a ReferenceError.
 * For learning purposes only, we deliberately put a read-only "toolbox"
 * on the global object so you can experiment in the console.
 * Object.assign is used because plain `window.bitetrack = ...` would be
 * flagged by the editor's type checker (window has no such property).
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
    persistence,
  }),
});

console.info("Try it: bitetrack.actions.addOne('burger-classic'); await bitetrack.actions.checkout()");
```

- **`getBrowserStorage()`** – even *reading* `window.localStorage` can throw. In that case we fall
  back to a memory storage.
- **`?payment=decline` / `?payment=approve`** in the URL force an outcome, so you can try both paths
  without clicking until the 20 % chance strikes.
- **`createStore(createInitialState(MENU, persistence.load()))`** – the saved data is loaded once,
  at startup.
- **Eight subscribers**, each watching its slices: menu (stock), receipt (cart, stock), badge (cart),
  notice, checkout (cart, checkout), lock (checkout), history (orders) and **persistence** (orders,
  stock). Saving is not special – it is just another subscriber.
- **`renderLock`** sets the `inert` property on the menu, the cart and the discount form. Inert
  elements cannot be clicked or focused and are hidden from assistive technology.
- **`void actions.checkout();`** – the click handler does not wait for the payment. `void` documents
  that the returned promise is ignored on purpose: every outcome ends up in the store.
- **`renderAll`** does the initial render of every section in one place.

## Step 11: Tests

Five test files are new or rewritten. Run them first, then read them:

```bash
npm test
```

You should see 133 passing tests.

`tests/orders.test.js`:

```js
/**
 * Tests for src/domain/orders.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { addItem, createCart, setDiscountCode } from '../src/domain/cart.js';
import {
  applyStock,
  createInitialStock,
  createOrder,
  deductStock,
  summarizeOrders,
} from '../src/domain/orders.js';
import { calculateTotals } from '../src/domain/pricing.js';
import { deepFreeze } from './helpers/deepFreeze.js';

const PAYMENT = Object.freeze({ transactionId: 'TX-TEST0001', paidAt: '2026-11-22T12:00:00.000Z' });

describe('createInitialStock and applyStock', () => {
  it('reads the stock of every item from the menu', () => {
    const stock = createInitialStock(MENU);
    assert.equal(Object.keys(stock).length, MENU.length);
    assert.equal(stock['dessert-brownie'], 12);
    assert.equal(stock['side-sweet-potato'], 0);
  });

  it('fills the current stock into new menu item objects', () => {
    const menu = applyStock(MENU, { 'dessert-brownie': 2 });
    const brownie = menu.find((item) => item.id === 'dessert-brownie');
    assert.equal(brownie?.stock, 2);
    assert.equal(menu[0].stock, MENU[0].stock); // no entry → menu stock
    assert.notEqual(menu[0], MENU[0]); // the frozen menu is not touched
  });
});

describe('createOrder', () => {
  it('snapshots names, quantities and amounts of the charged totals', () => {
    const cart = setDiscountCode(addItem(createCart(), 'burger-classic', 2), 'STUDENT10');
    const order = createOrder(calculateTotals(cart, MENU), PAYMENT);
    assert.deepEqual(order, {
      id: 'TX-TEST0001',
      paidAt: '2026-11-22T12:00:00.000Z',
      lines: [{ itemId: 'burger-classic', name: 'Classic Smash Burger', quantity: 2, lineTotalCents: 1980 }],
      itemCount: 2,
      subtotalCents: 1980,
      discountCents: 198,
      totalCents: 1782,
    });
  });
});

describe('deductStock', () => {
  it('returns a new stock object with the sold units subtracted', () => {
    const stock = deepFreeze({ 'burger-classic': 40, 'drink-cola': 48 });
    const order = createOrder(
      calculateTotals(addItem(addItem(createCart(), 'burger-classic', 3), 'drink-cola'), MENU),
      PAYMENT,
    );
    const next = deductStock(stock, order);
    assert.deepEqual(next, { 'burger-classic': 37, 'drink-cola': 47 });
    assert.equal(stock['burger-classic'], 40); // unchanged (and frozen)
  });

  it('never goes below zero', () => {
    const order = createOrder(calculateTotals(addItem(createCart(), 'drink-water', 5), MENU), PAYMENT);
    assert.equal(deductStock({ 'drink-water': 2 }, order)['drink-water'], 0);
  });
});

describe('summarizeOrders', () => {
  it('counts orders and items and adds up the revenue', () => {
    const first = createOrder(calculateTotals(addItem(createCart(), 'drink-cola', 2), MENU), PAYMENT);
    const second = createOrder(calculateTotals(addItem(createCart(), 'side-fries'), MENU), PAYMENT);
    assert.deepEqual(summarizeOrders([first, second]), {
      orderCount: 2,
      itemCount: 3,
      revenueCents: 970, // 580 + 390
    });
  });

  it('returns zeros for no orders', () => {
    assert.deepEqual(summarizeOrders([]), { orderCount: 0, itemCount: 0, revenueCents: 0 });
  });
});
```

`tests/paymentApi.test.js` – note the `async` test functions, `assert.rejects`, and the **mock
timers** that test a 1.5-second delay in a few milliseconds:

```js
/**
 * Tests for src/services/paymentApi.js.
 *
 * Asynchronous tests are async functions: the test runner waits for the
 * returned Promise. `assert.rejects` is the async twin of `assert.throws`.
 * Node's mock timers let us test a 1.5 second delay without waiting 1.5 seconds.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PaymentDeclinedError, createPaymentApi, wait } from '../src/services/paymentApi.js';

/** Options that make the mock fully predictable. */
const FIXED = Object.freeze({
  delayMs: 0,
  now: () => new Date('2026-11-22T12:00:00.000Z'),
  createId: () => 'TX-TEST0001',
});

describe('wait', () => {
  it('returns a Promise that fulfils with undefined', async () => {
    const promise = wait(0);
    assert.ok(promise instanceof Promise);
    assert.equal(await promise, undefined);
  });

  it('runs its callback only after the current code has finished', async () => {
    /** @type {Array<string>} */
    const order = [];
    const done = wait(0).then(() => order.push('timer'));
    order.push('sync');
    await done;
    assert.deepEqual(order, ['sync', 'timer']);
  });
});

describe('createPaymentApi().charge', () => {
  it('returns a receipt when the payment is approved', async () => {
    const api = createPaymentApi({ ...FIXED, declineRate: 0.2, random: () => 0.99 });
    assert.deepEqual(await api.charge(1629), {
      transactionId: 'TX-TEST0001',
      amountCents: 1629,
      paidAt: '2026-11-22T12:00:00.000Z',
    });
  });

  it('rejects with a PaymentDeclinedError when the payment is declined', async () => {
    const api = createPaymentApi({ ...FIXED, declineRate: 0.2, random: () => 0.1 });
    await assert.rejects(api.charge(990), PaymentDeclinedError);
  });

  it('rejects invalid amounts before contacting the "bank"', async () => {
    const api = createPaymentApi(FIXED);
    await assert.rejects(api.charge(0), RangeError);
    await assert.rejects(api.charge(9.9), RangeError);
  });

  it('returns a pending Promise immediately and answers after the delay', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const api = createPaymentApi({ ...FIXED, delayMs: 1500, declineRate: 0 });

    let settled = false;
    const payment = api.charge(990).then(() => {
      settled = true;
    });

    t.mock.timers.tick(1499);
    await Promise.resolve();
    assert.equal(settled, false, 'still processing after 1499 ms');

    t.mock.timers.tick(1);
    await payment;
    assert.equal(settled, true, 'done after 1500 ms');
  });

  it('creates ids like TX-1A2B3C4D by default', async () => {
    const api = createPaymentApi({ delayMs: 0, declineRate: 0 });
    const { transactionId } = await api.charge(250);
    assert.match(transactionId, /^TX-[0-9A-F]{8}$/);
  });
});

describe('PaymentDeclinedError', () => {
  it('is an Error with its own name', () => {
    const error = new PaymentDeclinedError('declined');
    assert.ok(error instanceof Error);
    assert.equal(error.name, 'PaymentDeclinedError');
    assert.equal(error.message, 'declined');
  });
});
```

`tests/persistence.test.js` – a storage that is full and one that refuses access are simple objects
whose methods throw:

```js
/**
 * Tests for src/services/persistence.js.
 *
 * Node has no window.localStorage, and we would not want tests to share
 * one anyway. createMemoryStorage() offers the same three methods.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  STORAGE_KEY,
  createMemoryStorage,
  createPersistence,
  parsePersistedData,
} from '../src/services/persistence.js';

/** @type {import('../src/services/persistence.js').PersistedData} */
const SAMPLE = {
  version: 1,
  stock: { 'burger-classic': 38, 'drink-cola': 47 },
  orders: [
    {
      id: 'TX-TEST0001',
      paidAt: '2026-11-22T12:00:00.000Z',
      lines: [{ itemId: 'burger-classic', name: 'Classic Smash Burger', quantity: 2, lineTotalCents: 1980 }],
      itemCount: 2,
      subtotalCents: 1980,
      discountCents: 0,
      totalCents: 1980,
    },
  ],
};

describe('createPersistence', () => {
  it('saves as JSON under the versioned key and loads it back', () => {
    const storage = createMemoryStorage();
    const persistence = createPersistence(storage);

    assert.equal(persistence.save(SAMPLE), true);
    assert.equal(typeof storage.getItem(STORAGE_KEY), 'string');
    assert.deepEqual(persistence.load(), SAMPLE);
  });

  it('returns null when nothing was saved yet', () => {
    assert.equal(createPersistence(createMemoryStorage()).load(), null);
  });

  it('clears the saved data', () => {
    const persistence = createPersistence(createMemoryStorage());
    persistence.save(SAMPLE);
    persistence.clear();
    assert.equal(persistence.load(), null);
  });

  it('reports false instead of throwing when the storage is full', () => {
    /** @type {import('../src/services/persistence.js').KeyValueStorage} */
    const fullStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      },
      removeItem: () => {},
    };
    assert.equal(createPersistence(fullStorage).save(SAMPLE), false);
  });

  it('returns null instead of throwing when reading fails', () => {
    /** @type {import('../src/services/persistence.js').KeyValueStorage} */
    const brokenStorage = {
      getItem: () => {
        throw new DOMException('Access denied', 'SecurityError');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    assert.equal(createPersistence(brokenStorage).load(), null);
  });
});

describe('parsePersistedData', () => {
  it('accepts valid data', () => {
    assert.deepEqual(parsePersistedData(JSON.stringify(SAMPLE)), SAMPLE);
  });

  it('rejects text that is not JSON', () => {
    assert.equal(parsePersistedData('{oops'), null);
  });

  it('rejects other versions', () => {
    assert.equal(parsePersistedData(JSON.stringify({ ...SAMPLE, version: 2 })), null);
  });

  it('rejects negative or fractional stock', () => {
    assert.equal(parsePersistedData(JSON.stringify({ ...SAMPLE, stock: { a: -1 } })), null);
    assert.equal(parsePersistedData(JSON.stringify({ ...SAMPLE, stock: { a: 1.5 } })), null);
  });

  it('rejects orders with missing fields or an invalid date', () => {
    const [order] = SAMPLE.orders;
    const { totalCents: _removed, ...withoutTotal } = order;
    assert.equal(parsePersistedData(JSON.stringify({ ...SAMPLE, orders: [withoutTotal] })), null);
    assert.equal(
      parsePersistedData(JSON.stringify({ ...SAMPLE, orders: [{ ...order, paidAt: 'yesterday-ish' }] })),
      null,
    );
  });

  it('rejects JSON values of the wrong type', () => {
    assert.equal(parsePersistedData('null'), null);
    assert.equal(parsePersistedData('[]'), null);
    assert.equal(parsePersistedData('"bitetrack"'), null);
  });
});
```

`tests/actions.test.js` – the checkout tests use a payment API without delay and with fixed ids:

```js
/**
 * Tests for src/store/actions.js.
 *
 * Actions need a store, a menu and a payment API, but no DOM. We use the
 * real store and menu, a payment API without delay, and observe the state
 * changes through a subscriber.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MENU } from '../src/data/menu.js';
import { getQuantity } from '../src/domain/cart.js';
import { createInitialStock } from '../src/domain/orders.js';
import { createPaymentApi } from '../src/services/paymentApi.js';
import { createActions, createInitialState, isCheckoutLocked } from '../src/store/actions.js';
import { createStore } from '../src/store/createStore.js';

/**
 * A payment API that answers immediately, always approves (or always
 * declines), and returns predictable ids and timestamps.
 *
 * @param {{ decline?: boolean }} [options]
 */
function instantPaymentApi({ decline = false } = {}) {
  return createPaymentApi({
    delayMs: 0,
    declineRate: decline ? 1 : 0,
    random: () => 0.5,
    now: () => new Date('2026-11-22T12:00:00.000Z'),
    createId: () => 'TX-TEST0001',
  });
}

/**
 * A fresh store, its actions, and a counter of notifications.
 *
 * @param {import('../src/services/paymentApi.js').PaymentApi} [paymentApi]
 */
function setup(paymentApi = instantPaymentApi()) {
  const store = createStore(createInitialState(MENU));
  const actions = createActions(store, MENU, paymentApi);
  const notifications = { count: 0 };
  store.subscribe(() => {
    notifications.count += 1;
  });
  return { store, actions, notifications };
}

describe('createInitialState', () => {
  it('starts with an empty cart, the menu stock and no orders', () => {
    const state = createInitialState(MENU);
    assert.deepEqual(state.cart, { lines: [], discountCode: null });
    assert.equal(state.notice, '');
    assert.deepEqual(state.stock, createInitialStock(MENU));
    assert.deepEqual(state.orders, []);
    assert.deepEqual(state.checkout, { status: 'idle', error: null });
  });

  it('takes stock and orders from persisted data', () => {
    const state = createInitialState(MENU, {
      version: 1,
      stock: { 'burger-classic': 3 },
      orders: [],
    });
    assert.equal(state.stock['burger-classic'], 3);
    // Items missing in the saved stock get their menu stock.
    assert.equal(state.stock['side-fries'], 60);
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

  it('uses the CURRENT stock from the state, not the menu stock', () => {
    const store = createStore(createInitialState(MENU, { version: 1, stock: { 'dessert-brownie': 1 }, orders: [] }));
    const actions = createActions(store, MENU, instantPaymentApi());
    actions.addOne('dessert-brownie');
    actions.addOne('dessert-brownie');
    assert.equal(getQuantity(store.getState().cart, 'dessert-brownie'), 1);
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

describe('checkout', () => {
  it('does nothing for an empty cart', async () => {
    const { actions, notifications } = setup();
    await actions.checkout();
    assert.equal(notifications.count, 0);
  });

  it('locks the cart while the payment is processing', async () => {
    const { store, actions } = setup();
    actions.addOne('burger-classic');

    const payment = actions.checkout(); // not awaited yet
    assert.equal(isCheckoutLocked(store.getState()), true);
    assert.equal(store.getState().notice, 'Processing payment of 9,90 € …');

    actions.addOne('side-fries'); // ignored while locked
    assert.equal(getQuantity(store.getState().cart, 'side-fries'), 0);

    await payment;
    assert.equal(isCheckoutLocked(store.getState()), false);
  });

  it('turns a successful payment into an order, empties the cart and deducts the stock', async () => {
    const { store, actions } = setup();
    actions.addOne('burger-classic');
    actions.addOne('burger-classic');
    actions.addOne('drink-cola');

    await actions.checkout();

    const state = store.getState();
    assert.equal(state.cart.lines.length, 0);
    assert.equal(state.orders.length, 1);
    assert.deepEqual(state.orders[0], {
      id: 'TX-TEST0001',
      paidAt: '2026-11-22T12:00:00.000Z',
      lines: [
        { itemId: 'burger-classic', name: 'Classic Smash Burger', quantity: 2, lineTotalCents: 1980 },
        { itemId: 'drink-cola', name: 'Cola 0.33 l', quantity: 1, lineTotalCents: 290 },
      ],
      itemCount: 3,
      subtotalCents: 2270,
      discountCents: 0,
      totalCents: 2270,
    });
    assert.equal(state.stock['burger-classic'], 38); // 40 − 2
    assert.equal(state.stock['drink-cola'], 47); // 48 − 1
    assert.deepEqual(state.checkout, { status: 'idle', error: null });
    assert.match(state.notice, /successful \(TX-TEST0001\)/);
  });

  it('keeps the cart and reports the error when the card is declined', async () => {
    const { store, actions } = setup(instantPaymentApi({ decline: true }));
    actions.addOne('side-fries');

    await actions.checkout();

    const state = store.getState();
    assert.equal(getQuantity(state.cart, 'side-fries'), 1);
    assert.deepEqual(state.orders, []);
    assert.equal(state.checkout.status, 'failed');
    assert.match(state.checkout.error ?? '', /declined/);
    assert.equal(state.notice, state.checkout.error);
  });

  it('charges only once when "Pay" is clicked twice', async () => {
    let charges = 0;
    const api = instantPaymentApi();
    /** @type {import('../src/services/paymentApi.js').PaymentApi} */
    const countingApi = {
      charge: (amountCents) => {
        charges += 1;
        return api.charge(amountCents);
      },
    };
    const { store, actions } = setup(countingApi);
    actions.addOne('drink-water');

    await Promise.all([actions.checkout(), actions.checkout()]);

    assert.equal(charges, 1);
    assert.equal(store.getState().orders.length, 1);
  });
});

describe('startNewDay', () => {
  it('refills the stock and clears cart and history', async () => {
    const { store, actions } = setup();
    actions.addOne('dessert-brownie');
    await actions.checkout();
    actions.addOne('drink-cola');

    actions.startNewDay();

    const state = store.getState();
    assert.deepEqual(state.stock, createInitialStock(MENU));
    assert.deepEqual(state.orders, []);
    assert.equal(state.cart.lines.length, 0);
  });
});
```

`tests/checkoutAndHistoryView.test.js`:

```js
/**
 * Tests for the pure templates in src/ui/checkoutView.js and src/ui/historyView.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkoutTemplate } from '../src/ui/checkoutView.js';
import { formatDateTime, historyTemplate } from '../src/ui/historyView.js';

const NBSP = ' ';

describe('checkoutTemplate', () => {
  it('renders nothing for an empty cart', () => {
    assert.equal(checkoutTemplate({ status: 'idle', error: null }, 0, true), '');
  });

  it('shows the amount on the pay button', () => {
    const html = checkoutTemplate({ status: 'idle', error: null }, 1629, false);
    assert.ok(html.includes(`Pay 16,29${NBSP}€`));
    assert.ok(html.includes('data-action="pay"'));
    assert.ok(!html.includes('aria-disabled'));
  });

  it('marks the button as busy while processing, without disabling it', () => {
    const html = checkoutTemplate({ status: 'processing', error: null }, 1629, false);
    assert.ok(html.includes('aria-disabled="true"'));
    assert.ok(!html.includes(' disabled'));
    assert.ok(html.includes('Processing payment'));
  });

  it('shows the (escaped) error after a failed payment', () => {
    const html = checkoutTemplate({ status: 'failed', error: 'Declined <b>now</b>' }, 990, false);
    assert.ok(html.includes('Declined &lt;b&gt;now&lt;/b&gt;'));
    assert.ok(html.includes(`Pay 9,90${NBSP}€`));
  });
});

describe('historyTemplate', () => {
  /** @type {import('../src/domain/orders.js').Order} */
  const order = {
    id: 'TX-TEST0001',
    paidAt: '2026-11-22T12:00:00.000Z',
    lines: [
      { itemId: 'burger-classic', name: 'Classic Smash Burger', quantity: 2, lineTotalCents: 1980 },
      { itemId: 'drink-cola', name: 'Cola 0.33 l', quantity: 1, lineTotalCents: 290 },
    ],
    itemCount: 3,
    subtotalCents: 2270,
    discountCents: 0,
    totalCents: 2270,
  };

  it('says so when there are no orders', () => {
    assert.match(historyTemplate([]), /No orders yet today/);
  });

  it('shows a summary and one list item per order', () => {
    const html = historyTemplate([order, { ...order, id: 'TX-TEST0002' }]);
    assert.ok(html.includes('2 orders · 6 items'));
    assert.ok(html.includes(`45,40${NBSP}€`)); // 2 × 2270
    assert.equal(html.match(/<li class="order">/g)?.length, 2);
  });

  it('lists the newest order first', () => {
    const html = historyTemplate([order, { ...order, id: 'TX-NEWEST' }]);
    assert.ok(html.indexOf('TX-NEWEST') < html.indexOf('TX-TEST0001'));
  });

  it('shows the lines and a machine-readable time', () => {
    const html = historyTemplate([order]);
    assert.ok(html.includes('2 × Classic Smash Burger, 1 × Cola 0.33 l'));
    assert.ok(html.includes('<time datetime="2026-11-22T12:00:00.000Z">'));
  });

  it('escapes names that come from storage', () => {
    const tampered = { ...order, lines: [{ ...order.lines[0], name: '<img src=x onerror=alert(1)>' }] };
    assert.ok(!historyTemplate([tampered]).includes('<img'));
  });
});

describe('formatDateTime', () => {
  it('formats an ISO timestamp the German way', () => {
    // The hour depends on the time zone of the machine, so we check the date part only.
    assert.match(formatDateTime('2026-11-22T12:00:00.000Z'), /^22\.11\.26, \d{2}:\d{2}$/);
  });
});
```

## Step 12: Try it in the browser

```bash
npm run dev
```

1. Open <http://localhost:5173/?payment=approve>. Add a burger, fries and a cola, then press
   **Pay 15,20 €**. For 1.5 seconds the spinner turns and the menu is greyed out and unclickable.
   Then the cart is empty, the notice confirms the payment, and the order appears in the history.
2. **Reload the page.** The order is still there.
3. Open <http://localhost:5173/?payment=decline>, add something and pay: the cart stays, the error
   appears above an active **Pay** button.
4. Back on `?payment=approve`, buy all 12 brownies. After the payment the brownie card says
   **Sold out** – and still does after a reload.
5. Open the developer tools → *Application* → *Local Storage* → `http://localhost:5173` and look at
   the `bitetrack:v1` entry. Change it to something invalid and reload: BiteTrack starts fresh
   instead of crashing.
6. Press **Start a new day** to refill the stock.
7. **Keyboard test:** tab to **Pay** and press `Enter`. The focus stays on the button while
   processing and moves to "Your order" when the cart is emptied.

From the console:

```js
bitetrack.actions.addOne('burger-classic');
await bitetrack.actions.checkout();   // top-level await works in the console
bitetrack.getState().orders.at(-1);
```

## Checkpoint

```text
bitetrack/
├── index.html                       (changed: checkout, history)
├── src/
│   ├── domain/
│   │   └── orders.js                (new)
│   ├── main.js                      (rewritten)
│   ├── services/                    (new)
│   │   ├── paymentApi.js
│   │   └── persistence.js
│   ├── store/
│   │   └── actions.js               (rewritten)
│   ├── styles/
│   │   ├── components.css           (changed)
│   │   └── layout.css               (changed)
│   └── ui/
│       ├── checkoutView.js          (new)
│       ├── historyView.js           (new)
│       └── menuView.js              (changed: focus keys)
└── tests/
    ├── actions.test.js              (rewritten)
    ├── checkoutAndHistoryView.test.js (new)
    ├── orders.test.js               (new)
    ├── paymentApi.test.js           (new)
    └── persistence.test.js          (new)
```

- [ ] All seven checks from Step 12 work.
- [ ] `npm test` reports 133 passing tests; `npm run build` succeeds.
- [ ] You can explain why a double click on **Pay** charges only once.
- [ ] You can explain what happens on the call stack, in the microtask queue and in the task queue
      between the click on **Pay** and the success message.

```bash
git add .
git commit -m "Step 06: async checkout with mock payments, order history and localStorage"
```

## Exercises

1. **Persist the open cart**, so a reload does not lose an unpaid order. (Add `cart` to
   `PersistedData`, validate it in `parsePersistedData`, bump the version to 2.)
2. **Sync tabs**: listen to the `storage` event and reload the state when another tab saves.
3. **Cash payments**: a second button that skips the payment API and always succeeds.

## Further reading

- [The JavaScript event loop and promises](../concepts/event-loop-and-promises.md)
- [async/await and error handling](../concepts/async-await-and-error-handling.md)
- [Web Storage and serialization](../concepts/web-storage-and-serialization.md)
- [Architecture overview](../concepts/architecture-overview.md) – the finished picture
