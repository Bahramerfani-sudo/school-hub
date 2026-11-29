# School Hub

Persönliche Schul-App für den Alltag an einer Schule in Mecklenburg-Vorpommern: Noten, Stundenplan, gelbe Karten, Joker, Hausaufgaben, Klassenarbeiten und Tests, Kalender, Schulregeln, Statistiken und Ziele an einem Ort.

**Zur App: https://bahramerfani-sudo.github.io/school-hub/**

School Hub ist eine Progressive Web App. Sie läuft im Browser, lässt sich wie eine App auf Handy, Tablet und Computer installieren, funktioniert offline und braucht weder Konto noch Server. **Alle Daten bleiben auf deinem Gerät.**

![Dashboard im hellen Design](docs/screenshots/dashboard-hell.jpg)

| Dunkles Design | Auf dem Handy |
| --- | --- |
| ![Dashboard im dunklen Design](docs/screenshots/dashboard-dunkel.jpg) | ![Dashboard, Schulregeln, Stundenplan und Noten auf dem Handy](docs/screenshots/mobil.jpg) |

Die Bilder zeigen den Demo-Modus mit erfundenen Beispieldaten.

---

## Funktionen

**Dashboard** – Begrüßung mit Datum und Uhrzeit, aktuelles Halbjahr, Live-Anzeige der laufenden oder nächsten Stunde mit Countdown, Tagesverlauf, Gesamtdurchschnitt mit Verlauf, offene Hausaufgaben, nächste Klassenarbeiten und Tests, Wochenübersicht, Countdown bis zu den nächsten Ferien, gelbe Karten und Maßnahmenstand, Joker, Ziele, regelbasierte Hinweise und die zuletzt eingetragenen Noten.

**Noten** – deutsches Notensystem 1–6 mit optionalem Plus/Minus und Zwischennoten (z. B. „2-3“, „2,5“). Fächer, Gewichtungen pro Leistungsart, pro Fach und pro Note, Halbjahres-, Schuljahres- und Gesamtansicht, sortier- und filterbare Notenliste, Fachseiten mit Verlauf, Diagramme sowie ein Notenrechner:
- Welche Note brauche ich für meinen Zielschnitt? (auch für den Gesamtdurchschnitt)
- Was passiert, wenn ich eine bestimmte Note bekomme?
- Wie viele gute Noten brauche ich noch?
- Welches Fach beeinflusst meinen Schnitt am stärksten?

Simulierte Noten werden nie gespeichert. Ist ein Ziel mit einer einzigen Note nicht erreichbar, sagt der Rechner das klar.

**Stundenplan** – fertig eingerichteter Plan mit Lehrkräften und Räumen, Tages- und Wochenansicht, Live-Status, Pausen, Alternativgruppen (Sprachen, WPMu, Förderunterricht), Bearbeitungsmodus, Vertretungen, Ausfälle, Raumänderungen und Zusatzstunden sowie eine Druckansicht.

**Gelbe Karten** – Karten mit Datum, Uhrzeit, Grund, Kategorie, Fach, Lehrkraft und Notizen. Skala von 0 bis 10 mit den offiziellen Maßnahmenstufen 3, 5, 8 und 10, Status je Maßnahme (offen, begonnen, abgeschlossen), Entfernung von Karten nach den Herbst-, Weihnachts-, Winter- und Osterferien mit vollständiger Historie, Statistiken, Zeitleiste, CSV-Export und Druckansicht.

**Joker** – je ein Klassenarbeits- und ein Test-Joker pro Halbjahr, Verknüpfung mit der Prüfung, Nachschreibtermin, Historie und Korrektur versehentlich markierter Nutzungen.

**Hausaufgaben** – Fälligkeit, Priorität, Status, geschätzter Aufwand, automatische Erkennung überfälliger Aufgaben, Filter, Sortierung, Statistik und Druckansicht.

**Klassenarbeiten und Tests** – Termine mit Themen, Lern-Checkliste, Lernfortschritt, Zielnote, Ergebnis, Übernahme der Note in die Notenliste (ohne Duplikate) und Joker-Verknüpfung.

**Kalender** – Monats-, Wochen- und Tagesansicht mit Hausaufgaben, Prüfungen, Ferien, Feiertagen in M-V, eigenen Terminen und unterrichtsfreien Tagen. An unterrichtsfreien Tagen, in den Ferien und an Feiertagen zeigt die App keinen laufenden Unterricht.

