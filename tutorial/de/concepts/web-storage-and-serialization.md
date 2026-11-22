# Web Storage und Serialisierung

> Verwendet in: [Step 06](../build/06-async-checkout-and-storage.md)

## Die Frage

Nach einem Neuladen kennt BiteTrack immer noch die heutigen Bestellungen und weiß, welche Artikel
ausverkauft sind. Wo wird das gespeichert, was kann schiefgehen, und warum begegnet der Ladecode
seinen eigenen Daten mit so viel Misstrauen?

## Denkmodell

Die **Web Storage API** gibt jedem **Origin** (Schema + Host + Port, z. B. `http://localhost:5173`)
zwei kleine Key-Value-Speicher:

| | `localStorage` | `sessionStorage` |
|---|---|---|
| Lebensdauer | bis zum Löschen (durch Code, Nutzer oder Browser) | bis der Tab geschlossen wird |
| Zwischen Tabs geteilt | ja, alle Tabs des Origins | nein, einer pro Tab |
| Übliche Größengrenze | etwa 5 MB pro Origin | etwa 5 MB pro Origin |

Die API ist winzig und **synchron**:

```js
localStorage.setItem('key', 'value');   // speichern
localStorage.getItem('key');            // 'value' oder null, wenn nicht vorhanden
localStorage.removeItem('key');         // löschen
```

Schlüssel und Werte sind **Strings**. Alles andere muss **serialisiert** – in einen String
verwandelt – und zurückgeparst werden. JSON ist das übliche Format:

```text
JavaScript-Objekt ──JSON.stringify──► String ──setItem──► Speicher
JavaScript-Objekt ◄──JSON.parse────── String ◄──getItem── Speicher
```

## Minimalbeispiel

```js
const data = { version: 1, orders: [{ id: 'TX-1', totalCents: 990 }] };
localStorage.setItem('demo', JSON.stringify(data));

const loaded = JSON.parse(localStorage.getItem('demo') ?? 'null');
loaded.orders[0].totalCents;   // 990
loaded === data;               // false – ein neues Objekt, nicht das Original
```

### Was JSON behält – und was verloren geht

```js
JSON.stringify({
  when: new Date('2026-11-22T12:00:00Z'),
  nothing: undefined,
  list: new Set([1]),
  map: new Map([[1, 2]]),
  fn() {},
  nan: NaN,
});
// '{"when":"2026-11-22T12:00:00.000Z","list":{},"map":{},"nan":null}'
```

- `Date` wird zu einem **String** – nach dem Parsen ist es kein `Date` mehr.
- Eigenschaften mit `undefined` und Funktionen **verschwinden**.
- `Set` und `Map` werden zu **leeren Objekten**.
- `NaN` und `Infinity` werden zu `null`.

Deshalb speichert BiteTrack nur einfache Daten: Strings, Ganzzahlen, Arrays und einfache Objekte. Der
Zahlungszeitpunkt wird von Anfang an als ISO-String (`paidAt`) gespeichert, sodass sich auf dem
Hin- und Rückweg nichts ändert.

## Gespeicherte Daten als nicht vertrauenswürdige Eingabe behandeln

Was aus dem Speicher zurückkommt, kann sein:

- von einer **älteren Version** deiner App mit einem anderen Format,
- **beschädigt** (halb geschrieben, von Hand bearbeitet),
- **manipuliert** – jeder kann es in den Entwicklerwerkzeugen ändern (*Application → Local Storage*).

Laden heißt also parsen **und validieren**. `parsePersistedData` in `src/services/persistence.js`:

1. gibt bei fehlendem Schlüssel `null` zurück,
2. fängt Fehler von `JSON.parse` ab,
3. prüft die Versionsnummer,
4. prüft jedes Feld, auf das sich die App verlässt (nicht negative Ganzzahlen, ein parsebares Datum,
   …),
5. gibt bei allem Unerwarteten `null` zurück – die App startet dann frisch, statt abzustürzen.

Und weil die Historie mit `innerHTML` gerendert wird, läuft jeder gespeicherte String trotzdem durch
`escapeHtml` (siehe [Rendering-Strategien](./dom-tree-and-rendering-strategies.md)).

## So nutzt BiteTrack das

| Entscheidung | Grund |
|---|---|
| Schlüssel `bitetrack:v1` plus `version: 1` im Inhalt | Ein künftiges Format kann `bitetrack:v2` nutzen und die alten Daten migrieren. |
| Speichert `stock` und `orders`, nicht den offenen Warenkorb | Historie und Bestand müssen überleben; ein unbezahlter Warenkorb ist eine bewusste Übung für dich. |
| Speichern ist ein **Subscriber** | `if (state.orders !== previousState.orders || state.stock !== previousState.stock) persistence.save(…)` – dank Unveränderlichkeit wird genau dann gespeichert, wenn sich die Daten geändert haben. |
| Der Speicher wird übergeben (`createPersistence(storage)`) | Die Tests nutzen `createMemoryStorage()`; Node hat kein `window.localStorage`. |
| Jeder Speicherzugriff steckt in `try…catch` | `setItem` wirft `QuotaExceededError`, wenn der Speicher voll ist; schon das *Lesen* von `window.localStorage` kann einen `SecurityError` werfen, wenn Website-Daten blockiert sind. BiteTrack funktioniert dann ohne Gedächtnis. |

## Typische Stolperfallen

- **Objekte direkt speichern.** `localStorage.setItem('cart', cart)` speichert den String
  `"[object Object]"`. Immer `JSON.stringify`.
- **`JSON.parse(null)`.** `getItem` liefert für einen fehlenden Schlüssel `null`, und
  `JSON.parse(null)` liefert `null` (es wandelt das Argument in den String `"null"` um). Behandle
  „fehlt“ explizit.
- **Sensible Daten.** Jedes Skript auf der Seite kann `localStorage` lesen, auch eingeschleuste.
  Speichere nie Passwörter, Tokens oder Zahlungsdaten. BiteTrack speichert überhaupt keine
  Kartendaten.
- **Große oder häufige Schreibvorgänge.** Die API ist synchron und blockiert den Main Thread.
  Speichere nur, wenn sich Daten geändert haben – genau das macht unser Subscriber.
- **Mehrere Tabs.** Zwei BiteTrack-Tabs teilen sich ein `localStorage`, haben aber getrennte Stores
  im Speicher; wer zuletzt speichert, gewinnt. Das Event `storage`
  (`window.addEventListener('storage', …)`) teilt einem Tab mit, wenn ein *anderer* Tab einen
  Schlüssel geändert hat – eine gute Erweiterungsübung.
- **Privates Surfen und Kontingente.** Der Speicher kann kleiner sein, am Ende der Sitzung gelöscht
  werden oder gar nicht verfügbar sein. Der Code muss ohne ihn weiter funktionieren.
