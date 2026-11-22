# Web Storage and serialization

> Used in: [Step 06](../build/06-async-checkout-and-storage.md)

## The question

After a reload, BiteTrack still knows today's orders and which items are sold out. Where is that
stored, what can go wrong, and why does the loading code look so suspicious of its own data?

## Mental model

The **Web Storage API** gives every **origin** (scheme + host + port, e.g. `http://localhost:5173`)
two small key-value stores:

| | `localStorage` | `sessionStorage` |
|---|---|---|
| Lifetime | until deleted (by code, the user or the browser) | until the tab is closed |
| Shared between tabs | yes, all tabs of the origin | no, one per tab |
| Typical size limit | about 5 MB per origin | about 5 MB per origin |

The API is tiny and **synchronous**:

```js
localStorage.setItem('key', 'value');   // store
localStorage.getItem('key');            // 'value', or null if missing
localStorage.removeItem('key');         // delete
```

Both keys and values are **strings**. Everything else has to be **serialized** – turned into a
string – and parsed back. JSON is the usual format:

```text
JavaScript object ──JSON.stringify──► string ──setItem──► storage
JavaScript object ◄──JSON.parse────── string ◄──getItem── storage
```

## Minimal example

```js
const data = { version: 1, orders: [{ id: 'TX-1', totalCents: 990 }] };
localStorage.setItem('demo', JSON.stringify(data));

const loaded = JSON.parse(localStorage.getItem('demo') ?? 'null');
loaded.orders[0].totalCents;   // 990
loaded === data;               // false – a new object, not the original
```

### What JSON keeps – and what it loses

```js
JSON.stringify({
  when: new Date('2026-11-22T12:00:00Z'),
  nothing: undefined,
  list: new Set([1]),
  map: new Map([[1, 2]]),
  fn() {},
  nan: NaN,
});
// '{"when":"2026-11-22T12:00:00.000Z","list":{},"map":{},"nan":null}'
```

- `Date` becomes a **string** – after parsing it is no longer a `Date`.
- `undefined` properties and functions **disappear**.
- `Set` and `Map` become **empty objects**.
- `NaN` and `Infinity` become `null`.

That is why BiteTrack stores only plain data: strings, integers, arrays and plain objects. The
payment time is stored as an ISO string (`paidAt`) from the start, so nothing changes in the round
trip.

## Treat stored data as untrusted input

What comes back from storage may be:

- from an **older version** of your app with a different format,
- **corrupted** (half-written, edited by hand),
- **tampered with** – anybody can change it in the developer tools (*Application → Local Storage*).

So loading is parsing **and validating**. `parsePersistedData` in `src/services/persistence.js`:

1. returns `null` for a missing key,
2. catches `JSON.parse` errors,
3. checks the version number,
4. checks every field it relies on (integers that are not negative, a parseable date, …),
5. returns `null` for anything unexpected – the app then starts fresh instead of crashing.

And because the history is rendered with `innerHTML`, every stored string still goes through
`escapeHtml` (see [rendering strategies](./dom-tree-and-rendering-strategies.md)).

## How BiteTrack uses it

| Decision | Reason |
|---|---|
| Key `bitetrack:v1` plus `version: 1` inside | A future format can use `bitetrack:v2` and migrate the old data. |
| Stores `stock` and `orders`, not the open cart | The history and the inventory must survive; an unpaid cart is a deliberate exercise for you. |
| Saving is a **subscriber** | `if (state.orders !== previousState.orders || state.stock !== previousState.stock) persistence.save(…)` – thanks to immutability, saving happens exactly when the data changed. |
| Storage is passed in (`createPersistence(storage)`) | The tests use `createMemoryStorage()`; Node has no `window.localStorage`. |
| Every storage call is wrapped in `try…catch` | `setItem` throws `QuotaExceededError` when the storage is full; even *reading* `window.localStorage` can throw a `SecurityError` when site data is blocked. BiteTrack then works without memory. |

## Common pitfalls

- **Storing objects directly.** `localStorage.setItem('cart', cart)` stores the string
  `"[object Object]"`. Always `JSON.stringify`.
- **`JSON.parse(null)`.** `getItem` returns `null` for a missing key, and `JSON.parse(null)` returns
  `null` (it converts the argument to the string `"null"`). Handle "missing" explicitly.
- **Sensitive data.** Any script on the page can read `localStorage`, including injected ones. Never
  store passwords, tokens or payment details. BiteTrack stores no card data at all.
- **Large or frequent writes.** The API is synchronous and blocks the main thread. Save only when
  data changed – our subscriber does exactly that.
- **Multiple tabs.** Two BiteTrack tabs share one `localStorage` but have separate stores in memory;
  the last one to save wins. The `storage` event (`window.addEventListener('storage', …)`) tells a
  tab when *another* tab changed a key – a good extension exercise.
- **Private browsing and quotas.** Storage may be smaller, cleared at the end of the session, or
  unavailable. Code must keep working without it.
