/**
 * Inspect the BiteTrack menu from the terminal.
 *
 * Run it with:  npm run inspect:menu
 *
 * This script imports the very same modules the browser uses.
 * That only works because package.json declares "type": "module",
 * which tells Node to treat this .js file as an ES module.
 */
import { CATEGORIES, MENU } from '../src/data/menu.js';
import { formatCents } from '../src/domain/money.js';

console.log('=== 1. The menu as a table ===');

/** @type {Array<{ id: string, name: string, category: string, price: string, vat: string, stock: number }>} */
const rows = [];
for (const item of MENU) {
  rows.push({
    id: item.id,
    name: item.name,
    category: item.category,
    price: formatCents(item.priceCents),
    // 0.07 * 100 is 7.000000000000001 in JavaScript, so we round.
    vat: `${Math.round(item.taxRate * 100)} %`,
    stock: item.stock,
  });
}
console.table(rows);

console.log('\n=== 2. Primitives are copied ===');

const burger = MENU[0];
let price = burger.priceCents;
price = price + 100;
console.log('local copy of the price:', price);
console.log('price in the menu:      ', burger.priceCents);

console.log('\n=== 3. Objects are shared by reference ===');

const sameBurger = MENU[0];
const copiedBurger = { ...MENU[0] };
console.log('sameBurger === MENU[0]:            ', sameBurger === MENU[0]);
console.log('copiedBurger === MENU[0]:          ', copiedBurger === MENU[0]);
console.log('copiedBurger.tags === MENU[0].tags:', copiedBurger.tags === MENU[0].tags);

console.log('\n=== 4. The menu is frozen ===');

try {
  // @ts-expect-error -- deliberate: we want to see the runtime error.
  burger.priceCents = 0;
} catch (error) {
  if (error instanceof TypeError) {
    console.log('TypeError:', error.message);
  } else {
    throw error;
  }
}
console.log('price is still:', formatCents(burger.priceCents));

console.log('\n=== 5. A first look at the inventory ===');

let soldOut = 0;
let unitsInTruck = 0;
for (const item of MENU) {
  unitsInTruck = unitsInTruck + item.stock;
  if (item.stock === 0) {
    soldOut = soldOut + 1;
    console.log(`sold out: ${item.name}`);
  }
}
console.log(`${MENU.length} items in ${CATEGORIES.length} categories, ${soldOut} sold out, ${unitsInTruck} units in the truck.`);
