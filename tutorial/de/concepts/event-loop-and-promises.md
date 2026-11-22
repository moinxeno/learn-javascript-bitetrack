# Der JavaScript-Event-Loop und Promises

> Verwendet in: [Step 06](../build/06-async-checkout-and-storage.md)

## Die Frage

JavaScript läuft auf einem einzigen Thread. Und doch dreht sich der Spinner, die Seite scrollt und
der Screenreader sagt „Processing payment“ an, während BiteTrack 1,5 Sekunden auf die Zahlung
wartet. Wer übernimmt das Warten – und warum friert `await` die Seite nicht ein?

## Denkmodell

Die JavaScript-Engine kann immer nur eine Sache gleichzeitig tun. Um sie herum stellt der Browser
(oder Node) Helfer bereit, die warten *können*: Timer, Netzwerk, Benutzereingaben. Koordiniert werden
sie vom **Event-Loop**:

```text
┌──────────────── JavaScript-Engine ─────────────────┐
│  Call Stack: der Code, der gerade läuft            │
└───────────────────────────▲────────────────────────┘
                            │ 1. laufen, bis der Stack leer ist
                            │ 2. ALLE Microtasks ausführen
                            │ 3. den Browser rendern lassen (falls nötig)
                            │ 4. EINEN Task nehmen, weiter bei 1
        ┌───────────────────┴──────────────────┐
        │ Microtask-Queue: Promise-Callbacks,   │  ← wird jedes Mal komplett geleert
        │ Code nach `await`, queueMicrotask     │
        └───────────────────────────────────────┘
        ┌───────────────────────────────────────┐
        │ Task-Queue: Timer, Klicks, Netzwerk-  │  ← einer pro Runde
        │ Events, …                             │
        └───────────────────────────────────────┘
                            ▲
        Browser-/Node-APIs (setTimeout, fetch, …) übernehmen das
        Warten AUSSERHALB der Engine und reihen danach einen Task ein.
```

Die wichtigsten Folgen:

- **Langer synchroner Code blockiert alles**: keine Klicks, kein Rendern, keine Timer – bis er fertig
  ist.
- **Warten kostet nichts**: `setTimeout(resolve, 1500)` übergibt den Timer an den Browser und kehrt
  sofort zurück. 1,5 Sekunden lang ist die Engine frei, andere Events zu bearbeiten und den Spinner
  zu rendern.
- **Microtasks laufen vor dem nächsten Task und vor dem Rendern.** Promise-Callbacks kommen daher
  „bald“, aber immer erst, nachdem der aktuelle Code fertig ist.

## Minimalbeispiel

Sag die Ausgabe voraus, bevor du sie liest:

```js
console.log('1 sync start');
setTimeout(() => console.log('5 timeout (task)'), 0);
Promise.resolve().then(() => console.log('3 promise (microtask)'));
queueMicrotask(() => console.log('4 queueMicrotask'));
(async () => {
  console.log('2 inside async, before await');
  await null;
  console.log('4b after await (microtask)');
})();
console.log('2b sync end');
```

Ausgabe (ausgeführt in Node 26; Browser folgen denselben Regeln und geben dieselbe Reihenfolge aus):

```text
1 sync start
2 inside async, before await
2b sync end
3 promise (microtask)
4 queueMicrotask
4b after await (microtask)
5 timeout (task)
```

- Eine `async`-Funktion läuft **synchron bis zu ihrem ersten `await`**.
- `setTimeout(…, 0)` heißt nicht „jetzt“ – es heißt „als Task, nach allen Microtasks“.

## Promises

Ein **Promise** ist ein Objekt, das für einen Wert steht, der erst später existiert. Es befindet sich
in einem von drei Zuständen:

```text
            ┌──► fulfilled (erfüllt, mit einem Wert)
pending ────┤
            └──► rejected  (abgelehnt, mit einem Fehler)
```

Einmal entschieden (settled), ändert es sich nie wieder. Du reagierst darauf mit
`.then(onFulfilled)`, `.catch(onRejected)` und `.finally(onSettled)` – oder mit `await` (siehe
[async/await und Fehlerbehandlung](./async-await-and-error-handling.md)).

Um eine Callback-basierte API in ein Promise zu verwandeln, nutzt du den Konstruktor. Das `wait` von
BiteTrack macht genau das:

```js
export function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);   // the browser calls resolve after ms milliseconds
  });
}
```

Die Funktion, die an `new Promise` übergeben wird (der *Executor*), läuft sofort. Sie bekommt
`resolve` und `reject`; der Aufruf einer der beiden entscheidet das Promise.

## So nutzt BiteTrack das

Der Bezahlvorgang, Schritt für Schritt durch den Event-Loop:

| Runde | Was läuft | Sichtbares Ergebnis |
|---|---|---|
| Task: Klick auf „Pay“ | `actions.checkout()` läuft synchron bis `await paymentApi.charge(…)`: Die Action sperrt den Checkout mit `setState`, die Subscriber rendern den Spinner und setzen `inert`. `charge` startet den Timer und gibt ein ausstehendes Promise zurück. Der Klick-Handler kehrt zurück. | – |
| Rendern | Der Browser zeichnet. | Spinner, ausgegrautes Menü, „Processing payment …“ |
| ~1,5 s voller Tasks | Andere Events können laufen (Scrollen, Animationen). Klicks aufs Menü werden durch `inert` und die Sperre der Action blockiert. | Der Spinner dreht sich weiter |
| Task: Timer feuert | `resolve()` wird aufgerufen → Microtask eingereiht. | – |
| Microtasks | Der Code nach `await` läuft weiter: `setState` mit der Bestellung, die Subscriber rendern. | Leerer Warenkorb, neue Bestellung in der Historie |

Die wichtige Zeile in `actions.js` ist der Kommentar *„No `await` before the lock is set“*: Alles vor
dem ersten `await` läuft im selben Task, also kann sich kein zweiter Klick zwischen die Prüfung und
die Sperre schieben.

## Typische Stolperfallen

- **Erwarten, dass `setTimeout(fn, 0)` vor Promise-Callbacks läuft.** Es läuft nach allen
  Microtasks.
- **Aktives Warten.** `while (Date.now() < end) {}` blockiert die Seite vollständig. Warte immer mit
  einem Timer oder einem Event.
- **Vergessen, dass Code nach `await` später läuft.** Der Zustand kann sich inzwischen geändert haben –
  deshalb lesen unsere Updater den *aktuellen* Zustand (`store.setState((state) => …)`) statt einer
  Kopie von vor dem `await`.
- **Endlose Microtasks.** Eine Promise-Kette, die immer neue Microtasks einreiht, hungert das Rendern
  genauso aus wie eine lange Schleife, weil die Queue vollständig geleert wird, bevor der Browser
  zeichnet.
- **Genauigkeit von Timern.** Verzögerungen sind Mindestwerte, keine Garantien. Hintergrund-Tabs
  drosseln Timer auf höchstens einmal pro Sekunde.
