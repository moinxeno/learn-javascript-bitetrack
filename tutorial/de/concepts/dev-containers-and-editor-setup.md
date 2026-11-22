# Dev Container und Editor-Einrichtung

> Verwendet in: [Step 01](../build/01-manual-setup-and-primitives.md)

## Die Frage

„Bei mir läuft’s“ ist der älteste Bug der Softwareentwicklung. Wie stellen wir sicher, dass alle
Lernenden BiteTrack mit derselben Node-Version und denselben Werkzeugen ausführen – egal, ob sie
macOS, Windows oder Linux nutzen, und egal, welche Variante von VS Code sie bevorzugen?

## Denkmodell

Ein **Dev Container** ist ein ganz normaler Docker-Container plus eine JSON-Datei, die drei Fragen
beantwortet:

1. **Welches Image?** Das Betriebssystem und die Werkzeuge im Container (bei uns: Debian 13,
   Node 26, npm, Git).
2. **Wie ist mein Projekt angebunden?** Dein Projektordner auf dem Host wird in den Container
   eingehängt (gemountet). Du bearbeitest also von beiden Seiten aus dieselben Dateien.
3. **Was soll der Editor tun?** Welche Ports weitergeleitet, welche Extensions installiert und
   welcher Befehl nach dem Erstellen ausgeführt werden soll.

