# async/await and error handling

> Used in: [Step 06](../build/06-async-checkout-and-storage.md)

## The question

The checkout has to wait for the payment, may fail in an expected way (card declined) or an
unexpected way (a bug, an outage), and must never leave the app stuck in "Processing …".
How do you write that without a tangle of callbacks?

## Mental model

`async` and `await` are syntax on top of promises:

- An **`async` function always returns a promise.** `return x` fulfils it with `x`; `throw e` rejects
  it with `e`.
- **`await promise` pauses the async function** (not the thread!) until the promise settles. If it
  fulfils, `await` evaluates to the value. If it rejects, `await` **throws** the error at that line.

Because rejections become exceptions, the normal `try … catch … finally` works for asynchronous
code:

```js
async function checkout() {
  try {
    const receipt = await paymentApi.charge(1629);   // may throw after 1.5 s
    showSuccess(receipt);
  } catch (error) {
    showError(error);
  } finally {
    hideSpinner();   // runs in both cases
  }
}
```

The same with `.then` chains, for comparison:

```js
function checkout() {
  return paymentApi
    .charge(1629)
    .then((receipt) => showSuccess(receipt))
    .catch((error) => showError(error))
    .finally(() => hideSpinner());
}
```

Both are equivalent. `await` reads top to bottom, like synchronous code, and lets you use normal
variables, `if` and loops between the asynchronous steps.

## Minimal example: custom error classes

Not every error is the same. A declined card is part of normal business; a `TypeError` is a bug.
A subclass of `Error` lets you tell them apart:

```js
export class PaymentDeclinedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PaymentDeclinedError';
  }
}

try {
  await paymentApi.charge(990);
} catch (error) {
  if (error instanceof PaymentDeclinedError) {
    showMessageToCustomer(error.message);   // expected
  } else {
    console.error(error);                   // unexpected: log it for the developer
    showMessageToCustomer('Payment failed. Please try again.');
  }
}
```

Setting `this.name` makes stack traces and `console.error` output readable.

## How BiteTrack uses it

`actions.checkout()` in `src/store/actions.js`:

1. **Synchronous guard and lock** – return early if a payment is already running or the cart is
   empty; otherwise set `checkout.status = 'processing'`. No `await` happens before this, so a double
   click cannot start two payments (tested: *charges only once when "Pay" is clicked twice*).
2. **`try { await paymentApi.charge(…) }`** – on success, one `setState` creates the order, empties
   the cart, deducts the stock and unlocks the checkout.
3. **`catch (error)`** – one `setState` unlocks the checkout with `status: 'failed'` and a message.
   `PaymentDeclinedError` shows its own message; anything else is logged with `console.error` and
   replaced by a generic message.
4. **Every path unlocks.** The success path and the `catch` both leave `processing`. (A `finally`
   would be the tool if there were cleanup common to both – here each path sets a different status.)

In the click handler, `void actions.checkout();` makes it explicit that we deliberately do not
`await` the promise: all outcomes end up in the store, and the subscribers render them.

In the tests, `async` test functions and `assert.rejects` do the waiting:

```js
it('rejects with a PaymentDeclinedError when the payment is declined', async () => {
  await assert.rejects(api.charge(990), PaymentDeclinedError);
});
```

## Common pitfalls

- **Forgetting `await`.** `const receipt = paymentApi.charge(990);` gives you a *promise*, not a
  receipt, and errors escape your `try`. The editor's type checker often catches this.
- **Unhandled rejections.** A rejected promise that nobody catches logs
  "Uncaught (in promise)" in the browser and **terminates the process** in Node. Every promise
  needs a `catch` somewhere – in BiteTrack, inside the action itself.
- **Leaving the UI stuck.** If an error path forgets to reset the "processing" state, the app hangs
  forever. Make sure *every* path (success, expected error, unexpected error) ends in a stable state.
- **Sequential awaits by accident.** `await a(); await b();` runs one after the other. If they are
  independent, run them in parallel: `await Promise.all([a(), b()])`.
- **Double submission.** Users click twice, especially when something is slow. Lock synchronously
  before the first `await` and reflect the lock in the UI (`aria-disabled`, `inert`).
- **`disabled` on the focused button.** Disabling the button that was just pressed drops the
  keyboard focus to `<body>`. BiteTrack uses `aria-disabled="true"` plus the action lock instead.
- **Catching too much.** `catch (error) {}` that swallows everything hides bugs. Handle what you
  expect, log the rest.
