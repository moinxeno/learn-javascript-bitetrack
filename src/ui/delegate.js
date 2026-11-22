/**
 * Event delegation in one function.
 *
 * Instead of attaching a listener to every button, we attach ONE listener
 * to a container that never gets replaced. Clicks on the buttons inside
 * bubble up to the container; `closest()` finds out which button
 * (if any) the click started in.
 *
 * Because the container stays, the listener survives every re-render,
 * and buttons that are created later work automatically.
 */

/**
 * Calls `handler` for `eventType` events that start inside an element
 * matching `selector` within `root`.
 *
 * @example
 * delegate(menuContainer, 'click', 'button[data-action="add"]', (event, button) => {
 *   console.log(button.dataset.itemId);
 * });
 *
 * @param {HTMLElement} root           The container that receives the bubbling events.
 * @param {string} eventType           e.g. 'click'. Must be an event that bubbles.
 * @param {string} selector            CSS selector for the elements we care about.
 * @param {(event: Event, matchedElement: HTMLElement) => void} handler
 * @returns {() => void}               Call it to remove the listener again.
 */
export function delegate(root, eventType, selector, handler) {
  /** @param {Event} event */
  function listener(event) {
    // The target is the innermost element, e.g. the <span> inside a <button>.
    if (!(event.target instanceof Element)) {
      return;
    }
    // Walk up from the target to the nearest element that matches the selector.
    const matchedElement = event.target.closest(selector);
    // Ignore matches outside our container (closest() can walk past `root`).
    if (matchedElement instanceof HTMLElement && root.contains(matchedElement)) {
      handler(event, matchedElement);
    }
  }

  root.addEventListener(eventType, listener);
  return () => root.removeEventListener(eventType, listener);
}
