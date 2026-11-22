# Unveränderlichkeit und reine Funktionen

> Verwendet in: [Step 02](../build/02-functional-cart-engine.md) · Grundlage für Step 05 (den Store)

## Die Frage

`addItem(cart, 'side-fries')` legt keine Pommes in `cart`. Es liefert einen **neuen** Warenkorb, der
sie enthält, und `cart` bleibt genau so, wie er war. Ist das nicht verschwenderisch und umständlich?
Warum sollte jemand so programmieren?

## Denkmodell

Eine **reine Funktion** (Pure Function) ist wie eine Taste auf dem Taschenrechner:

1. **Gleiche Eingabe → gleiche Ausgabe.** `calculateTotals(cart, MENU)` liefert für denselben
   Warenkorb immer denselben Bon. Die Funktion hängt nicht von der Uhr, von `localStorage`, vom DOM
   oder von globalen Variablen ab.
2. **Keine Seiteneffekte.** Sie verändert ihre Argumente nicht, schreibt nichts auf den Bildschirm,
   speichert nichts und sendet keine Anfragen. Ihre einzige Wirkung ist ihr Rückgabewert.

**Unveränderlichkeit** (Immutability) ist die passende Regel für Daten: Einmal erzeugt, wird ein Wert
nie verändert. Um ihn zu „ändern“, erzeugst du einen neuen Wert mit dem Unterschied.

```text
Warenkorb v1 ──addItem──► Warenkorb v2 ──setQuantity──► Warenkorb v3
     │                         │                             │
 noch da                    noch da                       aktuell
```

Was wir dafür bekommen:

| Vorteil | Warum |
|---|---|
| **Testbar** | Kein Setup, keine Mocks: Funktion aufrufen, Ergebnis vergleichen. Unsere 54 Tests laufen in etwa 0,1 s. |
| **Vorhersagbar** | Niemand kann deinen Warenkorb hinter deinem Rücken ändern, weil ihn überhaupt niemand ändern kann. |
| **Billige Änderungserkennung** | `newCart !== oldCart` heißt „etwas hat sich geändert“. Kein tiefer Vergleich nötig. Step 05 rendert die Oberfläche genau dann neu, wenn das zutrifft. |
| **Historie gratis** | Alte Versionen bleiben intakt. Rückgängig machen heißt „zum vorherigen Objekt zurückgehen“. |

## Minimalbeispiel

```js
// Unrein: verändert sein Argument
function addItemMutating(cart, itemId) {
  cart.lines.push({ itemId, quantity: 1 });
  return cart;
}

// Rein: liefert einen neuen Warenkorb
function addItem(cart, itemId) {
  return { ...cart, lines: [...cart.lines, { itemId, quantity: 1 }] };
}

const before = { lines: [], discountCode: null };
const after = addItem(before, 'side-fries');

before.lines.length;   // 0 – unberührt
after.lines.length;    // 1
before === after;      // false – etwas hat sich geändert
```

### Der Werkzeugkasten für unveränderliche Updates

| Ziel | Verändernd (vermeiden) | Unveränderlich |
|---|---|---|
| eine Eigenschaft ändern | `obj.a = 1` | `{ ...obj, a: 1 }` |
| anhängen | `arr.push(x)` | `[...arr, x]` |
| entfernen | `arr.splice(i, 1)` | `arr.filter((el) => el.id !== id)` |
| ein Element ersetzen | `arr[i] = x` | `arr.map((el) => (el.id === id ? x : el))` |
| sortieren | `arr.sort(fn)` | `[...arr].sort(fn)` (oder `arr.toSorted(fn)`, ES2023) |

### Structural Sharing

`{ ...cart, lines: … }` kopiert **nicht** alles. Es entstehen ein neues Warenkorb-Objekt und ein
neues Array `lines`, aber die **unveränderten Zeilen sind dieselben Objekte** wie vorher. Nur der
Weg zur Änderung ist neu:

```text
alter Warenkorb ──► alte lines ──► Zeile A ◄── neue lines ◄── neuer Warenkorb
                            └───► Zeile B (alt)
                                          Zeile B' (neu) ◄─┘
```

Der Test `reuses unchanged line objects (structural sharing)` in `tests/cart.test.js` prüft genau
das: `cart.lines[0] === oldCart.lines[0]` ist `true`. Teilen ist nur sicher, weil niemand etwas
verändert – die beiden Ideen brauchen einander.

### „Dasselbe Objekt zurückgeben, wenn sich nichts ändert“

Unveränderlichkeit lässt `!==` „geändert“ bedeuten – aber nur, wenn Funktionen nicht grundlos neue
Objekte erzeugen. Deshalb gibt `removeItem` den `cart` selbst zurück, wenn der Artikel nicht darin
liegt, und `setQuantity` gibt `cart` zurück, wenn die Menge gleich bleibt. `filter` hätte ein neues,
identisches Array geliefert, und die Oberfläche wäre umsonst neu gerendert worden.

## So nutzt BiteTrack das

- Jede Funktion in `src/domain/` ist rein. Der Kopfkommentar von `cart.js` nennt die vier Regeln.
- Die Testeingaben sind tief eingefroren (`tests/helpers/deepFreeze.js`). Testdateien sind
  ES-Module, also macht der Strict Mode aus jedem Veränderungsversuch einen `TypeError`.
- Lokale Variablen innerhalb einer Funktion dürfen trotzdem Schritt für Schritt aufgebaut werden –
  bei Reinheit geht es darum, was eine Funktion mit der **Außenwelt** macht, nicht darum, nie zweimal
  `const x = …` zu schreiben. Wir bevorzugen trotzdem Ausdrücke gegenüber `let` und `push`, weil sie
  leichter zu lesen sind.
- Die unreinen Teile – DOM, `localStorage`, Timer, die Payment-API – leben an den Rändern der App
  (`ui/`, `services/`, `store/`) und rufen den reinen Kern auf.

## Typische Stolperfallen

- **Das Ergebnis nicht aufheben.** `addItem(cart, 'fries');` allein in einer Zeile bewirkt nichts
  Sichtbares. Schreib `cart = addItem(cart, 'fries');`. Der Store in Step 05 erledigt das für dich.
- **Flache Kopien.** `{ ...cart }` kopiert eine Ebene. `copy.lines.push(x)` verändert trotzdem das
  Array des Originals. Kopiere jede Ebene, die du änderst.
- **Versteckte Unreinheit.** `Date.now()`, `Math.random()` oder das Lesen einer globalen Variablen
  innerhalb einer Funktion machen sie unrein. Übergib solche Werte stattdessen als Argumente (der
  Payment-Mock in Step 06 macht das).
- **Im Produktionscode alles einfrieren.** `Object.freeze` ist ein großartiges Sicherheitsnetz für
  konstante Daten wie das Menü und in Tests. Für Daten, die sich ständig ändern (den Warenkorb),
  reicht die Konvention „nie verändern“ plus Tests.
