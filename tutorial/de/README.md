# BiteTrack-Tutorial

> 🇬🇧 [English version](../en/README.md)

Willkommen! In diesem Tutorial baust du **BiteTrack**, eine Kassen- und Bestands-App für einen
Food Truck – von einem leeren Ordner bis zu einer modularen Browser-App, nur mit JavaScript, HTML,
CSS und einem sorgfältig erklärten Build-Werkzeug.

## Wie dieses Tutorial aufgebaut ist

Die Dokumentation hat zwei Spuren:

| Spur | Ordner | Nutze sie, wenn du … |
|---|---|---|
| **Build** | [`build/`](build/) | … mitmachen und das Projekt Schritt für Schritt abtippen willst. |
| **Concepts** | [`concepts/`](concepts/) | … verstehen willst, *warum* etwas so funktioniert, wie es funktioniert. |

Jede Bauanleitung verlinkt die Konzepte, auf denen sie aufbaut. Du kannst die Concept-Seiten vorher,
hinterher oder immer dann lesen, wenn eine Frage auftaucht. Der
[Architekturüberblick](concepts/architecture-overview.md) zeigt das fertige Gesamtbild – nützlich
als Vorschau und als Rückblick.

### Zur Übersetzung

Die deutschen Seiten entsprechen inhaltlich den englischen unter [`../en/`](../en/README.md). Code,
Code-Kommentare, die Oberfläche der App, Testnamen und Commit-Nachrichten bleiben auf Englisch:
Jeder Code-Block in den Bauanleitungen ist eine exakte Kopie der Datei im Repository. Dateinamen
und Links sind in beiden Sprachen gleich, du kannst also jederzeit zwischen `de/` und `en/`
wechseln.

## Mit den Branches arbeiten

Jeder Step ist ein Git-Branch, und `main` enthält das fertige Projekt. Um bei einem späteren Step
einzusteigen oder deine Arbeit mit der Referenz zu vergleichen:

```bash
git switch step-03-dom-manipulation-and-rendering
npm ci
```

`npm ci` installiert genau die Versionen, die in `package-lock.json` stehen.

Um alles zu sehen, was ein Step geändert hat, vergleiche zwei benachbarte Branches:

```bash
git diff step-04-events-and-delegation step-05-custom-state-store -- src
```

> Die deutsche Übersetzung liegt nur auf `main`. Lies die Anleitung am besten auf `main` (zum
> Beispiel in einem zweiten Fenster oder im Browser) und wechsle die Branches nur für den Code.

## Lernpfad

| Step | Bauanleitung | Konzepte | Tests am Ende |
|---|---|---|---|
| 01 | [Manuelles Setup und primitive Werte](build/01-manual-setup-and-primitives.md) | [Dev Container und Editor-Einrichtung](concepts/dev-containers-and-editor-setup.md) · [Was bewirkt `type: module`?](concepts/package-json-and-type-module.md) · [ES-Module](concepts/es-modules-import-export.md) · [Was Vite unter der Haube macht](concepts/what-vite-does-under-the-hood.md) · [Primitive Werte vs. Referenzen](concepts/primitives-vs-references.md) · [Geld als ganzzahlige Cent](concepts/money-as-integer-cents.md) · [JSDoc als Typdokumentation](concepts/jsdoc-as-type-documentation.md) | – |
| 02 | [Die funktionale Warenkorb-Logik](build/02-functional-cart-engine.md) | [Array-Methoden: filter, find und reduce](concepts/array-methods-filter-find-reduce.md) · [Unveränderlichkeit und reine Funktionen](concepts/immutability-and-pure-functions.md) · [Testen mit dem Node-Test-Runner](concepts/testing-with-node-test-runner.md) | 54 |
| 03 | [DOM-Manipulation und Rendering](build/03-dom-manipulation-and-rendering.md) | [Der DOM-Baum und Rendering-Strategien](concepts/dom-tree-and-rendering-strategies.md) · [CSS Custom Properties](concepts/css-custom-properties.md) | 64 |
| 04 | [Events und Delegation](build/04-events-and-delegation.md) | [Warum Event Delegation?](concepts/event-bubbling-and-delegation.md) | 68 |
| 05 | [Ein eigener State Store](build/05-custom-state-store.md) | [Closures und privater Zustand](concepts/closures-and-private-state.md) · [Das Observer-Pattern (Pub/Sub)](concepts/observer-pattern-pub-sub.md) | 89 |
| 06 | [Asynchroner Checkout und Speicher](build/06-async-checkout-and-storage.md) | [Der JavaScript-Event-Loop und Promises](concepts/event-loop-and-promises.md) · [`async`/`await` und Fehlerbehandlung](concepts/async-await-and-error-handling.md) · [Web Storage und Serialisierung](concepts/web-storage-and-serialization.md) | 133 |
| – | – | [Architekturüberblick](concepts/architecture-overview.md) | – |

## Alle Concept-Seiten

**Werkzeuge und Einrichtung**
[Dev Container und Editor-Einrichtung](concepts/dev-containers-and-editor-setup.md) ·
[Was bewirkt `type: module`?](concepts/package-json-and-type-module.md) ·
[Was Vite unter der Haube macht](concepts/what-vite-does-under-the-hood.md) ·
[JSDoc als Typdokumentation](concepts/jsdoc-as-type-documentation.md) ·
[Testen mit dem Node-Test-Runner](concepts/testing-with-node-test-runner.md)

**Die Sprache**
[ES-Module](concepts/es-modules-import-export.md) ·
[Primitive Werte vs. Referenzen](concepts/primitives-vs-references.md) ·
[Geld als ganzzahlige Cent](concepts/money-as-integer-cents.md) ·
[Array-Methoden](concepts/array-methods-filter-find-reduce.md) ·
[Unveränderlichkeit und reine Funktionen](concepts/immutability-and-pure-functions.md) ·
[Closures und privater Zustand](concepts/closures-and-private-state.md) ·
[Der Event-Loop und Promises](concepts/event-loop-and-promises.md) ·
[`async`/`await` und Fehlerbehandlung](concepts/async-await-and-error-handling.md)

**Der Browser**
[Der DOM-Baum und Rendering-Strategien](concepts/dom-tree-and-rendering-strategies.md) ·
[CSS Custom Properties](concepts/css-custom-properties.md) ·
[Warum Event Delegation?](concepts/event-bubbling-and-delegation.md) ·
[Web Storage und Serialisierung](concepts/web-storage-and-serialization.md)

**Architektur**
[Das Observer-Pattern (Pub/Sub)](concepts/observer-pattern-pub-sub.md) ·
[Architekturüberblick](concepts/architecture-overview.md)

## Die Grundregel: keine Magie

- Keine Generatoren: Jede Datei wird von Hand geschrieben.
- Keine Frameworks, keine UI-Bibliotheken, kein TypeScript.
- Keine Auslassungen im Code: Jede Datei in einer Anleitung wird vollständig gezeigt.
- Ein Werkzeug, Vite – und du wirst wissen, was es tut.
