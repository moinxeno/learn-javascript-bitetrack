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
