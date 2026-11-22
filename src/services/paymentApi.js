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
