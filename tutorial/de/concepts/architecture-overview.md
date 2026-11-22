# Architekturüberblick

> Der Abschluss des Tutorials. Lies ihn nach Step 06 – oder vor dem Start, um zu sehen, wohin die
> Reise geht.

## Die Frage

Sechs Steps, etwa 2.400 Zeilen JavaScript in `src/`, 650 Zeilen CSS, 133 Tests. Wie passen die Teile
zusammen, warum sind sie so geschnitten, wie sie sind, und was würde sich in einer größeren App
ändern?

## Die Schichten

BiteTrack ist in Schichten organisiert. **Jede Schicht darf nur aus den Schichten unter ihr
importieren.**

```mermaid
flowchart TB
  main["src/main.js<br/><i>Composition Root: verdrahtet alles, besitzt die DOM-Elemente</i>"]
  ui["src/ui/<br/><i>Views, Templates, Delegation, Fokus</i>"]
  store["src/store/<br/><i>createStore, Actions</i>"]
  services["src/services/<br/><i>Payment-API, Persistenz</i>"]
  domain["src/domain/<br/><i>reine Geschäftslogik</i>"]
  data["src/data/<br/><i>Menü, Rabattregeln</i>"]

  main --> ui
  main --> store
  main --> services
  main --> domain
  main --> data
  store --> domain
  store --> services
  ui --> domain
  domain --> data
```

Das sind die Imports **zur Laufzeit**, aus dem Quellcode ausgelesen. Imports, die nur Typen betreffen
und in JSDoc-Kommentaren stehen (`@typedef {import('…')}`), gibt es auch über Schichtgrenzen hinweg –
zum Beispiel kennt die Checkout-View den *Typ* `CheckoutState` aus `store/actions.js` –, aber sie
laden keinen Code.

| Schicht | Enthält | Kennt | Fasst nie an | Läuft in Node |
|---|---|---|---|---|
| `data/` | `MENU`, `TAX_RATES`, `CATEGORIES`, `MEAL_DEAL`, `DISCOUNT_CODES` | nichts | alles andere | ja |
| `domain/` | Warenkorb, Bestand, Preise, Bestellungen, Geldformatierung | data | DOM, Speicher, Zeit, Zufall | ja |
| `services/` | `paymentApi`, `persistence` | (nur Typen) | DOM, Store | ja, mit übergebenen Optionen / Speicher |
| `store/` | `createStore`, `actions` | domain, services | DOM | ja |
| `ui/` | Views und Templates, `delegate`, `renderKeepingFocus` | domain | Store, Speicher | Templates ja, DOM-Funktionen nein |
| `main.js` | Verdrahtung: Elemente, Subscriber, Event-Listener, Werkzeugkiste | alles | – | nein |

### Warum diese Richtung?

- **Der stabilste Code liegt ganz unten.** Eine Steuerregel oder die Warenkorb-Logik ändert sich
  selten und ist rein. Die Oberfläche ändert sich oft. Abhängigkeiten, die nach *unten* zeigen,
  bedeuten, dass Änderungen an der Oberfläche nie die Geschäftslogik kaputtmachen.
- **Alles unterhalb von `ui/` ist ohne Browser testbar.** 133 Tests laufen in Node in deutlich unter
  einer Sekunde, weil Domain, Store und Services nicht wissen, dass es das DOM gibt.
- **Es gibt keine Zyklen.** Zyklische Imports führen zu halb initialisierten Modulen; die Schichtung
  macht sie schon vom Entwurf her unmöglich.

## Ein Klick, von Anfang bis Ende

Was passiert, wenn eine Kundin oder ein Kunde **Pay 15,20 €** drückt:

```mermaid
sequenceDiagram
  autonumber
  actor User as Kundin / Kunde
  participant DOM as #checkout (delegierter Listener)
  participant Actions as store/actions.js
  participant Store as store/createStore.js
  participant Subs as Subscriber in main.js
  participant Pay as services/paymentApi.js
  participant LS as services/persistence.js

  User->>DOM: Klick auf button[data-action="pay"]
  DOM->>Actions: checkout()
  Actions->>Store: setState → checkout.status = "processing"
  Store->>Subs: (state, previousState)
  Subs->>Subs: Spinner, aria-disabled, inert, Hinweis
  Actions->>Pay: await charge(1520)
  Note over Pay: setTimeout 1,5 s – die Seite bleibt bedienbar
  Pay-->>Actions: Beleg (oder PaymentDeclinedError)
  Actions->>Store: setState → Bestellung, leerer Warenkorb, neuer Bestand, Status "idle"
  Store->>Subs: (state, previousState)
  Subs->>Subs: Menü (Bestand), Bon, Badge, Checkout, Historie, Hinweis
  Subs->>LS: save({ version: 1, stock, orders })
```

Beachte, was **nicht** passiert: Der Klick-Handler rendert nicht, die Action fasst das DOM nicht an,
die Payment-API weiß nichts vom Store, und die Persistenz weiß nichts von Zahlungen. Jedes Teil
erledigt eine Aufgabe und spricht über einfache Daten mit seinen Nachbarn.

## Die Prinzipien, und wo du ihnen begegnet bist

