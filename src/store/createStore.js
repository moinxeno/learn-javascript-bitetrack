/**
 * A tiny observable store.
 *
 * It holds ONE value (the state), lets you replace it with an updater
 * function, and notifies every subscriber after each change.
 *
 * `state` and `listeners` are local variables of createStore. The returned
 * functions can see them (they are closures), nobody else can: the only way
 * to change the state is setState, so every change notifies the listeners.
 */

/**
 * @template TState
 * @callback Listener
 * @param {TState} state          The new state.
 * @param {TState} previousState  The state before the change.
 * @returns {void}
 */

/**
 * @template TState
 * @typedef {object} Store
 * @property {() => TState} getState
 * @property {(updater: (state: TState) => TState) => void} setState
 * @property {(listener: Listener<TState>) => () => void} subscribe
 */

/**
 * Creates a store.
 *
 * @template TState
 * @param {TState} initialState
 * @returns {Store<TState>}
 */
export function createStore(initialState) {
  let state = initialState;
  /** @type {Set<Listener<TState>>} */
  const listeners = new Set();

  return {
    getState() {
      return state;
    },

    setState(updater) {
      const previousState = state;
      const nextState = updater(previousState);
      if (Object.is(nextState, previousState)) {
        return; // Nothing changed: nobody needs to know.
      }
      state = nextState;
      // Copy first, so listeners that (un)subscribe during the loop cannot disturb it.
      for (const listener of [...listeners]) {
        listener(state, previousState);
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
