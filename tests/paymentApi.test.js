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
