# Step 01 – Manuelles Setup und primitive Werte

> Branch: `step-01-manual-setup-and-primitives`

## Ziel

Am Ende dieses Steps hast du:

- einen Projektordner, den du **Datei für Datei** selbst gebaut hast, ganz ohne Generator,
- eine reproduzierbare Entwicklungsumgebung (Dev Container) oder ein lokales Node-Setup,
- eine von Hand geschriebene `package.json` und `vite.config.js`, die du Zeile für Zeile erklären
  kannst,
- das Menü von BiteTrack als eingefrorene, dokumentierte Datenstruktur in `src/data/menu.js`,
- den Beweis, dass dieselben ES-Module in **Node** (Terminal) und im **Browser** (Konsole) laufen.

Eine Benutzeroberfläche gibt es noch nicht. Das ist Absicht: erst Daten, dann Logik (Step 02), dann
das DOM (Step 03).

## Voraussetzungen

- Git 2.30 oder neuer.
- **Entweder** Docker (oder eine Docker-kompatible Engine) für den Weg über den Dev Container,
  **oder** lokal installiertes Node.js 22.12+ (wir nutzen Node 26 LTS).
- Ein Editor. Microsoft VS Code, VSCodium und Code - OSS funktionieren alle. Die Unterschiede
  beschreibt [Dev Container und Editor-Einrichtung](../concepts/dev-containers-and-editor-setup.md).
- Grundkenntnisse im Terminal: `cd`, `mkdir`, einen Befehl ausführen.

> **Zur Sprache:** Der Code, seine Kommentare, die Oberfläche der App und die Commit-Nachrichten
> bleiben auf Englisch. So entspricht jede Datei in dieser Anleitung exakt der Datei im Repository.

---

## Schritt 1: Einen leeren Ordner und ein Git-Repository anlegen

```bash
mkdir bitetrack
cd bitetrack
git init -b main
git commit --allow-empty -m "Initial commit"
git switch -c step-01-manual-setup-and-primitives
```

- `git init -b main` legt den versteckten Ordner `.git/` an und nennt den ersten Branch `main`.
- Der leere Commit gibt `main` einen Startpunkt. Jeder Step dieses Tutorials liegt auf einem eigenen
  Branch, der vom vorherigen abzweigt, und `main` wird das fertige Projekt enthalten.
- `git switch -c …` legt den Branch für diesen Step an und wechselt darauf.

## Schritt 2: Editor-Regeln – `.editorconfig`

Lege `.editorconfig` im Wurzelverzeichnis des Projekts an:

```ini
# EditorConfig: one small file that every major editor understands.
# It makes sure everybody on the project saves files the same way.
# https://editorconfig.org

# Stop searching for further .editorconfig files in parent folders.
root = true

# Rules for every file in the repository.
[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

# In Markdown, two trailing spaces mean "line break", so keep them.
[*.md]
trim_trailing_whitespace = false
```

| Zeile | Bedeutung |
|---|---|
| `root = true` | Das ist die oberste Konfiguration. Editoren suchen nicht weiter in übergeordneten Ordnern. |
| `[*]` | Die folgenden Regeln gelten für jede Datei. |
| `charset = utf-8` | Dateien als UTF-8 speichern, damit `€` und `ü` auf jedem Rechner überleben. |
| `end_of_line = lf` | Unix-Zeilenenden. Verhindert Diffs, in denen „jede Zeile geändert“ ist, zwischen Windows und macOS/Linux. |
| `indent_style` / `indent_size` | Zwei Leerzeichen, der verbreitetste Stil in JavaScript-Projekten. |
| `insert_final_newline` | Viele Unix-Werkzeuge erwarten einen Zeilenumbruch am Dateiende. |
| `trim_trailing_whitespace` | Entfernt unsichtbare Leerzeichen am Zeilenende … |
| Abschnitt `[*.md]` | … außer in Markdown, wo zwei Leerzeichen am Zeilenende einen Zeilenumbruch bedeuten. |

