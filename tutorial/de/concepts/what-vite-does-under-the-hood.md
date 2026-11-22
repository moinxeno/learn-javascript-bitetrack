# Was Vite unter der Haube macht

> Verwendet in: [Step 01](../build/01-manual-setup-and-primitives.md)

## Die Frage

Browser verstehen ES-Module nativ. Warum installieren wir dann überhaupt ein Werkzeug, und was macht
`npm run dev` eigentlich, was ein einfacher Dateiserver nicht könnte?

## Denkmodell

Vite hat **zwei völlig verschiedene Aufgaben**, eine pro Skript:

| | `npm run dev` | `npm run build` |
|---|---|---|
| Ziel | Schnelle Rückmeldung beim Programmieren | Kleine, schnelle Dateien für echte Nutzer |
| Was ausgeliefert wird | Deine Quelldateien, ein Modul pro Anfrage | Ein paar gebündelte, minifizierte Dateien in `dist/` |
| Bündeln | **Nein** – der Browser lädt Module nativ | **Ja** – erledigt Rolldown, der Bundler von Vite 8 |
| Extras | Hot Module Replacement, schreibt Bare Imports um | Hashes in Dateinamen, Source Maps, Tree-Shaking |

### Entwicklung: ein schlauer Dateiserver

1. Der Browser fragt `/` an → Vite schickt `index.html` mit einem zusätzlich eingefügten Skript:
   `/@vite/client`. Dieser Client öffnet eine WebSocket-Verbindung zurück zu Vite – daher die Zeilen
   `[vite] connecting…` und `[vite] connected.` in deiner Konsole.
2. Der Browser sieht `<script type="module" src="/src/main.js">` und fragt `main.js` an.
3. `main.js` importiert `./data/menu.js` → der Browser fragt es an. Und so weiter, eine Anfrage pro
   Modul.
4. Vite wandelt jede Datei bei Bedarf im Moment der Anfrage um: Es schreibt Bare Imports
   (`'some-package'`) in echte URLs um und könnte CSS oder andere Formate kompilieren. Unser
   einfaches JavaScript geht fast unverändert durch.
5. Wenn du eine Datei speicherst, sagt Vite das dem Client über den WebSocket, und die Seite
   aktualisiert sich.

### Produktion: ein Bundler

`vite build` beginnt bei `index.html`, folgt jedem `import` und schreibt:

```text
dist/index.html
dist/assets/index-<hash>.js       ← all our modules in one file, minified
dist/assets/index-<hash>.js.map   ← source map (we enabled it)
```

- **Bündeln** spart Roundtrips: eine Anfrage statt einer pro Modul.
- **Tree-Shaking** wirft Exporte weg, die niemand importiert.
- **Inhalts-Hashes** in Dateinamen erlauben Servern, Dateien für immer zu cachen: neuer Inhalt, neuer
  Name.

## Minimalbeispiel

Du kannst beide Modi selbst beobachten:

```bash
npm run dev       # dann: Entwicklerwerkzeuge → Tab Network → neu laden: main.js, menu.js, money.js …
npm run build     # sieh dir die Dateien in dist/ an
npm run preview   # liefert dist/ aus – der Tab Network zeigt eine einzige index-<hash>.js
```

## So nutzt BiteTrack das

- `index.html` liegt im **Wurzelverzeichnis** des Projekts, weil es der Einstiegspunkt von Vite ist.
- `vite.config.js` macht jede Einstellung explizit, auf die wir uns verlassen: feste Ports mit
  `strictPort`, `build.target: 'es2022'`, Source Maps.
- Wir haben **keine Laufzeit-Abhängigkeiten**, das Bundle in `dist/` enthält also nur unseren eigenen
  Code (etwa 3 kB in Step 01).
- Vite ist eine `devDependency`: Es erreicht nie den Browser der Nutzer.

## Typische Stolperfallen

- **`npm run dev` für Produktion halten.** Der Dev-Server ist nicht optimiert und nicht abgesichert.
  Veröffentliche den Inhalt von `dist/`.
- **Stille Portwechsel.** Standardmäßig weicht Vite auf den nächsten freien Port aus, wenn 5173
  belegt ist. Wir setzen `strictPort: true`, damit die URL, die du erwartest, immer die URL ist, die
  du bekommst.
- **Absolute Pfade.** `/src/main.js` heißt während der Entwicklung „vom Projektwurzelverzeichnis aus“
  und wird beim Build umgeschrieben. Pfade zu Dateien, die nicht verarbeitet werden sollen, gehören
  nach `public/` (Step 03).
- **Erwarten, dass Vite fehlende Endungen in Node repariert.** Vite löst `./menu` während der
  Entwicklung auf; Node nicht. Schreib immer `./menu.js`.