Das Format ist eine offene Spezifikation ([containers.dev](https://containers.dev)). Microsoft VS
Code, GitHub Codespaces, JetBrains-IDEs, DevPod und das offizielle Kommandozeilenwerkzeug können es
alle lesen.

```mermaid
flowchart LR
  subgraph Host["Dein Rechner"]
    Editor["Editor-Oberfläche"]
    Folder["Projektordner"]
  end
  subgraph Container["Dev Container (Debian 13, Node 26)"]
    Node["node / npm / vite"]
    Workspace["/workspaces/bitetrack"]
    Volume[("node_modules-Volume")]
  end
  Folder <-- Bind Mount --> Workspace
  Workspace --- Volume
  Editor -- "führt Befehle aus in" --> Node
  Node -- "Port 5173 weitergeleitet" --> Editor
```

## Minimalbeispiel

Die kleinste sinnvolle `devcontainer.json` besteht nur aus einem Image:

```json
{
  "image": "mcr.microsoft.com/devcontainers/javascript-node:5-26-trixie"
}
```

## So nutzt BiteTrack das

Die Datei von BiteTrack ergänzt ein paar bewusst gewählte Einstellungen. Jeder Schlüssel wird in
[Step 01, Schritt 4](../build/01-manual-setup-and-primitives.md#schritt-4-die-entwicklungsumgebung)
erklärt. Zwei davon verdienen einen genaueren Blick:

### Den Image-Tag lesen

`mcr.microsoft.com/devcontainers/javascript-node:5-26-trixie`

| Teil | Bedeutung |
|---|---|
| `mcr.microsoft.com/devcontainers/javascript-node` | Das gepflegte Node.js-Dev-Container-Image von Microsoft. |
| `5` | Major-Version des **Images** (nicht von Node). Innerhalb von `5` bekommst du Sicherheitsupdates, aber keine Breaking Changes. |
| `26` | Node.js 26, das aktuelle LTS-Release. |
| `trixie` | Debian 13 als Basissystem. |

Ein Tag wie `5.2.7-26-trixie` würde das Image vollständig festnageln. Das ist reproduzierbarer, aber
du bekommst Sicherheitskorrekturen dann nicht mehr automatisch. Für ein Lernprojekt ziehen wir
`5-26-trixie` vor.

### Warum `node_modules` in einem Volume liegt

Dein Projektordner wird zwischen Host und Container geteilt. Würde auch `node_modules/` geteilt,
landeten bei einer Installation im Container **Linux**-Binärdateien darin, und der Host (macOS oder
Windows) könnte sie nicht mehr ausführen. Vite 8 hängt von solchen nativen Paketen ab
(`@rolldown/binding-linux-arm64-gnu` vs. `@rolldown/binding-darwin-arm64`).
Der Eintrag `mounts` gibt dem Container ein eigenes `node_modules/` auf einem Docker-Volume:

- Host und Container behalten jeweils eine funktionierende Installation,
- unter macOS und Windows ist das Volume außerdem deutlich schneller als der geteilte Ordner.

Der Preis: Ein neues Volume gehört `root`. Deshalb beginnt `postCreateCommand` mit
`sudo chown node:node node_modules`.

## Extensions

Wir empfehlen nur Extensions, die es auf **beiden** Marktplätzen gibt: dem Visual Studio
Marketplace von Microsoft und [Open VSX](https://open-vsx.org), den VSCodium und Code - OSS nutzen.
Die Verfügbarkeit auf Open VSX wurde am 22. November 2026 geprüft.

| Extension | Warum BiteTrack sie empfiehlt | Open VSX |
|---|---|---|
| `EditorConfig.EditorConfig` | Setzt `.editorconfig` um (2 Leerzeichen, LF, UTF-8). | ja |
| `usernamehw.errorlens` | Zeigt Typfehler aus unseren JSDoc-Kommentaren direkt in der Zeile. | ja |
| `DavidAnson.vscode-markdownlint` | Hält das Markdown des Tutorials einheitlich. | ja |
| `streetsidesoftware.code-spell-checker` | Findet Tippfehler in Code-Kommentaren und Doku. | ja |
| `bierner.markdown-mermaid` | Rendert Diagramme wie das oben in der Markdown-Vorschau. | ja |
| JavaScript-Sprachfunktionen, JavaScript-Debugger | IntelliSense aus JSDoc, Breakpoints. | in alle Editoren eingebaut |

**Nur bei Microsoft:** Die Extension *Dev Containers* (`ms-vscode-remote.remote-containers`) ist
proprietär. Ihre Lizenz erlaubt sie nur in Microsofts VS Code, und sie liegt nicht auf Open VSX.
Dasselbe gilt für Microsofts andere *Remote*-Extensions.

Hinweis zur deutschen Doku: Der *Code Spell Checker* prüft standardmäßig nur Englisch und markiert
deshalb in `tutorial/de/` viele Wörter. Wer das stört, installiert zusätzlich die Extension
*German - Code Spell Checker* (`streetsidesoftware.code-spell-checker-german`, ebenfalls auf Open
VSX) und aktiviert sie mit `"cSpell.language": "en,de"` in den eigenen Einstellungen.

Bewusst **nicht** empfohlen: ESLint- und Prettier-Extensions (das Projekt hat noch keine Linter-
oder Formatter-Konfiguration, und wir fügen keine Werkzeuge hinzu, die wir nicht erklärt haben)
sowie *Live Server* (Vite ist bereits unser Dev-Server).

## VSCodium und Code - OSS unter Linux

VSCodium, Code - OSS (zum Beispiel das Paket `code` unter Arch Linux) und andere Open-Source-Builds
können die Extension *Dev Containers* nicht nutzen. Du hast drei Möglichkeiten:

### 1. Lokales Node.js, kein Container (am einfachsten, voll unterstützt)

Installiere Node.js 26 mit deinem Paketmanager oder einem Versionsmanager wie `fnm` oder `nvm`.
Öffne den Ordner in VSCodium. Es liest `.vscode/extensions.json` und schlägt alle fünf Extensions
aus Open VSX vor.

### 2. Die offizielle Dev-Container-CLI

Das Kommandozeilenwerkzeug baut und startet **denselben** Container aus derselben Datei:

```bash
npx @devcontainers/cli up --workspace-folder .
npx @devcontainers/cli exec --workspace-folder . npm run inspect:menu
```

Diesen Weg haben wir geprüft: Node 26, npm, `npm run inspect:menu` und `npm run build`
funktionieren im Container. Zwei Einschränkungen:

- Die CLI installiert **keine** Editor-Extensions. Dein Editor bleibt auf dem Host und nutzt die
  Extensions aus `.vscode/extensions.json`.
- Die CLI setzt `forwardPorts` **nicht** um
  ([devcontainers/cli#22](https://github.com/devcontainers/cli/issues/22)). Damit du den Dev-Server
  im Browser öffnen kannst, muss Vite im Container auf allen Netzwerkschnittstellen lauschen:

  ```bash
  npx @devcontainers/cli exec --workspace-folder . npm run dev -- --host 0.0.0.0
  ```

  Unter Linux mit nativem Docker ist die IP-Adresse des Containers vom Host aus erreichbar
  (du findest sie mit `docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' <container-id>`),
  du kannst also `http://<container-ip>:5173` öffnen. Wir haben die CLI unter macOS getestet, wo
  Container-IPs nicht erreichbar sind; dieser letzte Teil ist von uns daher **nicht geprüft**. Die
  unterstützte Alternative ist die Eigenschaft `appPort`, die Ports wie `docker run -p`
  veröffentlicht. Wir nutzen sie nicht, weil sie mit der Port-Weiterleitung von Microsoft VS Code
  kollidiert.

### 3. DevPod mit einer Community-Extension

[DevPod](https://devpod.sh) ist ein Open-Source-Werkzeug, das `devcontainer.json` liest. Es
integriert sich offiziell in VS Code und JetBrains-IDEs und bindet andere Editoren per SSH an. Für
VSCodium gibt es eine Community-Extension, *DevPod Containers*
(`3timeslazy.vscodium-devpodcontainers`), auf Open VSX. Ihr letztes Release (0.0.18) stammt vom
Mai 2025, betrachte sie also als experimentell. Diesen Weg haben wir **nicht** getestet.

## Typische Stolperfallen

- **Installieren auf dem Host und im Container mit geteiltem `node_modules`.** Die Ursache von
  Fehlern wie „cannot find module @rolldown/binding-…“. Das Volume in unseren `mounts` verhindert
  das; falls du es je entfernst, führe `npm ci` auf der Seite erneut aus, auf der es kaputtging.
- **„Port 5173 is already in use“** innerhalb oder außerhalb des Containers. Unser
  `strictPort: true` lässt Vite mit einem Fehler abbrechen, statt still auf 5174 auszuweichen.
  Beende den anderen Prozess oder übergib `-- --port 5174`.
- **Vite über einen veröffentlichten Port nicht erreichbar.** Im Container bedeutet `localhost` den
  Container selbst. Veröffentlichte Ports (`appPort`, `docker run -p`) brauchen `--host 0.0.0.0`;
  die Port-Weiterleitung des Editors (Microsoft VS Code) nicht.
- **Dateien gehören root.** Passiert, wenn du im Container als `root` arbeitest.
  `remoteUser: "node"` verhindert das.