Die meisten Editoren brauchen die Extension **EditorConfig**, um diese Datei zu lesen (Schritt 4
empfiehlt sie).

## Schritt 3: Was Git ignorieren soll – `.gitignore`

```gitignore
# Dependencies downloaded by npm. Recreate them with `npm install` or `npm ci`.
node_modules/

# Production build output. Recreate it with `npm run build`.
dist/

# Log files written by npm when something goes wrong.
*.log

# Operating system clutter.
.DS_Store
Thumbs.db
```

- `node_modules/` enthält heruntergeladene Pakete. Der Ordner ist groß und lässt sich jederzeit aus
  `package.json` + `package-lock.json` neu erzeugen, er gehört also nie in Git.
- `dist/` ist Build-Ausgabe. Sie wird von `npm run build` neu erzeugt.

## Schritt 4: Die Entwicklungsumgebung

Du hast zwei Möglichkeiten. Wähle eine.

### Option A: Dev Container (empfohlen)

Ein Dev Container ist ein Docker-Container, der durch eine JSON-Datei beschrieben wird. Alle, die das
Projekt öffnen, bekommen dieselbe Node-Version und dieselben Editor-Extensions.
Lege `.devcontainer/devcontainer.json` an:

```json
{
  "name": "BiteTrack",
  "image": "mcr.microsoft.com/devcontainers/javascript-node:5-26-trixie",
  "remoteUser": "node",
  "mounts": [
    "source=bitetrack-${devcontainerId}-node_modules,target=${containerWorkspaceFolder}/node_modules,type=volume"
  ],
  "forwardPorts": [5173, 4173],
  "portsAttributes": {
    "5173": { "label": "Vite dev server", "onAutoForward": "notify" },
    "4173": { "label": "Vite preview", "onAutoForward": "notify" }
  },
  "postCreateCommand": "sudo chown node:node node_modules && if [ -f package-lock.json ]; then npm ci; fi",
  "customizations": {
    "vscode": {
      "extensions": [
        "EditorConfig.EditorConfig",
        "usernamehw.errorlens",
        "DavidAnson.vscode-markdownlint",
        "streetsidesoftware.code-spell-checker",
        "bierner.markdown-mermaid"
      ]
    }
  }
}
```

| Schlüssel | Bedeutung |
|---|---|
| `name` | Bezeichnung, die der Editor anzeigt. |
| `image` | Das Container-Image. `5` = Major-Version des Images (bekommt Sicherheitsupdates, keine Breaking Changes), `26` = Node.js 26 LTS, `trixie` = Debian 13. Git und npm sind enthalten. |
| `remoteUser` | Als unprivilegierter Benutzer `node` arbeiten, nicht als `root`, damit Dateien, die du anlegst, nicht root gehören. |
| `mounts` | Legt `node_modules/` auf ein eigenes Docker-**Volume** statt in deinen Projektordner. Vite 8 bringt native Binärdateien mit (Rolldown, Lightning CSS), die sich zwischen Linux und macOS/Windows unterscheiden. Ohne diese Zeile würde eine Installation im Container das `node_modules/` des Hosts mit Linux-Binärdateien überschreiben und `npm run build` auf dem Host kaputtmachen – genau das ist uns beim Schreiben dieses Tutorials passiert. `${devcontainerId}` macht den Namen des Volumes pro Projekt eindeutig. |
| `forwardPorts` | Der Editor macht diese Container-Ports auf deinem Rechner erreichbar: 5173 für `npm run dev`, 4173 für `npm run preview`. |
| `portsAttributes` | Gut lesbare Bezeichnungen für diese Ports. |
| `postCreateCommand` | Läuft einmal, nachdem der Container erzeugt wurde. Ein frisches Volume gehört `root`, deshalb übergibt `sudo chown node:node node_modules` es zuerst an unseren Benutzer. Danach installiert `npm ci` genau das, was in `package-lock.json` steht – aber **nur, wenn die Lock-Datei existiert**. Im Moment existiert sie nicht, also passiert nichts, und du führst `npm install` in Schritt 6 selbst aus. |
| `customizations.vscode.extensions` | Extensions, die im Container installiert werden. |

