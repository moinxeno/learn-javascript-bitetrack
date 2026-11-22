# CSS Custom Properties

> Verwendet in: [Step 03](../build/03-dom-manipulation-and-rendering.md)

## Die Frage

Das dunkle Theme von BiteTrack ist ein einziger Block, der vierzehn Werte neu definiert – keine
einzige Komponentenregel ändert sich. Wie funktioniert das, und warum sind Custom Properties mehr
als „Variablen für CSS“?

## Denkmodell

Eine Custom Property ist eine Eigenschaft, deren Name mit `--` beginnt. Du **definierst** sie wie jede
andere Eigenschaft und **liest** sie mit `var()`:

```css
:root {
  --color-brand: #c2410c;          /* definieren */
}

.button {
  background-color: var(--color-brand);   /* lesen */
}
```

Drei Fakten erklären alles Weitere:

1. **Sie kaskadieren und vererben sich.** Eine Custom Property folgt der normalen Kaskade
   (Spezifität, Reihenfolge) und wird an alle Nachfahren vererbt. Auf `:root` (dem Element `<html>`)
   definiert, ist sie überall verfügbar. Auf `.cart` neu definiert, ändert sie sich nur innerhalb des
   Warenkorbs.
2. **Sie werden zur Laufzeit im Browser aufgelöst.** `var(--color-brand)` wird nachgeschlagen, wenn
   das Element gestylt wird. Ändere den Wert – per Media Query, Klasse oder JavaScript –, und alle
   Verwender aktualisieren sich sofort. (Präprozessor-Variablen wie `$brand` in Sass werden einmal zur
   Build-Zeit ersetzt.)
3. **Der Wert ist bloßer Text, bis er verwendet wird.** `--card-min-width: 15rem` wird so gespeichert,
   wie er ist, und erst geprüft, wenn `minmax(var(--card-min-width), 1fr)` ihn verwendet.

## Minimalbeispiel

```css
:root {
  --color-bg: white;
  --color-text: black;
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-bg: black;
    --color-text: white;
  }
}

body {
  background-color: var(--color-bg);
  color: var(--color-text);
}
```

Die Regel für `body` erwähnt den Dark Mode nie. Sie liest einfach den gerade aktiven Wert.

### Fallbacks

`var(--name, fallback)` nutzt den Fallback, wenn die Eigenschaft nicht definiert ist:

```css
.tag {
  color: var(--tag-color, var(--color-text-muted));
}
```

### Tokens aus JavaScript ändern

```js
document.documentElement.style.setProperty('--color-brand', 'rebeccapurple');
getComputedStyle(document.documentElement).getPropertyValue('--color-brand'); // "rebeccapurple"
```

Probier es in der Konsole von BiteTrack aus: Alle Buttons werden auf einmal lila.

## So nutzt BiteTrack das

`src/styles/tokens.css` ist die einzige Quelle der Wahrheit für das Design:

| Gruppe | Beispiele | Verwendet von |
|---|---|---|
| Farben | `--color-bg`, `--color-brand`, `--color-success` | allen Komponenten |
| Typografie | `--font-family`, `--font-size-s` … `--font-size-xl` | `base.css`, Komponenten |
| Abstände | `--space-1` (0.25rem) … `--space-6` (2rem) | Paddings, Gaps, Margins |
| Formen | `--radius-s`, `--radius-m`, `--shadow-card` | Karten, Buttons, Warenkorb |
| Layout | `--cart-width`, `--card-min-width` | `layout.css` |

Die Tokens nach ihrer **Rolle** zu benennen (`--color-brand`, `--color-on-brand`) statt nach ihrem
Aussehen (`--orange`), macht Theming erst möglich: Im dunklen Theme ist `--color-on-brand` eine
dunkle Farbe, und der Name passt trotzdem.

Die Abstandsskala bringt einen anderen Vorteil: Mit sechs erlaubten Abständen bleibt das Layout
einheitlich, ohne dass sich jemand Pixelwerte merken muss.

## Typische Stolperfallen

- **Custom Properties in Media-Query-Bedingungen.** `@media (min-width: var(--breakpoint))`
  funktioniert **nicht**: Media Queries werden für das ganze Dokument ausgewertet, nicht für ein
  Element, es gibt also nichts, wovon geerbt werden könnte. Deshalb schreibt `layout.css` `56rem`
  wörtlich hin, mit einem Kommentar.
- **Namen unterscheiden Groß- und Kleinschreibung.** `--Color-Brand` und `--color-brand` sind
  verschiedene Eigenschaften.
- **Ungültige Werte scheitern spät.** `--space-4: 1 rem` (mit Leerzeichen) wird klaglos gespeichert
  und macht erst die Eigenschaft kaputt, die ihn nutzt. Diese verhält sich dann, als wäre sie `unset`
  – sie erbt oder nimmt ihren Anfangswert an –, und nirgends erscheint ein Fehler. Untersuche das
  Element in den Entwicklerwerkzeugen, um den berechneten Wert zu sehen.
- **`var()` vergessen.** `padding: --space-4;` ist schlicht ungültig. Du brauchst immer
  `var(--space-4)`.
- **Kontrast in beiden Themes.** Jedes Farbpaar muss im hellen **und** im dunklen Modus lesbar sein.
  Prüfe Textfarben gegen ihre Hintergründe (WCAG AA verlangt 4,5 : 1 für normalen Text).
