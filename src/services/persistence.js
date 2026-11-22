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