So öffnest du es in **Microsoft VS Code**: Installiere die Extension *Dev Containers*
(`ms-vscode-remote.remote-containers`) und führe dann in der Befehlspalette *Dev Containers: Reopen
in Container* aus.

> **Wichtig:** Die Extension *Dev Containers* ist proprietär und funktioniert nur in Microsofts
> VS Code. VSCodium und Code - OSS können sie nicht nutzen. Die Alternativen beschreibt
> [Dev Container und Editor-Einrichtung](../concepts/dev-containers-and-editor-setup.md#vscodium-und-code---oss-unter-linux).

### Option B: Lokales Node.js

Installiere Node.js 26 (zum Beispiel mit dem Paketmanager deines Systems, `fnm` oder `nvm`) und
prüfe:

```bash
node --version
npm --version
```

### Extension-Empfehlungen für beide Optionen

Lege `.vscode/extensions.json` an, damit Editoren auch ohne Container dieselben Extensions
vorschlagen:

```json
{
  "recommendations": [
    "EditorConfig.EditorConfig",
    "usernamehw.errorlens",
    "DavidAnson.vscode-markdownlint",
    "streetsidesoftware.code-spell-checker",
    "bierner.markdown-mermaid"
  ]
}
```

Alle fünf gibt es im Microsoft Marketplace **und** auf Open VSX (dem Marktplatz, den VSCodium und
Code - OSS nutzen).

## Schritt 5: `package.json` von Hand schreiben

Die `package.json` beschreibt das Projekt für npm und für Node. Lege sie im Wurzelverzeichnis an:

```json
{
  "name": "bitetrack",
  "version": "0.1.0",
  "description": "A hand-built point-of-sale and inventory app for a food truck. Vanilla JavaScript, no frameworks.",
  "private": true,
  "type": "module",
  "license": "MIT",
  "engines": {
    "node": ">=22.12.0"
  },
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "inspect:menu": "node scripts/inspect-menu.js"
  },
  "devDependencies": {
    "vite": "^8.3.8"
  }
}
```

| Feld | Bedeutung |
|---|---|
| `name` | Paketname: kleingeschrieben, ohne Leerzeichen. |
| `version` | [SemVer](https://semver.org) `MAJOR.MINOR.PATCH`. `0.x` signalisiert „noch in Entwicklung“. |
| `description` | Ein Satz für Menschen. |
| `private: true` | `npm publish` verweigert die Veröffentlichung dieses Pakets. BiteTrack ist eine App, keine Bibliothek. |
| `type: "module"` | Node behandelt jede `.js`-Datei in diesem Projekt als **ES-Modul**: `import`/`export` funktionieren, der Strict Mode ist an. Lies [Was bewirkt `type: module`?](../concepts/package-json-and-type-module.md). |
| `license` | Sagt anderen, was sie mit dem Code tun dürfen. |
| `engines.node` | Dokumentiert die Mindestversion von Node (Vite 8 braucht 20.19+ oder 22.12+). npm warnt, blockiert aber nicht. |
| `scripts` | Benannte Befehle für `npm run <name>`. npm nimmt `node_modules/.bin` in den `PATH` auf, deshalb wird `vite` ohne Pfadangabe gefunden. |
| `devDependencies` | Pakete, die nur zum Entwickeln und Bauen gebraucht werden. `^8.3.8` heißt „8.3.8 oder jede spätere 8.x“. |

Es gibt keine `dependencies`: Der Code, der den Browser der Kundschaft erreicht, ist zu 100 %
unserer. JSON erlaubt keine Kommentare, deshalb stehen die Erklärungen in dieser Tabelle.

## Schritt 6: Vite installieren

```bash
npm install
```

Was passiert:

1. npm liest `devDependencies` und findet `vite`.
2. Es löst `^8.3.8` zur neuesten passenden Version auf und lädt Vite **und die Abhängigkeiten von
   Vite** nach `node_modules/`.
3. Es schreibt `package-lock.json`: die exakte Version und Prüfsumme jedes installierten Pakets.
   Committe diese Datei. Sie sorgt dafür, dass das nächste `npm ci` bitgenau denselben Baum
   installiert.
4. Es verlinkt ausführbare Dateien nach `node_modules/.bin/` (zum Beispiel
   `node_modules/.bin/vite`).

Prüfe es:

```bash
npx vite --version
```

> **Unter macOS siehst du womöglich** `npm warn install-scripts … fsevents@2.3.3`. Seit npm 11 dürfen
> Pakete keine Installationsskripte ausführen, bis du es erlaubst. `fsevents` ist ein optionaler
> Datei-Watcher für macOS; Vite funktioniert auch ohne sein Skript, du kannst die Warnung also
> ignorieren. Unbekannte Installationsskripte nicht auszuführen ist eine vernünftige
> Sicherheitsvoreinstellung – genehmige keine Skripte, die du dir nicht angesehen hast.

## Schritt 7: `vite.config.js` schreiben

```js
import { defineConfig } from 'vite';

/**
 * Vite configuration for BiteTrack.
 *
 * Vite works without this file. We still write it by hand so that every
 * setting we rely on is visible instead of hidden in a default.
 * `defineConfig` does nothing at runtime: it returns the object unchanged
 * and only exists so the editor can autocomplete and check our options.
 */
export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: true,
  },
});
```

- `import { defineConfig } from 'vite'` – die Konfigurationsdatei ist selbst ein ES-Modul. Das
  funktioniert wegen `"type": "module"`.
- `export default` – Vite sucht den Default-Export dieser Datei.
- `server.port` / `preview.port` – die Ports aus `forwardPorts` des Dev Containers.
- `strictPort: true` – ist der Port belegt, **bricht** Vite mit einem Fehler ab, statt still den
  nächsten freien Port zu nehmen. Du weißt immer, wo deine App läuft, und der weitergeleitete Port
  passt immer.
- `build.outDir: 'dist'` – wohin `npm run build` das Ergebnis schreibt.
- `build.target: 'es2022'` – die älteste JavaScript-Version, auf die sich die Build-Ausgabe verlassen
  darf.
- `build.sourcemap: true` – die Entwicklerwerkzeuge des Browsers zeigen deine ursprünglichen
  Quelldateien, wenn du den Produktions-Build debuggst.

Mehr Hintergrund: [Was Vite unter der Haube macht](../concepts/what-vite-does-under-the-hood.md).

## Schritt 8: Typprüfung ohne TypeScript – `jsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "checkJs": true,
    "strict": true
  },
  "include": ["src", "scripts", "vite.config.js"]
}
```

| Option | Bedeutung |
|---|---|
| `target` / `lib` | Welche JavaScript- und Browser-APIs der Editor kennen soll. `DOM` ergänzt `document`, `window` und Co. |
| `module` / `moduleResolution` | Wie `import`-Pfade aufgelöst werden. `Bundler` entspricht dem, was Vite macht. |
| `checkJs: true` | Der Editor liest unsere JSDoc-Kommentare als Typen und **unterstreicht Fehler**. |
| `strict: true` | Die strengsten Prüfungen, zum Beispiel „dieser Wert könnte `undefined` sein“. |
| `include` | Welche Ordner der Editor prüft. |

Nichts wird kompiliert. Diese Datei wirkt nur auf den Editor. Lies
[JSDoc als Typdokumentation](../concepts/jsdoc-as-type-documentation.md).

## Schritt 9: Die Menüdaten – `src/data/menu.js`

Lege die Ordner `src/data/` und `src/domain/` an, dann `src/data/menu.js`:

```js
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
```

Geh die Datei von oben nach unten durch:

1. **`TAX_RATES`** – ein eingefrorenes Objekt mit den beiden deutschen Mehrwertsteuersätzen. Eine
   benannte Konstante statt zwanzigmal `0.07` bedeutet, dass eine Satzänderung eine Änderung in
   einer Zeile ist.
2. **`@typedef MenuCategory`** – eine Union aus vier String-Literalen. Der Editor lehnt jetzt
   `category: 'burger'` ab (das „s“ fehlt).
3. **`CATEGORIES`** – die Anzeigereihenfolge. Objekte garantieren keine für Menschen sinnvolle
   Reihenfolge; ein Array schon.
4. **`@typedef MenuItem`** – die Form eines Eintrags. Beachte die Feldnamen: `priceCents` sagt,
   *was* es ist und *in welcher Einheit*. Siehe
   [Geld als ganzzahlige Cent](../concepts/money-as-integer-cents.md).
5. **`defineItem`** – friert einen Eintrag **und** sein Array `tags` ein (Einfrieren ist flach!). Sein
   Typ `@param {MenuItem}` lässt den Editor jedes übergebene Eintrags-Literal prüfen.
6. **`MENU`** – ein eingefrorenes Array aus eingefrorenen Einträgen. Ein Eintrag, *Sweet Potato
   Fries*, hat `stock: 0`; den nutzen wir später für den Fall „ausverkauft“.

Nur `TAX_RATES`, `CATEGORIES` und `MENU` werden exportiert. `defineItem` bleibt privat im Modul.

## Schritt 10: Geld formatieren – `src/domain/money.js`

```js
/**
 * Money helpers.
 *
 * BiteTrack stores every amount as an integer number of euro cents.
 * Integers are exact in JavaScript; decimal fractions like 0.1 are not.
 * We only turn cents into a "9,90 €" string at the very last moment,
 * when we show the amount to a human.
 */

