# JSDoc als Typdokumentation

> Verwendet in: [Step 01](../build/01-manual-setup-and-primitives.md) und allen folgenden Steps

## Die Frage

Wir verwenden kein TypeScript. Wie bekommen wir trotzdem Autovervollständigung, Dokumentation beim
Darüberfahren mit der Maus und rote Unterstreichungen, wenn wir etwas Falsches übergeben – ganz ohne
Kompilierschritt?

## Denkmodell

JSDoc-Kommentare sind gewöhnliche Kommentare (`/** … */`), Browser und Node ignorieren sie also.
Editoren auf Basis von VS Code enthalten den **Language Service** von TypeScript, der diese
Kommentare als Typen lesen kann. Die `jsconfig.json` mit `"checkJs": true` schaltet diese Prüfung
für unser Projekt ein.

```text
deine .js-Datei ──► läuft im Browser / in Node   (Kommentare ignoriert)
      │
      └──────► wird vom Editor gelesen           (Kommentare werden zu Typen → Hinweise und Fehler)
```

Nichts wird kompiliert, nichts installiert. Der Code, der läuft, ist genau der Code, den du
geschrieben hast.

## Minimalbeispiel

```js
/**
 * @typedef {object} Item
 * @property {string} name
 * @property {number} priceCents
 */

/**
 * @param {Item} item
 * @returns {string}
 */
function label(item) {
  return `${item.name}: ${item.priceCents}`;
}

label({ name: 'Fries', priceCents: '390' });
//                                 ~~~~~ Type 'string' is not assignable to type 'number'.
```

## Die Tags, die BiteTrack nutzt

| Tag | Zweck | Beispiel in BiteTrack |
|---|---|---|
| `@typedef` | Einem Typ einen Namen geben (Objektform oder Union). | `MenuItem`, `MenuCategory`, `DietaryTag` |
| `@property` | Ein Feld eines `@typedef {object}`. | `@property {number} priceCents` |
| `@param` | Typ und Bedeutung eines Parameters. | `formatCents(cents)` |
| `@returns` | Typ des Rückgabewerts. | `@returns {string}` |
| `@type` | Typ einer Variablen oder Konstanten. | `@type {ReadonlyArray<Readonly<MenuItem>>}` |
| `@enum` / `@readonly` | Ein konstantes Nachschlage-Objekt dokumentieren. | `TAX_RATES` |
| `@throws` | Welche Fehler eine Funktion werfen kann. | `formatCents` wirft `TypeError` |
| `@example` | Anwendungsbeispiel, das beim Darüberfahren erscheint. | `formatCents(990); // "9,90 €"` |
| `// @ts-expect-error` | „Die nächste Zeile ist absichtlich falsch.“ Meldet einen Fehler, wenn die Zeile *nicht* falsch ist. | `scripts/inspect-menu.js`, Abschnitt 4 |

Union-Typen aus String-Literalen (`'burgers' | 'sides' | …`) sind besonders nützlich: Der Editor
bietet die erlaubten Werte an und lehnt Tippfehler ab.

## So nutzt BiteTrack das

Die `jsconfig.json` aktiviert `checkJs` und `strict` für `src/`, `scripts/` und `vite.config.js`.
Ein echtes Beispiel aus der Entstehung dieses Tutorials: Die erste Version von `menu.js` fror jedes
Tags-Array direkt mit `Object.freeze(['vegetarian'])` ein. Die Prüfung meldete, dass dabei ein
`readonly string[]` entsteht, kein `readonly DietaryTag[]` – ein Tippfehler wie `'vegtarian'` wäre
also unbemerkt geblieben. Die Lösung war die kleine Hilfsfunktion `defineItem(item)`: Ihr
`@param {MenuItem}` gibt jedem Eintrags-Literal einen bekannten Typ, und die Prüfung validiert jetzt
`category` und `tags`.

### Die Prüfung im Terminal ausführen (optional)

Der Editor prüft Dateien, während du tippst. Um das ganze Projekt auf einmal zu prüfen, kannst du
den TypeScript-Compiler **einmalig ausführen, ohne ihn zum Projekt hinzuzufügen**:

```bash
npx --yes -p typescript tsc -p jsconfig.json --noEmit
```

`npx -p typescript` lädt das Paket in einen temporären Cache, `--noEmit` bedeutet „nur Fehler
melden, keine Dateien schreiben“. Keine Ausgabe heißt: keine Fehler.

## Typische Stolperfallen

- **Typen sind keine Laufzeitprüfungen.** JSDoc hält falsche Werte von außen (Benutzereingaben,
  `localStorage`, Netzwerk) nicht auf. Deshalb hat `formatCents` trotzdem eine
  `Number.isInteger`-Prüfung.
- **`{object}` vs. `{Object}`.** Schreib `object` klein für „irgendein nicht primitiver Wert“.
  Bevorzuge ein `@typedef` mit Eigenschaften gegenüber einem nackten `object`.
- **Zu viel annotieren.** Die Prüfung leitet viele Typen selbst ab (`const count = 0` ist eine
  Zahl). Annotiere öffentliche Funktionen, exportierte Konstanten und Datenformen; lass das
  Offensichtliche weg.
- **`@ts-ignore` statt `@ts-expect-error`.** `@ts-ignore` unterdrückt Fehler für immer, auch nachdem
  der Code repariert ist. `@ts-expect-error` beschwert sich, sobald der Fehler verschwunden ist.
