/**
 * Money helpers.
 *
 * BiteTrack stores every amount as an integer number of euro cents.
 * Integers are exact in JavaScript; decimal fractions like 0.1 are not.
 * We only turn cents into a "9,90 €" string at the very last moment,
 * when we show the amount to a human.
 */

/**
 * The truck sells in Germany, so amounts are formatted the German way
 * ("9,90 €"), even though the code and the tutorial are written in English.
 */
const LOCALE = 'de-DE';

/**
 * Creating an Intl.NumberFormat is comparatively expensive,
 * so we create it once when the module is first imported and reuse it.
 */
const euroFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
});

/**
 * Formats an integer amount of euro cents for display.
 *
 * Note: the result contains a non-breaking space (U+00A0) between
 * the number and the euro sign, not a normal space.
 *
 * @example
 * formatCents(990); // "9,90 €"
 *
 * @param {number} cents  Amount in integer euro cents.
 * @returns {string}      The formatted amount, e.g. "9,90 €".
 * @throws {TypeError}    If `cents` is not an integer.
 */
export function formatCents(cents) {
  if (!Number.isInteger(cents)) {
    throw new TypeError(`formatCents expects an integer number of cents, received: ${cents}`);
  }
  return euroFormatter.format(cents / 100);
}