/**
 * The truck sells in Germany, so amounts are formatted the German way
 * ("9,90 €"), even though the code and the tutorial are written in English.
 */
const LOCALE = 'de-DE';

/**
 * Creating an Intl.NumberFormat is comparatively expensive,
 * so we create it once when the module is first imported and reuse it.
 */
const euroFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
});

/**
 * Formats an integer amount of euro cents for display.
 *
 * Note: the result contains a non-breaking space (U+00A0) between
 * the number and the euro sign, not a normal space.
 *
 * @example
 * formatCents(990); // "9,90 €"
 *
 * @param {number} cents  Amount in integer euro cents.
 * @returns {string}      The formatted amount, e.g. "9,90 €".
 * @throws {TypeError}    If `cents` is not an integer.
 */
export function formatCents(cents) {
  if (!Number.isInteger(cents)) {
    throw new TypeError(`formatCents expects an integer number of cents, received: ${cents}`);
  }
  return euroFormatter.format(cents / 100);
}
```

- `LOCALE` und `euroFormatter` sind **Konstanten auf Modulebene**. Ein Modul wird nur einmal
  ausgewertet, egal wie viele Dateien es importieren, also wird der Formatter einmal erzeugt und
  geteilt.
- `Number.isInteger(cents)` ist eine Schutzprüfung. Übergibt jemand `9.9` statt `990`, scheitern wir
  laut, statt einen falschen Preis auszugeben.
- `cents / 100` ist die einzige Stelle, an der wir die sichere Welt der Ganzzahlen verlassen, und
  zwar nur für die Anzeige.

## Schritt 11: Der Einstiegspunkt im Browser – `index.html` und `src/main.js`

`index.html` gehört ins **Wurzelverzeichnis** des Projekts (nicht nach `src/`): Vite nutzt die Datei
als Einstiegspunkt der App.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>BiteTrack</title>
  </head>
  <body>
    <main>
      <h1>BiteTrack</h1>
      <p>Open the developer tools console (F12) to inspect the menu data.</p>
    </main>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

- `<!doctype html>` schaltet den Browser in den Standardmodus.
- `lang="en"` hilft Screenreadern und Übersetzungswerkzeugen.
- `<meta name="viewport" …>` sorgt dafür, dass die Seite auf Smartphones richtig dargestellt wird.
- `<script type="module" src="/src/main.js">` lädt unseren Code als **ES-Modul**. Im Browser
  aktiviert dieses Attribut, nicht die `package.json`, `import`/`export`. Modul-Skripte werden
  automatisch verzögert: Sie laufen, nachdem das HTML geparst ist.

Jetzt `src/main.js`:

```js
/**
 * Browser entry point.
 *
 * index.html loads this file with <script type="module" src="/src/main.js">.
 * In Step 01 there is no user interface yet: we only prove that the same
 * modules we run in Node also run in the browser.
 */