**Schulregeln** – das Schulmotto „Friedlich. Freundlich. Leise. Langsam.“, die offiziellen Regeln, Maßnahmenstufen und die Ferienregel. Eigene Regeln und Notizen lassen sich ergänzen und sind klar als eigene gekennzeichnet.

**Statistiken** – Notenverlauf, Fachvergleich, Verteilung, Leistungsarten, gelbe Karten, Hausaufgaben und Prüfungen mit Zeitfiltern (Woche, Monat, Halbjahr, Schuljahr, gesamt, eigener Zeitraum). Jedes Diagramm hat eine Tabellenansicht.

**Ziele** – Ziele für den Gesamt- oder Fachdurchschnitt, Zeiträume ohne gelbe Karte, erledigte Hausaufgaben, Prüfungsvorbereitung, Serien guter Noten oder eigene Ziele, jeweils mit Fortschritt. Dazu optionale Erfolge für positive Entwicklungen.

**Einstellungen** – Profil, Schuljahr und Halbjahresgrenzen, Kurse und Gruppen, Fächer, Notengewichtung, Zielwerte, Design (hell, dunkel, System, acht Akzentfarben, reduzierte Bewegung), Erinnerungen, Ferien, Unterrichtszeiten, Export, Import, Sicherung und Zurücksetzen.

**Außerdem** – globale Suche und Befehlspalette (⌘/Strg + K), Tastaturbedienung, Rückgängig für Änderungen, Benachrichtigungen im Fenster, automatisches Speichern, Druckansichten, Onboarding beim ersten Start und ein Demo-Modus.

Beim ersten Start sind Stundenplan, Fächer, Schulregeln und Ferientermine eingerichtet. Noten, gelbe Karten und Joker-Nutzungen sind leer.

## Deine Daten

- Alles wird lokal in der IndexedDB deines Browsers gespeichert. Es gibt keine Anmeldung, keinen Server, keine Analyse- oder Werbedienste und keine externen Schriftarten oder CDNs. Die App überträgt keine Schul- oder Notendaten.
- **Daten werden nicht zwischen Geräten synchronisiert.** Handy und Laptop haben jeweils ihren eigenen Datenbestand. Zum Übertragen exportierst du eine Sicherung (JSON) und importierst sie auf dem anderen Gerät.
- Ein Import wird vollständig geprüft, bevor er Daten ersetzt. Eine fehlerhafte Datei verändert nichts. Nach einem Import oder Zurücksetzen kannst du die Änderung rückgängig machen.
- Noten und gelbe Karten lassen sich zusätzlich als CSV exportieren (für Excel, LibreOffice oder Numbers).
- Browser können Website-Daten löschen, etwa beim Leeren des Verlaufs oder wenn Speicher knapp wird. Safari auf iPhone und iPad kann Daten von Websites entfernen, die länger nicht genutzt wurden. Als App auf dem Home-Bildschirm installiert ist das Risiko geringer. Die App bittet den Browser um dauerhaften Speicher und zeigt in den Einstellungen, wann du zuletzt gesichert hast – sichere trotzdem regelmäßig.
- Der Demo-Modus nutzt eine eigene Datenbank. Beispieldaten und echte Daten werden nie gemischt; beim Beenden wird die Demo-Datenbank gelöscht.

## Als App installieren

