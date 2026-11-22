# Was bewirkt `type: module` in der package.json?

> Verwendet in: [Step 01](../build/01-manual-setup-and-primitives.md)

## Die Frage

Wir schreiben `"type": "module"` in die `package.json`, und Node führt unsere `import`-Anweisungen
klaglos aus. Entfernen wir die Zeile, funktioniert `npm run inspect:menu` immer noch – gibt aber eine
Warnung über „reparsing as ES module“ aus. Ältere Node-Versionen sind stattdessen abgestürzt. Dem
Browser ist das alles egal. Was genau schaltet diese eine Zeile um, und für wen?

## Denkmodell

JavaScript hat **zwei Modulsysteme**:

| | CommonJS (CJS) | ECMAScript-Module (ESM) |
|---|---|---|
| Herkunft | Node.js, 2009 | Der JavaScript-Standard (ES2015) |
| Syntax | `const x = require('./x')`, `module.exports = …` | `import { x } from './x.js'`, `export const …` |
| Laden | synchron, zur Laufzeit | statisch: Imports sind bekannt, bevor der Code läuft |
| Strict Mode | nur mit `'use strict'` | **immer** |
| Browser-Unterstützung | keine | nativ (`<script type="module">`) |

Node unterstützt beide. Für jede Datei muss es entscheiden: *Ist das CommonJS oder ESM?*
Es entscheidet zuerst anhand der Dateiendung und dann anhand der nächstgelegenen `package.json`:

| Datei | Kein `type`-Feld (oder `"commonjs"`) | `"type": "module"` |
|---|---|---|
| `.js` | CommonJS | **ESM** |
| `.mjs` | ESM | ESM |
| `.cjs` | CommonJS | CommonJS |

`"type": "module"` bedeutet also: **„In diesem Paket sind `.js`-Dateien ES-Module.“**

Der Browser liest die `package.json` nie. Für den Browser ist der einzige Schalter das
`type`-Attribut des Script-Tags:

```html
<script type="module" src="/src/main.js"></script>
```

Das ist die Doppelrolle: Die `package.json` konfiguriert **Node**, das Script-Tag konfiguriert den
**Browser**. BiteTrack setzt beides, damit dieselbe Datei an beiden Orten läuft.

## Minimalbeispiel

```js
// greet.js
export function greet(name) {
  return `Hello, ${name}!`;
}
```

```js
// run.js
import { greet } from './greet.js';
console.log(greet('food truck'));
```

Ohne `"type": "module"` versucht Node 22.12+ zuerst, `run.js` als CommonJS zu parsen, scheitert,
bemerkt die `import`-Syntax, parst die Datei erneut als Modul und warnt:

```text
[MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///…/run.js is not specified
and it doesn't parse as CommonJS. Reparsing as ES module because module syntax was detected.
This incurs a performance overhead.
```

Node-Versionen vor 22 sind direkt mit
`SyntaxError: Cannot use import statement outside a module` abgebrochen. Mit dem Feld kennt Node
die Antwort vorab – kein Raten, kein doppeltes Parsen.

Das Raten hat eine unangenehme Nebenwirkung: Eine Datei **ohne** `import`/`export` lässt sich
problemlos als CommonJS parsen, wird also als CommonJS behandelt – und läuft im Sloppy Mode. Ob eine
Datei strikt ist, hinge dann davon ab, ob sie zufällig etwas importiert. `"type": "module"` macht
die Regel einfach: Jede `.js`-Datei in BiteTrack ist ein Modul.

## So nutzt BiteTrack das

- `scripts/inspect-menu.js` importiert `../src/data/menu.js` – einfache `.js`-Dateien, als ESM
  gelesen.
- `vite.config.js` nutzt `import { defineConfig } from 'vite'` und `export default`.
- Weil ESM immer strikt ist, wirft eine Zuweisung an einen eingefrorenen Menüeintrag einen
  `TypeError` (Step 01, Abschnitt 4 des Inspect-Skripts).

Was sich mit ESM in Node ändert:

| CommonJS | ESM-Ersatz |
|---|---|
| `require('./x')` | `import … from './x.js'` (Dateiendung Pflicht) |
| `module.exports = …` | `export` / `export default` |
| `__dirname`, `__filename` | `import.meta.dirname`, `import.meta.filename` |
| `require()` innerhalb eines `if` | `await import('./x.js')` (dynamischer Import) |

## Typische Stolperfallen

- **Fehlende Dateiendung.** `import { MENU } from './data/menu'` scheitert im Browser und in Node.
  Schreib `./data/menu.js`. (Vite würde den Pfad während der Entwicklung auflösen – das verdeckt den
  Fehler, bis du die Datei in Node ausführst.)
- **`node -e` ist immer noch CommonJS.** Mit `-e` übergebener Code gehört zu keiner Datei, also
  greift `type` nicht. Nutze `node --input-type=module -e "…"`.
- **Systeme mischen.** `require` ist in einem ES-Modul nicht definiert. Braucht ein Werkzeug eine
  CommonJS-Konfigurationsdatei, gib ihr die Endung `.cjs`.
- **Erwarten, dass der Browser `type` liest.** Vergisst du `type="module"` am Script-Tag, meldet
  der Browser `Cannot use import statement outside a module`.
