# Der DOM-Baum und Rendering-Strategien

> Verwendet in: [Step 03](../build/03-dom-manipulation-and-rendering.md) · Fortgesetzt in Step 04 und 05

## Die Frage

BiteTrack rendert das Menü mit `document.createElement`, den Bon mit einem Template Literal und
`innerHTML` und den Artikelzähler mit `textContent`. Warum drei Techniken, und wie entscheidest du,
welche du nimmst?

## Denkmodell

Der Browser parst dein HTML zu einem **Baum aus Objekten**: dem Document Object Model.
Jedes Element ist ein Knoten; Text zwischen Tags ist ein Textknoten; Attribute gehören zu ihrem
Element.

```text
document
└── html
    ├── head …
    └── body
        ├── header.site-header
        │   └── p#cart-count
        │       └── "4 items"              ← Textknoten
        └── main.layout
            ├── section.menu
            │   └── div#menu               ← gefüllt von renderMenu()
            └── aside.cart
                └── div#cart               ← gefüllt von renderCart()
```

Was du auf dem Bildschirm siehst, wird aus diesem Baum gezeichnet, nicht aus der HTML-Datei.
JavaScript ändert die Seite, indem es den Baum ändert. Alle drei Techniken tun das – sie
unterscheiden sich darin, **wie** du die neuen Knoten beschreibst:

| | `textContent` | `createElement` / `append` | `innerHTML` |
|---|---|---|---|
| Du lieferst | einen String | Knoten-Objekte | einen HTML-String |
| Der Browser | erzeugt einen Textknoten | nutzt deine Knoten | **parst** den String zu Knoten |
| HTML in der Eingabe | wird wörtlich angezeigt | wird wörtlich angezeigt (Strings werden Text) | wird **interpretiert** |
| Schreibaufwand | minimal | hoch | gering, liest sich wie HTML |
| Ohne Browser testbar | – | nein | ja, wenn der String aus einer reinen Funktion kommt |
| Ersetzt | alle Kinder | was du wählst (`replaceChildren`, `append`, …) | alle Kinder |

## Minimalbeispiel

Derselbe Listeneintrag auf drei Arten:

```js
const name = 'Hand-Cut Fries';

// 1. textContent – nur für reinen Text
li.textContent = name;

// 2. createElement – Knoten bauen
const li2 = document.createElement('li');
const strong = document.createElement('strong');
strong.textContent = name;
li2.append(strong, ' – 3,90 €');

// 3. innerHTML – HTML schreiben, jeden Wert escapen
list.innerHTML = `<li><strong>${escapeHtml(name)}</strong> – 3,90 €</li>`;
```

## Die Sicherheitsregel: Nicht vertrauenswürdigen Text nie als HTML parsen

`innerHTML` parst alles, was du ihm gibst. Enthält ein Wert Markup, wird er zu echten Elementen – und
Attribute wie `onerror` führen JavaScript aus:

```js
const code = '<img src="x" onerror="alert(document.cookie)">';
cart.innerHTML = `<p>Code ${code} is not valid.</p>`;           // führt das Skript aus!
cart.innerHTML = `<p>Code ${escapeHtml(code)} is not valid.</p>`; // zeigt den Text
```

Dieser Angriff heißt **Cross-Site Scripting (XSS)**. Zwei Details, die oft falsch verstanden werden:

- Mit `innerHTML` eingefügte `<script>`-Tags laufen **nicht** – das wiegt einen in falscher
  Sicherheit. Event-Handler-Attribute (`onerror`, `onload`, …) laufen **sehr wohl**.
- Escapen ist für **jeden** Wert in einem HTML-String nötig, auch für solche, die du heute für sicher
  hältst. Daten wechseln mit der Zeit ihre Herkunft: Unsere Menünamen kommen eines Tages von einem
  Server.

`textContent` und `el()` sind schon durch ihre Bauweise sicher, weil sie nie parsen.

## So nutzt BiteTrack das

| Stelle | Technik | Grund |
|---|---|---|
| Artikelzähler (`renderCartCount`) | `textContent` | Reiner Text, mehr braucht es nicht. |
| Menü (`renderMenu`) | `el()` → `createElement` | Viele Attribute (`data-*`, `disabled`, `aria-*`) und ein Button, mit dem Step 04 arbeitet. Sicher, ohne über Escaping nachzudenken. |
| Bon (`renderCart`) | Template Literal → `innerHTML` | Überwiegend statische Struktur, die sich als HTML gut liest. `cartTemplate` ist rein, also wird das gesamte HTML in Node getestet, inklusive eines XSS-Tests. |

### Neu rendern: ersetzen, nicht flicken

Beide Views werfen den alten Inhalt weg und bauen den neuen komplett auf
(`replaceChildren`, `innerHTML = …`). Das ist einfach und für ein paar Dutzend Knoten schnell genug.
Die Kosten zeigen sich woanders:

- **Fokus und Scroll-Position innerhalb des Containers gehen verloren**, weil das fokussierte Element
  nicht mehr existiert.
- **Event-Listener an den alten Knoten verschwinden** mit ihnen. Step 04 löst das mit *Event
  Delegation*: ein Listener am Container, der nie ersetzt wird.

Frameworks wie React vergleichen alten und neuen Baum und flicken nur die Unterschiede (DOM-Diffing).
Für BiteTrack ist „den kleinen Teil neu rendern, der sich geändert hat“ der richtige Kompromiss – und
Step 05 sorgt dafür, dass wir nur neu rendern, wenn sich die Daten tatsächlich geändert haben.

## Typische Stolperfallen

- **`innerHTML +=` in einer Schleife.** Jedes `+=` serialisiert den vorhandenen Inhalt, hängt an und
  parst alles neu. Bau zuerst den vollständigen String (`map(…).join('')`) und weise ihn dann einmal
  zu.
- **Arrays interpolieren.** `` `${items.map(toHtml)}` `` fügt Kommas zwischen die Einträge ein. Nutze
  `.join('')`.
- **`disabled="false"`.** Boolesche Attribute wirken durch ihre bloße Anwesenheit. Entferne das
  Attribut (`removeAttribute('disabled')`) oder setze die Eigenschaft (`button.disabled = false`).
- **Abfragen, bevor das Element existiert.** Klassische Skripte im `<head>` laufen, bevor der Body
  geparst ist. Modul-Skripte werden automatisch verzögert (deferred), daher kann `main.js` `#menu`
  direkt abfragen.
- **`innerText` statt `textContent`.** `innerText` hängt vom CSS ab (es überspringt versteckten Text
  und löst ein Layout aus). Zum Setzen von Text ist `textContent` die vorhersagbare Wahl.
