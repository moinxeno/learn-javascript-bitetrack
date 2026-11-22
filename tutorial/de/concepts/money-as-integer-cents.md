# Geld als ganzzahlige Cent

> Verwendet in: [Step 01](../build/01-manual-setup-and-primitives.md) · Unverzichtbar für Step 02 (Summen, Rabatte, MwSt.)

## Die Frage

Ein Burger kostet 9,90 €. Warum speichern wir `priceCents: 990` statt `price: 9.9`?

## Denkmodell

JavaScript hat einen einzigen Typ `number`: eine binäre 64-Bit-Gleitkommazahl (IEEE 754).
Binäre Brüche können Halbe, Viertel und Achtel exakt darstellen, aber **keine** Zehntel oder
Hundertstel – so wie das Dezimalsystem ⅓ nicht exakt schreiben kann (0,333…). Der Computer speichert
also den nächstgelegenen Binärwert, und es entstehen winzige Fehler:

```js
0.1 + 0.2;            // 0.30000000000000004
0.07 * 100;           // 7.000000000000001
9.9 * 3;              // 29.700000000000003
```

**Ganzzahlen** dagegen sind exakt bis `Number.MAX_SAFE_INTEGER`
(9 007 199 254 740 991). Das sind etwa 90 Billionen Euro in Cent – genug für einen Food Truck.

Die Regel: **Mit ganzzahligen Cent rechnen, erst für die Anzeige formatieren.**

```text
Daten (Cent) ──► Berechnungen (Cent) ──► formatCents() ──► „9,90 €“ auf dem Bildschirm
```

## Minimalbeispiel

```js
// Classic Burger + Halloumi Burger + Pommes
// Gleitkomma: falsch
const total = 9.9 + 10.5 + 3.9;          // 24.299999999999997

// Ganzzahlige Cent: exakt
const totalCents = 990 + 1050 + 390;     // 2430
formatCents(totalCents);                 // "24,30 €"
```

## So nutzt BiteTrack das

- Jeder Preis in `src/data/menu.js` steht in einem Feld namens `priceCents`. Die Einheit ist Teil
  des Namens, damit niemand versehentlich Euro und Cent mischt.
- `formatCents` in `src/domain/money.js` lehnt alles ab, was keine Ganzzahl ist
  (`Number.isInteger`). Eine falsche Einheit scheitert laut, statt für einen Burger 0,10 €
  anzuzeigen.
- Die Formatierung nutzt das eingebaute `Intl.NumberFormat` mit der Locale `de-DE` und der Währung
  `EUR`: Komma als Dezimaltrennzeichen, Eurozeichen hinter der Zahl.
- Preise sind **Bruttopreise** (inklusive MwSt.), wie es das deutsche Recht für Preise gegenüber
  Verbrauchern verlangt. Steuersätze wie `0.07` sind kein Geld; sie bleiben Dezimalzahlen. Immer
  wenn ein Satz auf Cent angewendet wird, wird das Ergebnis mit `Math.round` auf ganze Cent
  zurückgerundet – das machst du in Step 02, wenn der Bon die in der Summe enthaltene MwSt. ausweist.

## Typische Stolperfallen

- **Zu früh oder zu oft runden.** Runde einmal pro berechnetem Betrag, an einer klar festgelegten
  Stelle (Step 02 bespricht Rundung pro Position vs. pro Summe).
- **Formatierte Strings vergleichen.** `formatCents(990)` liefert `"9,90 €"` mit einem
  **geschützten Leerzeichen** (U+00A0) vor dem `€`. Ein Test, der `'9,90 €'` mit normalem
  Leerzeichen erwartet, schlägt fehl. Vergleiche wo immer möglich Cent, keine Strings.
- **`toFixed` für Geld.** `(1.005).toFixed(2)` ergibt `"1.00"`, nicht `"1.01"` – aus demselben
  binären Grund. Nutze ganzzahlige Cent und `Intl.NumberFormat`.
- **Benutzereingaben mit `parseFloat` lesen.** Wandle Eingaben sofort in Cent um, zum Beispiel mit
  `Math.round(Number(input) * 100)`, und prüfe das Ergebnis mit `Number.isInteger`.
