/**
 * Menu view: renders the menu with document.createElement (via `el`).
 *
 * Building nodes is more verbose than writing an HTML string, but it is
 * safe by construction: every text ends up in a text node.
 */
import { isInStock } from '../domain/inventory.js';
import { formatCents } from '../domain/money.js';
import { el } from './dom.js';

/** @typedef {import('../data/menu.js').MenuItem} MenuItem */
/** @typedef {import('../data/menu.js').MenuCategory} MenuCategory */
/** @typedef {import('../data/menu.js').DietaryTag} DietaryTag */

/** @type {Readonly<Record<MenuCategory, string>>} */
const CATEGORY_TITLES = Object.freeze({
  burgers: 'Burgers',
  sides: 'Sides',
  drinks: 'Drinks',
  desserts: 'Desserts',
});

/** @type {Readonly<Record<DietaryTag, string>>} */
const TAG_LABELS = Object.freeze({
  vegan: 'Vegan',
  vegetarian: 'Vegetarian',
  spicy: 'Spicy',
  'contains-nuts': 'Contains nuts',
});

/**
 * Creates the card for one menu item.
 *
 * The add button carries `data-action` and `data-item-id`. No listener is
 * attached here: ONE listener on the whole menu (event delegation, Step 04)
 * reads these attributes. `data-focus-key` (Step 06) lets the focus survive
 * a re-render of the menu when the stock changes.
 *
 * @param {Readonly<MenuItem>} item
 * @returns {HTMLLIElement}
 */
export function createMenuCard(item) {
  const available = isInStock(item);

  const tags = el(
    'ul',
    { class: 'tag-list', 'aria-label': 'Dietary information' },
    item.tags.map((tag) => el('li', { class: `tag tag--${tag}` }, [TAG_LABELS[tag]])),
  );

  const button = available
    ? el('button', {
        type: 'button',
        class: 'button',
        'data-action': 'add',
        'data-item-id': item.id,
        'data-focus-key': `add:${item.id}`,
      }, [
        'Add',
        el('span', { class: 'visually-hidden' }, [` ${item.name}`]),
      ])
    : el('button', { type: 'button', class: 'button', disabled: true }, ['Sold out']);

  const card = el('article', { class: available ? 'menu-card' : 'menu-card menu-card--sold-out' }, [
    el('h4', { class: 'menu-card__name' }, [item.name]),
    el('p', { class: 'menu-card__description' }, [item.description]),
    tags,
    el('div', { class: 'menu-card__footer' }, [
      el('data', { class: 'menu-card__price', value: item.priceCents }, [formatCents(item.priceCents)]),
      button,
    ]),
  ]);

  return el('li', {}, [card]);
}

/**
 * Renders all categories with their items into `container`,
 * replacing whatever was there before.
 *
 * @param {HTMLElement} container
 * @param {ReadonlyArray<Readonly<MenuItem>>} menu
 * @param {ReadonlyArray<MenuCategory>} categories  Display order.
 * @returns {void}
 */
export function renderMenu(container, menu, categories) {
  const sections = categories.map((category) => {
    const items = menu.filter((item) => item.category === category);
    const headingId = `category-${category}`;
    return el('section', { class: 'menu-category', 'aria-labelledby': headingId }, [
      el('h3', { class: 'menu-category__title', id: headingId }, [CATEGORY_TITLES[category]]),
      el('ul', { class: 'menu-grid' }, items.map(createMenuCard)),
    ]);
  });

  container.replaceChildren(...sections);
}
