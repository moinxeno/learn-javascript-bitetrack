/**
 * BiteTrack menu data.
 *
 * This module contains data, the JSDoc types that describe it and one tiny
 * helper that freezes each item. It has no dependencies, so it runs unchanged
 * in Node (scripts/inspect-menu.js) and in the browser (src/main.js).
 *
 * All prices are GROSS prices (VAT included) in integer euro cents.
 * Example: 990 means 9,90 €.
 */

/**
 * VAT rates used in a German food truck.
 * Takeaway food is taxed at the reduced rate, beverages at the standard rate.
 *
 * @readonly
 * @enum {number}
 */
export const TAX_RATES = Object.freeze({
  REDUCED: 0.07,
  STANDARD: 0.19,
});

/**
 * @typedef {'burgers' | 'sides' | 'drinks' | 'desserts'} MenuCategory
 */

/**
 * All menu categories in the order they are shown to the customer.
 *
 * @type {ReadonlyArray<MenuCategory>}
 */
export const CATEGORIES = Object.freeze(['burgers', 'sides', 'drinks', 'desserts']);

/**
 * @typedef {'vegan' | 'vegetarian' | 'spicy' | 'contains-nuts'} DietaryTag
 */

/**
 * A single dish or drink on the menu.
 *
 * @typedef {object} MenuItem
 * @property {string} id               Stable, unique identifier (never shown to customers).
 * @property {string} name             Display name.
 * @property {string} description      Short description for the menu card.
 * @property {MenuCategory} category   Category the item belongs to.
 * @property {number} priceCents       Gross price in integer euro cents.
 * @property {number} taxRate          VAT rate contained in the gross price (see TAX_RATES).
 * @property {number} stock            Units currently in the truck (inventory).
 * @property {ReadonlyArray<DietaryTag>} tags  Dietary information.
 */

/**
 * Freezes one menu item and its tags array, then returns it.
 *
 * Object.freeze is shallow: freezing the item does not freeze the tags
 * array inside it. This helper freezes both, so we cannot forget it.
 * The JSDoc @param type also lets the editor check every item literal:
 * a typo such as category: 'burger' or tags: ['vegtarian'] is underlined.
 *
 * @param {MenuItem} item  A freshly written item literal.
 * @returns {Readonly<MenuItem>} The same object, now frozen.
 */
function defineItem(item) {
  Object.freeze(item.tags);
  return Object.freeze(item);
}

/**
 * The complete menu.
 *
 * The array and every item in it are frozen. Because ES modules always run
 * in strict mode, an accidental assignment like `MENU[0].priceCents = 0`
 * throws a TypeError instead of silently changing our prices.
 *
 * @type {ReadonlyArray<Readonly<MenuItem>>}
 */
export const MENU = Object.freeze([
  defineItem({
    id: 'burger-classic',
    name: 'Classic Smash Burger',
    description: 'Two smashed beef patties, cheddar, pickles, house sauce.',
    category: 'burgers',
    priceCents: 990,
    taxRate: TAX_RATES.REDUCED,
    stock: 40,
    tags: [],
  }),
  defineItem({
    id: 'burger-halloumi',
    name: 'Grilled Halloumi Burger',
    description: 'Grilled halloumi, roasted peppers, rocket, honey-mustard.',
    category: 'burgers',
    priceCents: 1050,
    taxRate: TAX_RATES.REDUCED,
    stock: 25,
    tags: ['vegetarian'],
  }),
  defineItem({
    id: 'burger-black-bean',
    name: 'Black Bean Chipotle Burger',
    description: 'Black bean patty, chipotle mayo, pickled onions, lettuce.',
    category: 'burgers',
    priceCents: 1090,
    taxRate: TAX_RATES.REDUCED,
    stock: 20,
    tags: ['vegan', 'spicy'],
  }),
  defineItem({
    id: 'side-fries',
    name: 'Hand-Cut Fries',
    description: 'Skin-on potatoes, sea salt, served with ketchup.',
    category: 'sides',
    priceCents: 390,
    taxRate: TAX_RATES.REDUCED,
    stock: 60,
    tags: ['vegan'],
  }),
  defineItem({
    id: 'side-sweet-potato',
    name: 'Sweet Potato Fries',
    description: 'Crispy sweet potato fries with smoked paprika dip.',
    category: 'sides',
    priceCents: 450,
    taxRate: TAX_RATES.REDUCED,
    stock: 0,
    tags: ['vegetarian'],
  }),
  defineItem({
    id: 'side-slaw',
    name: 'Lime Coleslaw',
    description: 'Crunchy cabbage and carrot slaw with lime and peanuts.',
    category: 'sides',
    priceCents: 350,
    taxRate: TAX_RATES.REDUCED,
    stock: 15,
    tags: ['vegan', 'contains-nuts'],
  }),
  defineItem({
    id: 'drink-lemonade',
    name: 'House Lemonade 0.4 l',
    description: 'Freshly squeezed lemons, mint, a touch of cane sugar.',
    category: 'drinks',
    priceCents: 350,
    taxRate: TAX_RATES.STANDARD,
    stock: 30,
    tags: ['vegan'],
  }),
  defineItem({
    id: 'drink-cola',
    name: 'Cola 0.33 l',
    description: 'Ice-cold glass bottle.',
    category: 'drinks',
    priceCents: 290,
    taxRate: TAX_RATES.STANDARD,
    stock: 48,
    tags: ['vegan'],
  }),
  defineItem({
    id: 'drink-water',
    name: 'Sparkling Water 0.5 l',
    description: 'Regional mineral water.',
    category: 'drinks',
    priceCents: 250,
    taxRate: TAX_RATES.STANDARD,
    stock: 48,
    tags: ['vegan'],
  }),
  defineItem({
    id: 'dessert-brownie',
    name: 'Salted Caramel Brownie',
    description: 'Fudgy chocolate brownie with a salted caramel swirl.',
    category: 'desserts',
    priceCents: 380,
    taxRate: TAX_RATES.REDUCED,
    stock: 12,
    tags: ['vegetarian'],
  }),
]);
