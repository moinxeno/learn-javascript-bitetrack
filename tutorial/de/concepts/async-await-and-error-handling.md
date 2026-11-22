# async/await und Fehlerbehandlung

> Verwendet in: [Step 06](../build/06-async-checkout-and-storage.md)

## Die Frage

Der Checkout muss auf die Zahlung warten, kann auf erwartete Weise scheitern (Karte abgelehnt) oder
auf unerwartete (ein Bug, ein Ausfall) und darf die App nie in „Processing …“ hängen lassen. Wie
schreibst du das ohne ein Knäuel aus Callbacks?

## Denkmodell

`async` und `await` sind Syntax über Promises:

- Eine **`async`-Funktion gibt immer ein Promise zurück.** `return x` erfüllt es mit `x`; `throw e`
  lehnt es mit `e` ab.
- **`await promise` pausiert die async-Funktion** (nicht den Thread!), bis das Promise entschieden
  ist. Wird es erfüllt, ergibt `await` den Wert. Wird es abgelehnt, **wirft** `await` den Fehler in
  dieser Zeile.

Weil Ablehnungen zu Exceptions werden, funktioniert das normale `try … catch … finally` auch für
asynchronen Code:

```js
async function checkout() {
  try {
    const receipt = await paymentApi.charge(1629);   // kann nach 1,5 s werfen
    showSuccess(receipt);
  } catch (error) {
    showError(error);
  } finally {
    hideSpinner();   // läuft in beiden Fällen
  }
}
```

Dasselbe zum Vergleich mit `.then`-Ketten:

```js
function checkout() {
  return paymentApi
    .charge(1629)
    .then((receipt) => showSuccess(receipt))
    .catch((error) => showError(error))
    .finally(() => hideSpinner());
}
```

Beides ist gleichwertig. `await` liest sich von oben nach unten wie synchroner Code und erlaubt
normale Variablen, `if` und Schleifen zwischen den asynchronen Schritten.

## Minimalbeispiel: eigene Fehlerklassen

Nicht jeder Fehler ist gleich. Eine abgelehnte Karte gehört zum normalen Geschäft; ein `TypeError`
ist ein Bug. Eine Unterklasse von `Error` lässt dich die beiden unterscheiden:

```js
export class PaymentDeclinedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PaymentDeclinedError';
  }
}

try {
  await paymentApi.charge(990);
} catch (error) {
  if (error instanceof PaymentDeclinedError) {
    showMessageToCustomer(error.message);   // erwartet
  } else {
    console.error(error);                   // unerwartet: für die Entwicklerin oder den Entwickler loggen
    showMessageToCustomer('Payment failed. Please try again.');
  }
}
```

Wer `this.name` setzt, bekommt lesbare Stack-Traces und `console.error`-Ausgaben.

## So nutzt BiteTrack das

`actions.checkout()` in `src/store/actions.js`:

1. **Synchrone Prüfung und Sperre** – früh zurückkehren, wenn bereits eine Zahlung läuft oder der
   Warenkorb leer ist; sonst `checkout.status = 'processing'` setzen. Davor passiert kein `await`,
   ein Doppelklick kann also keine zwei Zahlungen starten (getestet: *charges only once when "Pay"
   is clicked twice*).
2. **`try { await paymentApi.charge(…) }`** – bei Erfolg erzeugt ein einziges `setState` die
   Bestellung, leert den Warenkorb, bucht den Bestand ab und entsperrt den Checkout.
3. **`catch (error)`** – ein einziges `setState` entsperrt den Checkout mit `status: 'failed'` und
   einer Meldung. `PaymentDeclinedError` zeigt seine eigene Meldung; alles andere wird mit
   `console.error` geloggt und durch eine allgemeine Meldung ersetzt.
4. **Jeder Pfad entsperrt.** Der Erfolgspfad und das `catch` verlassen beide `processing`. (Ein
   `finally` wäre das Werkzeug, wenn es ein gemeinsames Aufräumen für beide gäbe – hier setzt jeder
   Pfad einen anderen Status.)

Im Klick-Handler macht `void actions.checkout();` deutlich, dass wir das Promise absichtlich nicht
mit `await` abwarten: Alle Ergebnisse landen im Store, und die Subscriber rendern sie.

In den Tests übernehmen `async`-Testfunktionen und `assert.rejects` das Warten:

```js
it('rejects with a PaymentDeclinedError when the payment is declined', async () => {
  await assert.rejects(api.charge(990), PaymentDeclinedError);
});
```

## Typische Stolperfallen

- **`await` vergessen.** `const receipt = paymentApi.charge(990);` gibt dir ein *Promise*, keinen
  Beleg, und Fehler entkommen deinem `try`. Die Typprüfung des Editors bemerkt das oft.
- **Unbehandelte Ablehnungen.** Ein abgelehntes Promise, das niemand abfängt, loggt im Browser
  „Uncaught (in promise)“ und **beendet in Node den Prozess**. Jedes Promise braucht irgendwo ein
  `catch` – in BiteTrack innerhalb der Action selbst.
- **Die Oberfläche hängen lassen.** Vergisst ein Fehlerpfad, den Zustand „processing“
  zurückzusetzen, hängt die App für immer. Sorge dafür, dass *jeder* Pfad (Erfolg, erwarteter
  Fehler, unerwarteter Fehler) in einem stabilen Zustand endet.
- **Versehentlich nacheinander warten.** `await a(); await b();` läuft eins nach dem anderen. Sind
  die beiden unabhängig, lass sie parallel laufen: `await Promise.all([a(), b()])`.
- **Doppeltes Absenden.** Nutzer klicken zweimal, besonders wenn etwas langsam ist. Sperre synchron
  vor dem ersten `await` und zeige die Sperre in der Oberfläche (`aria-disabled`, `inert`).
- **`disabled` am fokussierten Button.** Deaktivierst du den gerade gedrückten Button, fällt der
  Tastaturfokus auf `<body>`. BiteTrack nutzt stattdessen `aria-disabled="true"` plus die Sperre der
  Action.
- **Zu viel abfangen.** Ein `catch (error) {}`, das alles verschluckt, versteckt Bugs. Behandle, was
  du erwartest, und logge den Rest.
