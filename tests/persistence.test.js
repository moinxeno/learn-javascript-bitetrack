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
