# Primitive Werte vs. Referenzen

> Verwendet in: [Step 01](../build/01-manual-setup-and-primitives.md) · Grundlage für Step 02 (unveränderliche Updates)

## Die Frage

Warum lässt `let price = burger.priceCents; price += 100;` das Menü unberührt, während
`const copy = { ...burger }` das Array `tags` immer noch mit dem Original teilt? Und warum hält
`const` niemanden davon ab, ein Objekt zu verändern?

## Denkmodell

JavaScript kennt zwei Arten von Werten.

**Primitive Werte** – sieben Typen: `string`, `number`, `bigint`, `boolean`, `undefined`, `null`,
`symbol`. Sie sind **unveränderlich**: Aus `990` kann nie `991` werden; du kannst nur eine *andere*
Zahl in eine Variable legen. Beim Zuweisen eines primitiven Werts wird der Wert kopiert.

**Objekte** – alles andere: einfache Objekte, Arrays, Funktionen, Datumswerte, Maps …
Eine Variable *enthält* das Objekt nicht. Sie enthält eine **Referenz** – stell sie dir als Adresse
des Objekts im Speicher vor. Beim Zuweisen eines Objekts wird die **Adresse** kopiert, nicht das
Objekt.

```text
const a = { priceCents: 990 };        a ──┐
const b = a;                          b ──┴──► { priceCents: 990 }

const c = { ...a };                   c ─────► { priceCents: 990 }   (ein neues Objekt)
```

Zwei Folgen:

1. **Geteilte Veränderung.** Eine Änderung am Objekt über `b` ist auch über `a` sichtbar – es gibt
   nur ein Objekt.
2. **Vergleich der Identität.** `===` vergleicht bei Objekten Adressen: `a === b` ist `true`,
   `a === c` ist `false`, obwohl `c` gleich aussieht.

> Genau genommen kopiert JavaScript immer den Wert einer Variablen („pass by value“). Bei Objekten
> *ist* dieser Wert eine Referenz. Das nennt man manchmal „call by sharing“.

## Minimalbeispiel

```js
let price = 990;
let newPrice = price;
newPrice = newPrice + 100;
console.log(price, newPrice); // 990 1090  ← primitive Werte sind unabhängig

const item = { tags: ['vegan'] };
const sameItem = item;
sameItem.tags.push('spicy');
console.log(item.tags);        // ['vegan', 'spicy']  ← ein Objekt, zwei Namen

const copy = { ...item };      // flache Kopie
console.log(copy === item);            // false – neues äußeres Objekt
console.log(copy.tags === item.tags);  // true  – das innere Array wird geteilt!
```

### `const` ist nicht `freeze`

```js
const order = { total: 0 };
order.total = 990;  // erlaubt: das Objekt ändert sich, die Bindung nicht
order = {};         // TypeError: die Bindung ist konstant
```

`const` schützt die **Variable** (sie zeigt immer auf dasselbe Objekt).
`Object.freeze` schützt das **Objekt** (seine Eigenschaften können sich nicht ändern). Keins der
beiden folgt aus dem anderen.

### Einfrieren ist flach

`Object.freeze(item)` friert die Eigenschaften von `item` ein. Enthält eine Eigenschaft ein weiteres
Objekt (wie `tags`), ist dieses innere Objekt weiterhin veränderbar. Du musst es ebenfalls
einfrieren – genau das macht `defineItem` in `src/data/menu.js`.

## So nutzt BiteTrack das

`npm run inspect:menu` führt jeden Punkt vor:

| Abschnitt | Zeigt |
|---|---|
| 2. Primitives are copied | `price` ändert sich, `burger.priceCents` bleibt 990. |
| 3. Objects are shared by reference | `sameBurger === MENU[0]` ist `true`; die Spread-Kopie ist ein neues Objekt, teilt aber `tags`. |
| 4. The menu is frozen | Das Schreiben in eine eingefrorene Eigenschaft wirft im Strict Mode einen Fehler. |

Ab Step 02 wird aus diesem Wissen eine Designregel: **Wir verändern Zustand nie – wir erzeugen neue
Objekte.** Dann sagt uns `oldCart !== newCart` billig, dass sich etwas geändert hat. Das ist die
Grundlage für den Store in Step 05.

## Typische Stolperfallen

- **Versehentlich geteilter Zustand.** Übergibst du ein Objekt an eine Funktion und veränderst es
  dort, änderst du auch das Objekt des Aufrufers.
- **Glauben, Spread sei eine tiefe Kopie.** `{ ...obj }` und `[...arr]` kopieren eine Ebene. Für
  eine echte tiefe Kopie einfacher Daten nimm `structuredClone(obj)`.
- **Objekte mit `===` auf gleichen Inhalt prüfen.** Das prüft die Identität. Vergleiche die
  Eigenschaften, auf die es ankommt (zum Beispiel `a.id === b.id`).
- **Stille Fehlschläge.** Schreiben in ein eingefrorenes Objekt wird im Sloppy Mode (Browser-Konsole,
  `node -e`) ohne Fehler ignoriert. Module sind strikt und werfen einen Fehler.