- **Android (Chrome, Edge, Samsung Internet):** Menü → „App installieren“ oder „Zum Startbildschirm hinzufügen“.
- **iPhone und iPad (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“.
- **Computer (Chrome, Edge):** Installieren-Symbol in der Adressleiste.

Nach dem ersten Laden funktioniert die App ohne Internet. Gibt es eine neue Version, erscheint ein Hinweis mit „Jetzt aktualisieren“.

## Entwicklung

Voraussetzungen: Node.js 22.12 oder neuer und npm.

```bash
npm install
npm run dev          # Entwicklungsserver mit Hot Reload
npm run build        # Typprüfung und Produktionsbuild nach dist/
npm run preview      # Produktionsbuild lokal ansehen (http://localhost:4173)
npm run typecheck    # nur Typprüfung
npm test             # Unit- und Integrationstests (Vitest)
```

Der Service Worker (Offline-Betrieb, Installation) ist nur im Produktionsbuild aktiv, also mit `npm run build` und `npm run preview`.

### End-to-End-Tests

```bash
npx playwright install chromium   # einmalig
npm run test:e2e                  # baut die App, startet die Vorschau und testet in Chromium
```

Die End-to-End-Tests prüfen zentrale Abläufe auf Desktop- und Handy-Größe, den Offline-Betrieb sowie die Barrierefreiheit aller Bereiche in hellem und dunklem Design mit axe-core. Ein vorhandenes Chrome lässt sich mit `CHROME_PATH=/pfad/zu/chrome npm run test:e2e` verwenden.

### Technik

React 19, TypeScript, Vite, Tailwind CSS 4, Zustand, Dexie (IndexedDB), Recharts, Lucide-Icons, vite-plugin-pwa (Workbox). Tests mit Vitest, Testing Library, fake-indexeddb, Playwright und axe-core.

```
src/
  domain/       Fachlogik ohne Oberfläche: Noten, Karten, Joker, Kalender, Stundenplan, Ziele, Import/Export
  data/         Speicher (Dexie), Store mit Rückgängig, abgeleitete Werte, Aktionen
  components/   Oberflächen-Bausteine, Formulare, Diagramme, Layout, Druckansichten
  pages/        die Bereiche der App
tests/          Unit- und Integrationstests
e2e/            End-to-End- und Barrierefreiheitstests
```

## Auf GitHub Pages veröffentlichen

1. Repository auf GitHub anlegen und den Code in den Branch `main` pushen.
2. Im Repository unter **Settings → Pages → Build and deployment** als Quelle **GitHub Actions** wählen.
3. Der Workflow `.github/workflows/deploy.yml` prüft Typen, führt die Tests aus, baut die App und veröffentlicht sie bei jedem Push auf `main`. Die Adresse lautet `https://<benutzername>.github.io/<repository>/`.

Die App nutzt relative Pfade und Hash-Routing (`#/noten`). Sie funktioniert deshalb unter jedem Unterpfad und braucht keine Weiterleitungsregeln. Für einen anderen Hoster genügt es, den Inhalt von `dist/` hochzuladen.

Bei Pull Requests laufen die End-to-End-Tests über `.github/workflows/e2e.yml`.

## Berechnungen und Regeln

**Fachdurchschnitt:** Σ(Note × Gewicht) ÷ Σ Gewicht. Gerechnet wird ungerundet, angezeigt mit zwei Nachkommastellen. Ein Fach ohne Noten hat keinen Durchschnitt und zählt nie als 0. Noten mit Gewicht 0 werden nicht mitgerechnet.

**Gesamtdurchschnitt:** standardmäßig der Durchschnitt der Fachdurchschnitte. In den Einstellungen lässt er sich auf „über alle Noten“ umstellen. Fächer ohne Benotung wie der Förderunterricht zählen nicht mit; ob ein Fach benotet wird, legst du pro Fach fest.

**Gewichtung:** Alle Leistungsarten starten mit Gewicht 1, weil die App keine offiziellen Gewichtungen erfindet. Du kannst Gewichte pro Leistungsart, pro Fach und für einzelne Noten festlegen. Es gilt: Gewicht der Note vor Gewicht im Fach vor allgemeinem Gewicht.

**Plus und Minus:** standardmäßig aus. Eingeschaltet gilt „2+“ = 1,75 und „2-“ = 2,25; die Abstufung ist einstellbar. „1+“ und „6-“ gibt es nicht.

**Gelbe Karten:** Maßnahmen gibt es ausschließlich bei 3, 5, 8 und 10 aktiven Karten:

| Stufe | Maßnahme |
| --- | --- |
| 3 | Dienst für eine Woche |
| 5 | Elterngespräch |
| 8 | schriftliche Missbilligung |
| 10 | Verweis |

Eine erreichte Stufe wird genau einmal erfasst, auch nach erneutem Laden. Nach den Herbst-, Weihnachts-, Winter- und Osterferien fragt die App, ob eine oder zwei Karten gelöscht wurden. Der Stand wird nie negativ, die Historie bleibt erhalten und jede Entfernung lässt sich zurücknehmen. Nach den Sommerferien gibt es keine automatische Rücksetzung.

**Joker:** Pro Halbjahr gibt es einen Klassenarbeits-Joker und einen Test-Joker. Ein Joker gilt nur für seine Prüfungsart und kann nicht doppelt genutzt werden. Mit dem neuen Halbjahr stehen wieder beide zur Verfügung. Frühere Nutzungen bleiben in der Historie.

**Halbjahre:** Voreingestellt sind diese Grenzen, die sich an den Ferien orientieren. Es sind keine offiziellen Termine – passe sie bei Bedarf in den Einstellungen an:

| Halbjahr | Zeitraum |
| --- | --- |
| 1. Halbjahr 2026/27 | 24.08.2026 – 07.02.2027 |
| 2. Halbjahr 2026/27 | 08.02.2027 – 15.08.2027 |
| 1. Halbjahr 2027/28 | 16.08.2027 – 04.02.2028 |
| 2. Halbjahr 2027/28 | 05.02.2028 – 06.08.2028 |

## Ferien in Mecklenburg-Vorpommern

Hinterlegt sind die offiziellen Termine für allgemein bildende Schulen:

| Ferien | 2026/27 | 2027/28 |
| --- | --- | --- |
| Herbstferien | 15.10. – 24.10.2026 | 14.10. – 23.10.2027 |
| Weihnachtsferien | 21.12.2026 – 02.01.2027 | 22.12.2027 – 04.01.2028 |
| Winterferien | 08.02. – 19.02.2027 | 05.02. – 17.02.2028 |
| Osterferien | 24.03. – 02.04.2027 | 12.04. – 21.04.2028 |
| Pfingstferien | 14.05. – 18.05.2027 | 02.06. – 06.06.2028 |
| Sommerferien | 05.07. – 14.08.2027 | 26.06. – 05.08.2028 |
| Unterrichtsfreie Tage | 07.05.2027 | 18.02.2028, 26.05.2028 |

Außerdem die Sommerferien 2026 (13.07. – 22.08.2026). Gesetzliche Feiertage in M-V (einschließlich Frauentag am 8. März und Reformationstag) berechnet die App selbst. Spätere Schuljahre trägst du unter **Einstellungen → Ferien** ein, sobald das Land sie veröffentlicht. Die App erfindet keine Termine.

Quellen: [Ferientermine des Landes Mecklenburg-Vorpommern](https://www.land-mv.de/seite/ferientermine/) und die Ferienübersichten der Kultusministerkonferenz für [2026/27](https://www.kmk.org/fileadmin/Dateien/pdf/Ferienkalender/FER2026_27.pdf) und [2027/28](https://www.kmk.org/fileadmin/Dateien/pdf/Ferienkalender/FER2027_28.pdf).

## Stundenplan

Der Plan ist aus der Vorlage übernommen. Bei Alternativgruppen (Französisch, Latein, Spanisch 1 und 2; WPMu 1, 4, 5, 6; Förderunterricht) wählst du deine Gruppe im Onboarding oder in den Einstellungen. Alternativen zählen immer als eine Stunde. Ohne Auswahl zeigt die App alle Möglichkeiten an.

Die Uhrzeit des 0. Blocks ist nicht bekannt und deshalb leer – du kannst sie unter **Einstellungen → Unterrichtszeiten** eintragen. Der 4. Block (13:35 – 14:20) stammt aus dem sichtbaren Ausschnitt der Vorlage.

## Tastenkürzel

| Kürzel | Aktion |
| --- | --- |
| ⌘/Strg + K oder / | Suche und Befehle |
| N | Schnell eintragen |
| ⌘/Strg + Z | Letzte Änderung rückgängig |
| G, dann D / N / S / C / J / H / P / K / R / T / Z / E | Zu Dashboard, Noten, Stundenplan, gelben Karten, Joker, Hausaufgaben, Prüfungen, Kalender, Regeln, Statistiken, Zielen, Einstellungen |
| ? | Alle Tastenkürzel anzeigen |
| Esc | Dialog schließen |

## Bekannte Einschränkungen

- Erinnerungen erscheinen nur, solange die App geöffnet ist. Für Benachrichtigungen bei geschlossener App wäre ein Push-Server nötig; School Hub verzichtet bewusst darauf.
- Keine Synchronisierung zwischen Geräten (siehe „Deine Daten“).
- Ferientermine sind bis zum Sommer 2028 hinterlegt.
- Die Uhrzeit des 0. Blocks fehlt, die Halbjahresgrenzen sind Vorschläge.

## Lizenzen

Schriften im Projekt: Ubuntu Sans (Ubuntu Font Licence 1.0) und Bricolage Grotesque (SIL Open Font License 1.1), siehe `src/assets/fonts/`. Icons: Lucide (ISC-Lizenz).
