# Das Observer-Pattern (Pub/Sub)

> Verwendet in: [Step 05](../build/05-custom-state-store.md) · Fortgesetzt in Step 06 (Persistenz)

## Die Frage

In Step 04 musste jeder Event-Handler wissen, welche Teile des Bildschirms er aktualisieren muss. Eine
neue Ansicht hinzuzufügen hieß, jeden Handler anzupassen. Wie kann der Code, der Daten *ändert*,
nichts von dem Code wissen, der Daten *anzeigt*?

## Denkmodell

Das Observer-Pattern teilt die Arbeit in zwei Rollen:

- das **Subjekt** (unser Store) hält Daten und führt eine Liste der Interessenten,
- **Observer** (unsere Subscriber) registrieren eine Funktion und werden aufgerufen, wenn sich die
  Daten ändern.

```mermaid
sequenceDiagram
  participant Button as Klick-Handler
  participant Actions
  participant Store
  participant Receipt as Bon-Subscriber
  participant Badge as Badge-Subscriber
  participant Notice as Hinweis-Subscriber
  Button->>Actions: addOne('side-fries')
  Actions->>Store: setState(updater)
  Store->>Store: next = updater(state)<br/>next !== state?
  Store->>Receipt: (state, previousState)
  Store->>Badge: (state, previousState)
  Store->>Notice: (state, previousState)
  Receipt->>Receipt: cart geändert → rendern
  Badge->>Badge: cart geändert → rendern
  Notice->>Notice: notice geändert → rendern
```

Das Subjekt weiß nicht, was seine Observer tun. Die Observer wissen nicht, wer die Daten geändert
hat. Neue Observer lassen sich hinzufügen, ohne irgendetwas anderes anzufassen – Step 06 fügt einen
hinzu, der die Bestellhistorie speichert.

### Observer oder Publish-Subscribe?

Die Begriffe werden oft gleichbedeutend verwendet. Genau genommen gilt:

- **Observer**: Subscriber registrieren sich *direkt* beim Subjekt. Das ist der Store von BiteTrack.
- **Publish-Subscribe**: Publisher und Subscriber kennen einander überhaupt nicht; ein **Broker**
  (ein „Event-Bus“) leitet Nachrichten nach **Thema** weiter (`bus.publish('cart:changed', …)`).

Unser Store ist die einfachere Observer-Form mit einem einzigen „Thema“: *Der Zustand hat sich
geändert.* Die Subscriber entscheiden selbst, welcher Teil sie interessiert.

## Minimalbeispiel

```js
function createSubject(value) {
  const observers = new Set();
  return {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      for (const observer of [...observers]) observer(value);
    },
    subscribe(observer) {
      observers.add(observer);
      return () => observers.delete(observer);
    },
  };
}

const temperature = createSubject(20);
const stop = temperature.subscribe((celsius) => console.log(`jetzt ${celsius} °C`));
temperature.set(22);   // "jetzt 22 °C"
temperature.set(22);   // nichts – unverändert
stop();
temperature.set(25);   // nichts – abgemeldet
```

## Designentscheidungen im Store von BiteTrack

| Entscheidung | Alternative | Warum wir sie gewählt haben |
|---|---|---|
| **Ein Zustandsobjekt**, als Ganzes ersetzt | Ein Subjekt pro Wert | Eine Quelle der Wahrheit; Actions können Warenkorb und Hinweis in einem einzigen, konsistenten Update ändern. |
| `(state, previousState)` an die Listener **pushen** | Listener rufen `getState()` auf (Pull) | Subscriber können Teilbereiche vergleichen, ohne eine eigene Kopie des alten Zustands zu halten. |
| **Updater-Funktionen** `setState((state) => next)` | `setState(nextState)` | Der Updater sieht immer den neuesten Zustand und fördert reine Funktionen. |
| **Änderungserkennung mit `Object.is`** | Tiefer Vergleich | Kostenlos dank unveränderlicher Updates: Ein neues Objekt bedeutet eine Änderung. |
| **Synchrone** Benachrichtigung | Bündeln in einem Microtask oder Animation Frame | Einfach und vorhersagbar: Wenn `setState` zurückkehrt, ist der Bildschirm aktuell. |
| **Prüfung von Teilbereichen in den Subscribern** (`state.cart !== previousState.cart`) | Selektoren mit Memoisierung | Reicht für drei Subscriber; leicht zu lesen. |

Bibliotheken wie Redux, Zustand oder die „Signals“ in mehreren Frameworks sind Verfeinerungen genau
dieser Ideen.

## So nutzt BiteTrack das

- `src/store/createStore.js` – das Subjekt: `getState`, `setState`, `subscribe`.
- `src/store/actions.js` – der einzige Code, der `setState` aufruft.
- `src/main.js` – drei Subscriber (Bon, Badge, Hinweis); Event-Listener rufen nur Actions auf.
- Die Werkzeugkiste in der Browser-Konsole stellt `subscribe` bereit, du kannst also einen eigenen
  Observer anhängen und jede Änderung beobachten.

## Typische Stolperfallen

- **Das Abmelden vergessen.** Ein Subscriber eines langlebigen Stores hält sich selbst (und alles,
  was er referenziert) am Leben. Heb die zurückgegebene Funktion auf und ruf sie auf, wenn eine
  Ansicht verschwindet.
- **Den Zustand verändern.** `state.cart.lines.push(…)` gefolgt von `setState((s) => s)` ändert die
  Daten, benachrichtigt aber niemanden, weil sich die Referenz nicht geändert hat. Erzeuge immer neue
  Objekte.
- **`setState` in einem Subscriber aufrufen.** Das löst eine verschachtelte
  Benachrichtigungsrunde aus, während die erste noch läuft. Mit unserem Store funktioniert das, aber
  man baut leicht eine Endlosschleife. Berechne lieber alles, was die Action braucht, im Updater der
  Action.
- **Die Listener-Menge während der Benachrichtigung ändern.** Unser Store iteriert über eine Kopie
  (`[...listeners]`); ohne sie würden während der Benachrichtigung hinzugefügte Listener in derselben
  Runde laufen und entfernte womöglich übersprungen. Die Tests in `tests/store.test.js` decken beide
  Fälle ab.
- **Ein Listener, der wirft, stoppt den Rest.** Wirft ein Subscriber einen Fehler, endet die Schleife,
  und spätere Subscriber verpassen die Änderung. Halte Subscriber klein und frei von Überraschungen;
  ein Store für die Produktion könnte jeden Aufruf in `try…catch` einpacken.
- **Zu viele Benachrichtigungen.** Mehrere `setState`-Aufrufe für eine Benutzeraktion erzeugen
  mehrere Render-Runden mit Zwischenzuständen. Fasse sie in einem Updater zusammen – so wie es jede
  Action von BiteTrack tut.
