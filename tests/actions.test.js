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
