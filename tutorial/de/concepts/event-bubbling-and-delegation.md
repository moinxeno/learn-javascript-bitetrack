# Warum Event Delegation? – Event Bubbling erklärt

> Verwendet in: [Step 04](../build/04-events-and-delegation.md)

## Die Frage

Der Warenkorb von BiteTrack hat drei Buttons pro Zeile und wird nach jedem Klick komplett neu
gerendert. Trotzdem bekommt kein einziger Button je einen Listener, und alle funktionieren. Wie
geht das?

## Denkmodell

Wenn du auf ein Element klickst, benachrichtigt der Browser nicht nur dieses Element. Das Event
wandert in **drei Phasen** durch den DOM-Baum:

```text
            window
              │  1. Capture-Phase (oben → unten)
            document
              │
            <body>
              │
          <div id="cart">  ◄──────────────┐
              │                           │
          <li class="cart-line">          │ 3. Bubble-Phase (unten → oben)
              │                           │
   2. Ziel    <button data-action="increase">
```

1. **Capture**: von `window` hinunter bis zum Elternelement des Ziels. Listener, die mit
   `{ capture: true }` registriert wurden, laufen hier. Selten nötig.
2. **Target**: das angeklickte Element selbst.
3. **Bubble**: vom Ziel wieder **hinauf** bis zu `window`. Normale Listener laufen hier.

Ein Klick auf einen **+**-Button „passiert“ also auch auf seinem `<li>`, auf `#cart`, auf `<body>` –
jeder Vorfahre bekommt die Gelegenheit zu reagieren. **Event Delegation** nutzt das: Häng einen
Listener an einen stabilen Vorfahren und finde darin heraus, von welchem Nachfahren das Event kam.

Zwei Eigenschaften des Event-Objekts machen das möglich:

| Eigenschaft | Bedeutung | Im Warenkorb-Listener von BiteTrack |
|---|---|---|
| `event.target` | wo das Event **begann** (innerstes Element) | der `<button>` oder ein `<span>` darin |
| `event.currentTarget` | das Element, dessen Listener **gerade läuft** | immer `#cart` |

`event.target.closest(selector)` läuft dann vom Ziel aufwärts bis zu dem Element, das uns
interessiert.

## Minimalbeispiel

Ohne Delegation – ein Listener pro Button, nach jedem Rendern neu angehängt:

```js
function render() {
  list.innerHTML = items.map((item) => `<li><button data-id="${item.id}">Remove</button></li>`).join('');
  for (const button of list.querySelectorAll('button')) {
    button.addEventListener('click', () => remove(button.dataset.id));   // immer wieder
  }
}
```

Mit Delegation – ein Listener, einmal angehängt:

```js
list.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-id]');
  if (button && list.contains(button)) {
    remove(button.dataset.id);
  }
});

function render() {
  list.innerHTML = items.map((item) => `<li><button data-id="${item.id}">Remove</button></li>`).join('');
}
```

## Warum Delegation?

| Vorteil | Erklärung |
|---|---|
| **Überlebt das Neu-Rendern** | Der Container wird nie ersetzt, also geht sein Listener nie verloren. Später erzeugte Buttons funktionieren automatisch. |
| **Keine Listener-Buchhaltung** | Kein vergessenes `removeEventListener`, keine doppelten Listener nach dem zweiten Rendern, keine Speicherlecks. |
| **Weniger Listener** | Einer statt Hunderte – das zählt bei langen Listen, auch wenn für BiteTrack die ersten beiden Punkte wichtiger sind. |
| **Die Daten stehen im HTML** | Der Button sagt, was er tut (`data-action`, `data-item-id`). Der Handler ist generisch und leicht zu lesen. |

Wann du **nicht** delegieren solltest: bei einem einzelnen, dauerhaften Element wie dem
Rabattformular von BiteTrack. Ein direkter Listener ist dort einfacher, und man gewinnt nichts.

## So nutzt BiteTrack das

`src/ui/delegate.js` kapselt das Muster:

```js
delegate(cartContainer, 'click', 'button[data-action]', (event, button) => {
  const { action, itemId } = button.dataset;
  // …
});
```

- `menuContainer` und `cartContainer` stammen aus `index.html` und werden nie ersetzt, nur ihr
  **Inhalt**.
- Die Menü-Buttons tragen `data-action="add"`, die Warenkorb-Buttons `decrease`, `increase` oder
  `remove`.
- Deaktivierte Buttons lösen überhaupt keine `click`-Events aus. Ausverkaufte Artikel und
  ausgereizte **+**-Buttons brauchen daher keine zusätzliche Prüfung im Listener (wir prüfen den
  Bestand trotzdem – die Oberfläche darf nicht die einzige Schutzmaßnahme sein).
- Native `<button>`-Elemente lösen `click` auch bei den Tasten **Enter** und **Leertaste** aus,
  Tastaturnutzer bekommen also dasselbe Verhalten gratis. Ein anklickbares `<div>` täte das nicht.

## Typische Stolperfallen

- **Annehmen, `event.target` sei der Button.** Klick auf den Text in
  `<button>Add<span>…</span></button>`, und das Ziel ist das `<span>`. Nutze immer `closest()`.
- **Die `contains`-Prüfung vergessen.** `closest` kann einen passenden Vorfahren *außerhalb* deines
  Containers finden, wenn der Container selbst in einem solchen Element steckt.
- **Events, die nicht bubbeln.** `focus`, `blur`, `mouseenter` und `mouseleave` bubbeln nicht. Nutze
  für Delegation ihre bubbelnden Gegenstücke `focusin`, `focusout`, `mouseover` und `mouseout`.
- **`stopPropagation()` macht Delegation kaputt.** Stoppt irgendein Code ein Event auf dem Weg nach
  oben, sehen delegierte Listener darüber es nie. Vermeide `stopPropagation`, außer du meinst
  wirklich „niemand sonst darf reagieren“.
- **`preventDefault()` vs. `stopPropagation()`.** Die beiden haben nichts miteinander zu tun:
  `preventDefault` bricht die *Standardaktion* des Browsers ab (einem Link folgen, ein Formular
  absenden); `stopPropagation` stoppt die *Reise* des Events. Das Rabattformular braucht nur
  `preventDefault`.
- **Das Element neu rendern, das den Fokus hat.** Delegation hält die Listener am Leben, aber der
  fokussierte Button wird trotzdem ersetzt. BiteTrack stellt den Fokus mit `data-focus-key` wieder
  her (`renderKeepingFocus`).
