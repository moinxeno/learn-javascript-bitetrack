# ES-Module: import und export

> Verwendet in: [Step 01](../build/01-manual-setup-and-primitives.md)

## Die Frage

BiteTrack ist auf viele kleine Dateien verteilt. Wie kommt `main.js` an das `MENU` aus `menu.js`,
warum sieht die Browser-Konsole es nicht, und warum wird `euroFormatter` nur einmal erzeugt, obwohl
zwei Dateien `money.js` importieren?

## Denkmodell

Stell dir jedes Modul als **geschlossene Kiste** vor:

- Alles darin ist standardmäßig privat. `const`, `let` und `function` auf oberster Ebene werden
  **keine** globalen Variablen.
- `export` schneidet ein beschriftetes Fenster in die Kiste.
- `import` schaut durch das Fenster einer anderen Kiste. Es sieht den **lebendigen** Wert, keine
  Kopie.
- Jede Kiste wird **genau einmal** gebaut (ausgewertet), nämlich beim ersten Import. Jeder spätere
  Import bekommt dieselbe Kiste.

## Minimalbeispiel

```js
// counter.js
export let count = 0;
export function increment() {
  count = count + 1;
}
const secret = 'nicht exportiert';
```

```js
// app.js
import { count, increment } from './counter.js';

console.log(count); // 0
increment();
console.log(count); // 1  ← Live Binding: wir sehen den aktuellen Wert des Moduls
// count = 5;       // TypeError: Imports sind von außen schreibgeschützt
// secret;          // ReferenceError: nie exportiert
```

### Benannte Exporte vs. Default-Export

```js
export const MENU = [];               // benannter Export → import { MENU } from './menu.js';
export default defineConfig({});      // Default-Export  → import config from './vite.config.js';
```

BiteTrack nutzt in `src/` überall **benannte Exporte**. Sie haben einen festen Namen, Editoren
können sie also automatisch importieren, und ein Tippfehler ist ein Fehler. `vite.config.js` nutzt
einen Default-Export nur, weil Vite das verlangt.

### Relative Pfade vs. Bare Specifier

- `'./data/menu.js'` – ein **relativer Pfad**. Funktioniert überall.
- `'vite'` – ein **Bare Specifier** (nur ein Paketname). Node sucht ihn in `node_modules/`.
  Browser kennen `node_modules/` nicht; Vite schreibt Bare Specifier während der Entwicklung für den
  Browser um und bündelt sie für die Produktion.

## So nutzt BiteTrack das

```js
// src/main.js
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { formatCents } from './domain/money.js';
```

- `menu.js` exportiert `TAX_RATES`, `CATEGORIES` und `MENU`, aber **nicht** `defineItem`. Die
  Hilfsfunktion ist ein Implementierungsdetail.
- `money.js` erzeugt `euroFormatter` auf oberster Ebene. Da ein Modul nur einmal ausgewertet wird,
  erzeugen Node und der Browser es einmal, und alle Aufrufer von `formatCents` teilen es sich.
- Tippst du `MENU` in die Browser-Konsole, bekommst du einen `ReferenceError`: Die Variable lebt in
  der Kiste des Moduls, nicht auf `window`. Deshalb veröffentlicht `main.js` bewusst ein Objekt
  `bitetrack` zum Experimentieren.

## Typische Stolperfallen

- **Die Endung `.js` vergessen** bei relativen Imports (siehe
  [type: module](./package-json-and-type-module.md#typische-stolperfallen)).
- **Zirkuläre Imports.** Importiert `a.js` die Datei `b.js` und `b.js` wiederum `a.js`, sieht eines
  der beiden noch nicht initialisierte Bindings. Unsere Schichtung (`data` → `domain` → `store` →
  `ui`) verhindert Zyklen von vornherein.
- **`index.html` per Doppelklick öffnen.** Browser blockieren Modul-Skripte von `file://`-URLs.
  Nutze immer einen Webserver wie `npm run dev`.
- **Annehmen, Imports seien Kopien.** Sie sind lebendige, schreibgeschützte Sichten auf das
  exportierende Modul.
