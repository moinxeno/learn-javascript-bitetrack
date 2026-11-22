/**
 * Test helper: freezes an object and everything inside it.
 *
 * We freeze the inputs of our tests. Test files are ES modules and
 * therefore run in strict mode, so if a function under test tried to
 * mutate its input, the assignment would throw a TypeError and the
 * test would fail. That turns "does not mutate its arguments" into
 * something we can actually check.
 *
 * This file is not picked up as a test: Node's test runner only runs
 * files whose names match patterns like `*.test.js`.
 *
 * @template T
 * @param {T} value
 * @returns {T} The same value, now deeply frozen.
 */
export function deepFreeze(value) {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
  }
  return value;
}