import { CATEGORIES, MENU, TAX_RATES } from './data/menu.js';
import { formatCents } from './domain/money.js';

console.info(`BiteTrack: ${MENU.length} menu items in ${CATEGORIES.length} categories loaded.`);
console.table(MENU);

/*
 * Variables in a module are private to that module. They do NOT end up on
 * `window`, so typing `MENU` in the browser console gives a ReferenceError.
 * For learning purposes only, we deliberately put a read-only "toolbox"
 * on the global object so you can experiment in the console.
 * Object.assign is used because plain `window.bitetrack = ...` would be
 * flagged by the editor's type checker (window has no such property).
 */
Object.assign(globalThis, {
  bitetrack: Object.freeze({ MENU, CATEGORIES, TAX_RATES, formatCents }),
});

console.info('Try it: bitetrack.formatCents(bitetrack.MENU[0].priceCents)');
```

Starte den Dev-Server:

```bash
npm run dev
```

Öffne <http://localhost:5173> und dann die Entwicklerwerkzeuge (F12) → *Console*. Du solltest Folgendes
sehen:

```text
[vite] connecting...
BiteTrack: 10 menu items in 4 categories loaded.
(a table with 10 rows)
Try it: bitetrack.formatCents(bitetrack.MENU[0].priceCents)
[vite] connected.
```

Experimentiere in der Konsole:

```js
MENU;                                  // ReferenceError: Modulvariablen sind nicht global
bitetrack.MENU[0].name;                // "Classic Smash Burger"
bitetrack.formatCents(1050);           // "10,50 €"
bitetrack.MENU[0].priceCents = 0;      // kein Fehler in der Konsole (Sloppy Mode!) …
bitetrack.MENU[0].priceCents;          // … aber immer noch 990, weil das Objekt eingefroren ist
```

Die letzten beiden Zeilen sind eine wertvolle Lektion: Die Browser-Konsole läuft im **Sloppy Mode**,
das Schreiben in eine eingefrorene Eigenschaft scheitert also *still*. In unseren Modulen (Strict
Mode) wirft dieselbe Zeile einen `TypeError`. Das siehst du im nächsten Schritt.

Beende den Server mit `Ctrl` + `C`.

> Siehst du `Error: Port 5173 is already in use`, nutzt ein anderes Programm den Port. Das ist
> `strictPort`, das seine Arbeit macht. Beende das andere Programm oder führe
> `npm run dev -- --port 5174` aus.

## Schritt 12: Dieselben Module in Node – `scripts/inspect-menu.js`

```js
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
```

Führe es aus:

```bash
npm run inspect:menu
```

Die Ausgabe hat fünf Abschnitte. Lies jeden und verknüpfe ihn mit
[Primitive Werte vs. Referenzen](../concepts/primitives-vs-references.md):

1. **Tabelle** – `console.table` funktioniert auch in Node. Beachte das `Math.round`: `0.07 * 100`
   ist in JavaScript `7.000000000000001`.
2. **Primitives are copied** – eine Änderung an `price` ändert `burger.priceCents` nicht.
3. **Objects are shared by reference** – `sameBurger` *ist* `MENU[0]`. Die Spread-Kopie ist ein
   neues Objekt, aber ihre Eigenschaft `tags` zeigt immer noch auf **dasselbe** Array: eine flache
   Kopie.
4. **The menu is frozen** – diese Datei ist ein ES-Modul, läuft also im Strict Mode, und die
   Zuweisung wirft `TypeError: Cannot assign to read only property 'priceCents'`. Der Kommentar
   `// @ts-expect-error` sagt dem Editor, dass dieser Fehler beabsichtigt ist.
