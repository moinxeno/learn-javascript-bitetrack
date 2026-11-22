# Array-Methoden: filter, find und reduce

> Verwendet in: [Step 02](../build/02-functional-cart-engine.md) und allen folgenden Steps

## Die Frage

In Step 01 haben wir ausverkaufte Artikel mit einer `for…of`-Schleife und zwei `let`-Zählern
gezählt. Step 02 macht dasselbe mit `filter` und `reduce`, und die gesamte Warenkorb-Logik enthält
überhaupt keine klassische Schleife mehr. Warum ist das besser, und wie wählst du die richtige
Methode?

## Denkmodell

Eine Schleife sagt, **wie** du durch ein Array läufst. Eine Array-Methode sagt, **was** du davon
willst. Wähle die Methode nach der **Form der Antwort**:

| Du willst … | Methode | Eingabe → Ausgabe | Beispiel in BiteTrack |
|---|---|---|---|
| jedes Element, umgewandelt | `map` | n Elemente → n Elemente | Warenkorbzeilen → bepreiste Zeilen |
| einige der Elemente | `filter` | n Elemente → 0…n Elemente | Menü → verfügbare Artikel |
| das erste passende Element | `find` | n Elemente → 1 Element oder `undefined` | Menü → Artikel mit der ID `side-fries` |
| eine Ja/Nein-Antwort | `some` / `every` | n Elemente → `true`/`false` | „Liegt dieser Artikel schon im Warenkorb?“ |
| einen zusammengefassten Wert | `reduce` | n Elemente → 1 Wert beliebigen Typs | Zeilen → Zwischensumme; Zeilen → `{ rate: amount }` |

`map`, `filter` und `reduce` (sowie `find`, `some`, `every`) **verändern das ursprüngliche Array
nie**. `map` und `filter` liefern immer ein **neues** Array. (Vorsicht: `sort`, `reverse`, `push`
und `splice` *verändern* das Array, auf dem sie aufgerufen werden.)

## Minimalbeispiel

```js
const prices = [990, 390, 290];

prices.map((cents) => cents * 2);                // [1980, 780, 580]
prices.filter((cents) => cents < 500);           // [390, 290]
prices.find((cents) => cents < 500);             // 390
prices.some((cents) => cents > 1000);            // false
prices.reduce((sum, cents) => sum + cents, 0);   // 1670
```

### Wie `reduce` funktioniert

`reduce` trägt einen **Akkumulator** durch das Array. Der Callback bekommt den bisherigen
Akkumulator und das aktuelle Element und gibt den nächsten Akkumulator zurück:

```text
reduce((sum, cents) => sum + cents, 0)

Schritt  sum   cents   Rückgabe
1          0     990        990
2        990     390       1380
3       1380     290       1670   ← Endergebnis
```

Das zweite Argument (`0`) ist der **Startwert**. Gib ihn immer an: Ohne ihn nimmt `reduce` das
erste Element als Startwert und wirft bei einem leeren Array einen `TypeError`.

Der Akkumulator muss keine Zahl sein. `calculateVatBreakdown` baut ein **Objekt**:

```js
lines.reduce(
  (groups, line) => ({ ...groups, [line.taxRate]: (groups[line.taxRate] ?? 0) + line.lineTotalCents }),
  {},
);
// { '0.07': 1380, '0.19': 290 }
```

`?? 0` („Nullish Coalescing“) heißt „nimm 0, wenn es noch keinen Wert gibt“.

## So nutzt BiteTrack das

`countBundles` verkettet drei Methoden und ist eine gute Übung im Lesen solcher Pipelines:

```js
const unitsPerCategory = categories.map((category) =>   // für jede Kategorie …
  pricedLines
    .filter((line) => line.category === category)       // … nimm ihre Zeilen …
    .reduce((sum, line) => sum + line.quantity, 0),     // … und zähle die Stück zusammen
);
return Math.min(...unitsPerCategory);                    // kleinste Anzahl = vollständige Bundles
```

Lies sie von innen nach außen und sprich jeden Schritt laut aus. Braucht eine Kette mehr als drei
Methoden, gib dem Zwischenergebnis lieber einen Namen.

Vergleiche die Schleife aus Step 01 mit ihrer Version aus Step 02 in `scripts/inspect-menu.js`:

```js
// Step 01
let soldOut = 0;
let unitsInTruck = 0;
for (const item of MENU) {
  unitsInTruck = unitsInTruck + item.stock;
  if (item.stock === 0) {
    soldOut = soldOut + 1;
  }
}

// Step 02
const soldOutItems = MENU.filter((item) => !isInStock(item));
const unitsInTruck = MENU.reduce((sum, item) => sum + item.stock, 0);
```

Die zweite Version hat kein `let`, keinen Zähler, der an der falschen Stelle aktualisiert werden
könnte, und jede Zeile beantwortet genau eine Frage.

## Typische Stolperfallen

- **`map` für Seiteneffekte nutzen.** Wenn du das zurückgegebene Array nicht verwendest, willst du
  `for…of` oder `forEach`, nicht `map`. (Für die Ausgabe nutzen wir weiterhin `for…of` – das ist ein
  Seiteneffekt.)
- **`find` vs. `filter`.** `find` liefert ein Element oder `undefined`; `filter` liefert ein Array,
  womöglich leer. `if (menu.filter(…))` ist immer wahr, denn ein leeres Array ist truthy.
- **Den Startwert von `reduce` vergessen.** Siehe oben.
- **Aus einer Pfeilfunktion mit geschweiften Klammern nichts zurückgeben.** `x => { x * 2 }` liefert
  `undefined`. Schreib `x => x * 2` oder `x => { return x * 2; }`. Um ein Objektliteral
  zurückzugeben, setz es in runde Klammern: `x => ({ value: x })`.
- **Zu früh um Performance sorgen.** Eine Kette wie `filter` + `reduce` läuft zweimal durch das
  Array. Bei einem Menü mit zehn Einträgen ist das egal; Klarheit gewinnt. Das Spreaden des
  Akkumulators in `reduce` kopiert ihn bei jedem Schritt – für eine Handvoll Steuersätze ebenfalls in
  Ordnung, bei Tausenden Elementen aber zu vermeiden.
- **Neuere Alternativen.** ES2024 hat `Object.groupBy(lines, (line) => line.taxRate)` eingeführt.
  Wir nutzen `reduce`, weil es zeigt, was Gruppieren eigentlich tut, und weil unsere `jsconfig.json`
  auf ES2022 zielt.
