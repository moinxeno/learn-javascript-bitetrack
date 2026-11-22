# Closures und privater Zustand

> Verwendet in: [Step 05](../build/05-custom-state-store.md) · Schon vorhanden in Step 01–04

## Die Frage

`createStore` ist längst fertig gelaufen, und trotzdem liefert `getState()` den aktuellen Zustand –
und es gibt keinen Weg an diesen Zustand heran außer über die drei zurückgegebenen Funktionen. Wo
lebt der Zustand, und warum kann niemand sonst ihn anfassen?

## Denkmodell

Eine Funktion ist in JavaScript nicht nur Code. Wenn sie erzeugt wird, behält sie eine Verbindung zu
dem **Scope**, in dem sie entstanden ist – den Variablen, die an dieser Stelle sichtbar waren. Diese
Kombination aus Funktion und gemerktem Scope ist eine **Closure**.

```text
createStore(initialState) wird aufgerufen
│
├── Scope dieses Aufrufs:  state = {…}   listeners = Set{}
│        ▲          ▲          ▲
│        │          │          │
├── getState ───────┘          │      jede zurückgegebene Funktion behält
├── setState ──────────────────┤      eine Verbindung zum SELBEN Scope
└── subscribe ─────────────────┘

createStore gibt { getState, setState, subscribe } zurück – der Scope bleibt am Leben,
weil die Funktionen ihn noch referenzieren.
```

Zwei Folgen:

1. **Die Variablen leben so lange wie eine Funktion, die sie nutzt.** Der Scope wird nicht
   weggeworfen, wenn `createStore` zurückkehrt.
2. **Nur diese Funktionen können sie sehen.** Es gibt keine Syntax, um `state` von außen zu lesen.
   Die Variable ist privat – nicht per Konvention, sondern durch die Regeln der Sprache.

Jeder **Aufruf** erzeugt einen neuen Scope. Zwei Stores haben zwei getrennte `state`-Variablen.

## Minimalbeispiel

```js
function createCounter() {
  let count = 0;                 // privat
  return {
    increment() {
      count += 1;
      return count;
    },
    current() {
      return count;
    },
  };
}

const a = createCounter();
const b = createCounter();
a.increment();
a.increment();
b.increment();
a.current();   // 2
b.current();   // 1 – eigener Scope
a.count;       // undefined – nicht erreichbar
```

### Closures vs. Klassen mit privaten Feldern

Modernes JavaScript hat auch wirklich private Klassenfelder:

```js
class Counter {
  #count = 0;
  increment() {
    this.#count += 1;
  }
}
```

Beides funktioniert. BiteTrack nutzt Factory-Funktionen mit Closures, weil:

- es kein `this` gibt, Methoden also frei weitergereicht werden können: `getState: store.getState`
  in `main.js` funktioniert; eine Klassenmethode, die `this` nutzt, würde ihr Objekt verlieren, wenn
  man sie abtrennt;
- es kein `new` gibt, keine Vererbung, nichts zu vergessen;
- der ganze Store in eine kleine Funktion passt, die sich von oben nach unten liest.

## So nutzt BiteTrack das

Closures sind seit dem ersten Step im Projekt – Step 05 macht sie nur zum Hauptwerkzeug:

| Wo | Was gemerkt wird |
|---|---|
| `src/domain/money.js` (Step 01) | `formatCents` nutzt `euroFormatter`, eine Konstante auf Modulebene – auch Module sind Scopes. |
| `delegate()` (Step 04) | Der innere `listener` merkt sich `selector` und `handler`; die zurückgegebene Aufräumfunktion merkt sich `listener`. |
| `getCart: () => cart` (Step 04) | Die Pfeilfunktion liest bei jedem Aufruf den **aktuellen** Wert von `cart`. |
| `createStore()` (Step 05) | `state` und `listeners`. |
| `createActions(store, menu)` (Step 05) | `store` und `menu`, damit `actions.addOne(id)` nur die ID braucht. |
| Updater in den Actions | `store.setState((state) => addItem(state.cart, itemId))` – der Updater merkt sich `itemId`. |

## Typische Stolperfallen

- **Einen Wert statt einer Variablen einfangen.** Eine Closure merkt sich die *Variable*, nicht den
  Wert zum Zeitpunkt der Erzeugung. Deshalb lieferte `getCart: () => cart` in Step 04 immer den
  aktuellen Warenkorb, während `cart: cart` für immer den leeren Start-Warenkorb gespeichert hätte.
- **Veraltete Werte in langlebigen Closures.** Das umgekehrte Problem: Kopierst du einen Wert in ein
  lokales `const` und nutzt es später in einem Callback weiter, siehst du den alten Wert. Lies aus der
  Quelle (`store.getState()`), wenn der Callback läuft.
- **`var` in Schleifen.** `for (var i = 0; i < 3; i++) setTimeout(() => console.log(i));` gibt
  `3 3 3` aus, weil es für die ganze Schleife nur ein `i` gibt. `let` erzeugt pro Durchlauf eine neue
  Bindung und gibt `0 1 2` aus.
- **Versehentlich festgehaltener Speicher.** Alles, was eine Closure referenziert, bleibt im Speicher,
  solange die Closure existiert. Ein Subscriber, der nie abgemeldet wird, hält seinen ganzen Scope am
  Leben. Heb die Funktion auf, die `subscribe` zurückgibt, und ruf sie auf, wenn der Subscriber nicht
  mehr gebraucht wird.
- **„Privat“ heißt nicht „unveränderlich“.** `getState()` liefert das echte Zustandsobjekt. Aufrufer
  könnten es verändern – sie sollten es nur nicht. Unsere Konvention unveränderlicher Updates (und
  eingefrorener Testeingaben) deckt das ab.