5. **Inventory** – eine klassische `for…of`-Schleife mit Zählern. In Step 02 ersetzt du solche
   Schleifen durch `filter` und `reduce`.

Probier noch ein Experiment, um den Unterschied zwischen Modul-Code und Sloppy-Code zu sehen:

```bash
node -e "import('./src/data/menu.js').then(m => { m.MENU[0].priceCents = 0; console.log(m.MENU[0].priceCents) })"
node --input-type=module -e "import { MENU } from './src/data/menu.js'; MENU[0].priceCents = 0"
```

Der erste Befehl gibt ohne jeden Fehler `990` aus: `node -e` führt CommonJS aus (Sloppy Mode), der
Schreibversuch wird also still ignoriert. Der zweite läuft als Modul und wirft einen `TypeError`.
**Der Strict Mode gehört zu dem Code, der die Zuweisung ausführt**, nicht zu dem Modul, dem das
Objekt gehört.

## Schritt 13: Für die Produktion bauen

```bash
npm run build
npm run preview
```

`npm run build` schreibt `dist/index.html` und `dist/assets/index-<hash>.js`. Der Hash ändert sich,
sobald sich der Inhalt ändert, deshalb können Browser die Datei für immer cachen, ohne je veralteten
Code anzuzeigen. `npm run preview` liefert `dist/` auf <http://localhost:4173> aus. Öffne die Konsole:
dieselbe Ausgabe, aber jetzt aus der gebündelten, minifizierten Datei.

