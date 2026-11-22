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
