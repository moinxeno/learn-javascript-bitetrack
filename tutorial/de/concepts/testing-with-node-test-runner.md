# Testen mit dem Node-Test-Runner

> Verwendet in: [Step 02](../build/02-functional-cart-engine.md) und allen folgenden Steps

## Die Frage

Beliebte JavaScript-Test-Frameworks bringen Hunderte Pakete mit. Node hat einen Test-Runner
eingebaut. Was bekommen wir damit, worauf verzichten wir, und wie schreiben wir gute Tests für
Geldberechnungen?

## Denkmodell

Ein Test ist ein kleines Programm, das deinen Code mit einer bekannten Eingabe aufruft und
**zusichert** (assert), dass die Ausgabe deiner Erwartung entspricht. Schlägt eine Zusicherung fehl,
wirft sie einen Fehler, und der Runner meldet den Test als fehlgeschlagen.

Node liefert die Bausteine:

| Modul | Liefert |
|---|---|
| `node:test` | `describe` (Tests gruppieren), `it` oder `test` (ein Test), Hooks wie `beforeEach`, Mocks, den `--watch`-Modus |
| `node:assert/strict` | `assert.equal`, `assert.deepEqual`, `assert.ok`, `assert.throws`, … |
| `node --test` | Findet Testdateien, führt jede in einem eigenen Prozess aus, gibt den Bericht aus |

Das Präfix `node:` kennzeichnet ein **eingebautes** Modul. Nichts zu installieren, nichts in
`node_modules/`.

## Minimalbeispiel

```js
// tests/example.test.js
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatCents } from '../src/domain/money.js';

describe('formatCents', () => {
  it('formats cents as euros', () => {
    assert.equal(formatCents(990), '9,90 €');
  });

  it('rejects fractional cents', () => {
    assert.throws(() => formatCents(9.9), TypeError);
  });
});
```

```bash
npm test
```

### Die Zusicherungen, die wir nutzen

| Zusicherung | Besteht, wenn | Wofür |
|---|---|---|
| `assert.equal(a, b)` | `a === b` | Zahlen, Strings, Booleans – und **Identität** von Objekten |
| `assert.notEqual(a, b)` | `a !== b` | „Es wurde ein neues Objekt erzeugt“ |
| `assert.deepEqual(a, b)` | gleiche Struktur und Werte | ganze Objekte und Arrays vergleichen |
| `assert.ok(value, message)` | `value` ist truthy | eigene Bedingungen; die Nachricht sagt, was fehlschlug |
| `assert.throws(fn, ErrorType)` | `fn()` wirft diesen Fehlertyp | Validierung; das zweite Argument kann auch ein regulärer Ausdruck für die Meldung sein |

Importiere immer aus **`node:assert/strict`**. Das nicht strikte `assert.equal` nutzt `==`, also
würde `assert.equal(1, '1')` bestehen.

`equal` vs. `deepEqual` spiegelt [primitive Werte vs. Referenzen](./primitives-vs-references.md):
`assert.equal(newCart, oldCart)` prüft, dass eine Funktion *dasselbe* Objekt zurückgegeben hat,
während `assert.deepEqual(cart.lines, [...])` den *Inhalt* prüft. Die Warenkorb-Tests von BiteTrack
nutzen bewusst beides.

## So nutzt BiteTrack das

- **Eine Testdatei pro Modul**, in `tests/`, mit dem Namen `<module>.test.js`. `node --test` ohne
  Argumente findet Dateien, die auf Muster wie `**/*.test.js` passen, und überspringt
  `node_modules/`. Unser Helfer `tests/helpers/deepFreeze.js` passt nicht, wird also nicht als Test
  ausgeführt.
- **Testnamen sind Sätze.** `it('returns the same cart if the item is not in it')` liest sich wie
  eine Spezifikation. Der Bericht wird zur Dokumentation.
- **Von Hand gerechnete Erwartungen.** In `tests/pricing.test.js` zeigen die Kommentare die Rechnung
  (`(1670 − 150) × 10 % = 152`). Berechne den erwarteten Wert nie mit dem getesteten Code – eine
  falsche Formel würde sonst mit sich selbst übereinstimmen.
- **Invarianten.** Neben konkreten Zahlen prüfen manche Tests Regeln, die immer gelten müssen: Die
  Bruttobeträge aller MwSt.-Zeilen ergeben zusammen die Summe; `netto + MwSt. = brutto` für jede
  Zeile.
- **Eingefrorene Eingaben** beweisen Reinheit (siehe
  [Unveränderlichkeit](./immutability-and-pure-functions.md)).
- **Watch-Modus** während der Arbeit: `npm run test:watch` führt die Tests bei jedem Speichern erneut
  aus.

## Typische Stolperfallen

- **Formatierte Geldbeträge vergleichen.** `formatCents` liefert ein geschütztes Leerzeichen vor dem
  `€`. Vergleiche stattdessen Cent, oder schreib `' '` explizit wie im Beispiel oben.
- **Gleitkomma-Erwartungen.** `assert.equal(0.1 + 0.2, 0.3)` schlägt fehl. Ein Grund mehr für
  ganzzahlige Cent.
- **Implementierungsdetails testen.** Teste, was eine Funktion zurückgibt, nicht wie sie es
  berechnet. Dann kannst du umbauen (Schleife aus Step 01 → `reduce` in Step 02), ohne die Tests
  anzufassen.
- **Tests, die voneinander abhängen.** Jedes `it` muss für sich allein funktionieren. Geteilte
  Fixtures wie `cartWithBurgersAndCola` sind hier sicher, weil sie eingefroren sind.
- **Keine Typprüfung in Tests.** Ohne das Paket `@types/node` kennt der Editor `node:test` nicht,
  deshalb steht `tests/` nicht in der `jsconfig.json`. Das ist ein bewusster Kompromiss, damit Vite
  die einzige Abhängigkeit bleibt.