## Checkpoint

Dein Projekt sollte jetzt so aussehen (plus `node_modules/` und nach einem Build `dist/`; der
Referenz-Branch enthält zusätzlich `README.md` und diesen Ordner `tutorial/`):

```text
bitetrack/
├── .devcontainer/
│   └── devcontainer.json
├── .vscode/
│   └── extensions.json
├── .editorconfig
├── .gitignore
├── index.html
├── jsconfig.json
├── package-lock.json
├── package.json
├── scripts/
│   └── inspect-menu.js
├── src/
│   ├── data/
│   │   └── menu.js
│   ├── domain/
│   │   └── money.js
│   └── main.js
└── vite.config.js
```

Prüfe dich selbst:

- [ ] `npm run inspect:menu` gibt die Tabelle und in Abschnitt 4 den `TypeError` aus.
- [ ] `npm run dev` zeigt das Menü in der Browser-Konsole.
- [ ] Tippst du `tags: ['vegtarian']` in `menu.js`, wird es in deinem Editor unterstrichen.
- [ ] `npm run build` erzeugt `dist/` ohne Fehler.

Committe deine Arbeit:

```bash
git add .
git commit -m "Step 01: manual setup, menu data and money formatting"
```

## Weiterlesen

- [Dev Container und Editor-Einrichtung](../concepts/dev-containers-and-editor-setup.md)
- [Was bewirkt `type: module` in der package.json?](../concepts/package-json-and-type-module.md)
- [ES-Module: import und export](../concepts/es-modules-import-export.md)
- [Was Vite unter der Haube macht](../concepts/what-vite-does-under-the-hood.md)
- [Primitive Werte vs. Referenzen](../concepts/primitives-vs-references.md)
- [Geld als ganzzahlige Cent](../concepts/money-as-integer-cents.md)
- [JSDoc als Typdokumentation](../concepts/jsdoc-as-type-documentation.md)

Weiter: [Step 02 – die funktionale Warenkorb-Logik](02-functional-cart-engine.md).
