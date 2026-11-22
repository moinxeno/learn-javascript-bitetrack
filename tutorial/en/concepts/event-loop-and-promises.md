# The JavaScript event loop and promises

> Used in: [Step 06](../build/06-async-checkout-and-storage.md)

## The question

JavaScript runs on a single thread. Yet while BiteTrack waits 1.5 seconds for the payment, the
spinner turns, the page scrolls and the screen reader announces "Processing payment". Who does the
waiting – and why does `await` not freeze the page?

## Mental model

The JavaScript engine can only do one thing at a time. Around it, the browser (or Node) provides
helpers that *can* wait: timers, network, user input. They are coordinated by the **event loop**:

```text
┌──────────────── JavaScript engine ─────────────────┐
│  Call stack: the code that is running right now    │
└───────────────────────────▲────────────────────────┘
                            │ 1. run until the stack is empty
                            │ 2. run ALL microtasks
                            │ 3. let the browser render (if needed)
                            │ 4. take ONE task, go to 1
        ┌───────────────────┴──────────────────┐
        │ Microtask queue: promise callbacks,   │  ← drained completely, every time
        │ code after `await`, queueMicrotask    │
        └───────────────────────────────────────┘
        ┌───────────────────────────────────────┐
        │ Task queue: timers, clicks, network   │  ← one per loop turn
        │ events, …                             │
        └───────────────────────────────────────┘
                            ▲
        Browser / Node APIs (setTimeout, fetch, …) do the
        waiting OUTSIDE the engine and queue a task when done.
```

Key consequences:

- **Long synchronous code blocks everything**: no clicks, no rendering, no timers – until it is done.
- **Waiting costs nothing**: `setTimeout(resolve, 1500)` hands the timer to the browser and returns
  immediately. For 1.5 seconds the engine is free to handle other events and render the spinner.
- **Microtasks run before the next task and before rendering.** Promise callbacks are therefore
  "soon", but always after the current code has finished.

## Minimal example

Predict the output before you read it:

```js
console.log('1 sync start');
setTimeout(() => console.log('5 timeout (task)'), 0);
Promise.resolve().then(() => console.log('3 promise (microtask)'));
queueMicrotask(() => console.log('4 queueMicrotask'));
(async () => {
  console.log('2 inside async, before await');
  await null;
  console.log('4b after await (microtask)');
})();
console.log('2b sync end');
```

Output (run in Node 26; browsers follow the same rules and print the same order):

```text
1 sync start
2 inside async, before await
2b sync end
3 promise (microtask)
4 queueMicrotask
4b after await (microtask)
5 timeout (task)
```

- An `async` function runs **synchronously until its first `await`**.
- `setTimeout(…, 0)` does not mean "now" – it means "as a task, after all microtasks".

## Promises

A **promise** is an object representing a value that will exist later. It is in one of three states:

```text
            ┌──► fulfilled (with a value)
pending ────┤
            └──► rejected  (with an error)
```

Once settled, it never changes again. You react to it with `.then(onFulfilled)`,
`.catch(onRejected)` and `.finally(onSettled)` – or with `await` (see
[async/await and error handling](./async-await-and-error-handling.md)).

To turn a callback-based API into a promise, use the constructor. BiteTrack's `wait` does exactly
that:

```js
export function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);   // the browser calls resolve after ms milliseconds
  });
}
```

The function passed to `new Promise` (the *executor*) runs immediately. It receives `resolve` and
`reject`; calling one of them settles the promise.

## How BiteTrack uses it

The checkout, step by step through the event loop:

| Turn | What runs | Visible result |
|---|---|---|
| Task: click on "Pay" | `actions.checkout()` runs synchronously up to `await paymentApi.charge(…)`: it locks the checkout with `setState`, subscribers render the spinner and set `inert`. `charge` starts the timer and returns a pending promise. The click handler returns. | – |
| Render | The browser paints. | Spinner, greyed-out menu, "Processing payment …" |
| ~1.5 s of tasks | Other events can run (scrolling, animations). Clicks on the menu are blocked by `inert` and by the action lock. | Spinner keeps turning |
| Task: timer fires | `resolve()` is called → microtask queued. | – |
| Microtasks | The code after `await` continues: `setState` with the order, subscribers render. | Empty cart, new order in the history |

The important line in `actions.js` is the comment *"No `await` before the lock is set"*: everything
before the first `await` runs in the same task, so no second click can slip in between the check
and the lock.

## Common pitfalls

- **Expecting `setTimeout(fn, 0)` to run before promise callbacks.** It runs after all microtasks.
- **Busy waiting.** `while (Date.now() < end) {}` blocks the page completely. Always wait with a
  timer or an event.
- **Forgetting that code after `await` runs later.** State may have changed meanwhile – that is why
  our updaters read the *current* state (`store.setState((state) => …)`) instead of a copy taken
  before the `await`.
- **Endless microtasks.** A promise chain that keeps queuing microtasks starves rendering just like
  a long loop, because the queue is drained completely before the browser paints.
- **Timer precision.** Delays are minimums, not guarantees. Background tabs throttle timers to once
  per second or less.