| Prinzip | Wo | Concept-Seite |
|---|---|---|
| Geld als ganzzahlige Cent, erst für die Anzeige formatiert | `domain/money.js`, jedes Feld `…Cents` | [Geld als ganzzahlige Cent](./money-as-integer-cents.md) |
| Daten als Daten: Menü und Rabattregeln sind Objekte, kein Code | `data/` | [Primitive Werte vs. Referenzen](./primitives-vs-references.md) |
| Reine Funktionen und unveränderliche Updates | `domain/`, alle Updater | [Unveränderlichkeit und reine Funktionen](./immutability-and-pure-functions.md) |
| „Dasselbe Objekt, wenn sich nichts ändert“ → billige Änderungserkennung | `cart.js`, `actions.js`, `createStore.js` | [Observer-Pattern](./observer-pattern-pub-sub.md) |
| Sicheres Rendern: Textknoten oder jeden Wert escapen | `ui/dom.js`, alle Templates | [Rendering-Strategien](./dom-tree-and-rendering-strategies.md) |
| Ein Listener pro Container | `ui/delegate.js`, `main.js` | [Event Delegation](./event-bubbling-and-delegation.md) |
| Privater Zustand durch Closures | `createStore`, `createActions`, `createPersistence` | [Closures](./closures-and-private-state.md) |
| Datenfluss in eine Richtung: Event → Action → Zustand → Subscriber | `main.js` | [Observer-Pattern](./observer-pattern-pub-sub.md) |
| Synchron sperren, vor dem ersten `await` | `actions.checkout` | [async/await](./async-await-and-error-handling.md) |
| Das Unreine übergeben (Zeit, Zufall, Speicher) | `paymentApi`, `persistence` | [Testen](./testing-with-node-test-runner.md) |
| Gespeicherte Daten als nicht vertrauenswürdige Eingabe behandeln | `parsePersistedData` | [Web Storage](./web-storage-and-serialization.md) |
| Barrierefreiheit gehört zum Feature | Fokus-Schlüssel, Live-Region, `aria-*`, `inert` | Steps 03–06 |

## Bewusste Kompromisse

BiteTrack ist ein Lernprojekt. Manche Entscheidungen würden sich in einer App für die Produktion
ändern:

| Hier | Warum es hier in Ordnung ist | In einer größeren App |
|---|---|---|
| Container werden komplett neu gerendert (`innerHTML`, `replaceChildren`) | Ein paar Dutzend Knoten; Fokus wird über `data-focus-key` wiederhergestellt | Eine DOM-Diffing-Bibliothek oder ein Framework aktualisiert nur, was sich geändert hat |
| Der ganze Zustand in einem Store, Teilbereiche von Hand in acht Subscribern verglichen | Leicht nachzuvollziehen | Selektoren mit Memoisierung oder feingranulare Reaktivität (Signals) |
| Eine Mock-Payment-API | Kein Konto, kein Netzwerk, deterministische Tests | Das SDK eines echten Anbieters, serverseitige Payment Intents, Webhooks |
| `localStorage` als einzige Datenbank | Ein Gerät, ein paar Hundert Bestellungen | Ein Backend; `localStorage` höchstens als Offline-Cache (IndexedDB für mehr Daten) |
| Tests ohne Typprüfung (kein `@types/node`) | Vite bleibt die einzige Abhängigkeit | `@types/node` hinzufügen oder auf TypeScript umsteigen |
| Kein Linter oder Formatter | Weniger Werkzeuge zu erklären | ESLint und Prettier, ausgeführt in CI |
| Preise und Bestand im Client | Kein Backend in diesem Tutorial | Der Server ist die Quelle der Wahrheit; der Client entscheidet nie über einen Preis |

## Von BiteTrack zu Frameworks

Alles, was du von Hand gebaut hast, hat ein Gegenstück in verbreiteten Werkzeugen. Wer die
selbstgebaute Version kennt, für den wirken die Werkzeuge weit weniger magisch:

| BiteTrack | Begegnet dir als |
|---|---|
| `cartTemplate(totals)` – Zustand rein, Markup raus | Komponenten (React, Vue, Svelte, Lit) |
| `delegate()` an einem Container | Event-Systeme von Frameworks, die intern delegieren |
| `createStore` + Subscriber | Redux, Zustand, Pinia, Signals |
| Actions mit Updatern | Reducer, Store-Actions |
| `renderKeepingFocus` | Reconciliation mit Schlüsseln (`key`-Props) |
| `escapeHtml` | Automatisches Escaping in JSX und Templates |
| Übergebene `paymentApi` / `storage` | Dependency Injection, Test-Doubles |

## Wie es weitergeht

- Die **Übungen** am Ende von [Step 06](../build/06-async-checkout-and-storage.md#übungen): den
  offenen Warenkorb speichern, Tabs mit dem Event `storage` synchronisieren, Barzahlung hinzufügen.
- **Veröffentliche es.** `npm run build` erzeugt statische Dateien in `dist/`; jeder statische
  Webhoster kann sie ausliefern. Liegt die App in einem Unterordner (zum Beispiel
  `https://example.com/bitetrack/`), setz `base: '/bitetrack/'` in `vite.config.js`.
- **Ergänze ein Backend.** Ersetze `services/paymentApi.js` und `services/persistence.js` durch
  Versionen, die per `fetch` mit einem Server sprechen. Dank der Schichtung ändert sich in `domain/`
  und `ui/` nichts, und `store/actions.js` bekommt lediglich neue Services übergeben.
