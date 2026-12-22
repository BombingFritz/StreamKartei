# Stream-Kartei

Öffentliche Website mit dem letzten Stand der Spielfiguren aus dem Twitch-Stream von BombingFritz. Zuschauer, die im Spiel eine Figur haben, sehen hier jederzeit deren Werte, auch wenn gerade kein Stream läuft und der Server aus ist.

**Adresse:** https://bombingfritz.github.io/StreamKartei/

- **Startseite** (`/`): Auswahl des Spiels, je Spiel „Spielstand vom …“.
- **UBOAT** (`/uboat/`):
  - oben das Boot als Seekarte mit dem Turmemblem des Bootes (derzeit nur U-68): Bootsnummer, Kommandant (als „KptLn.“, das Spiel kennt keine Dienstgrade), Nummer der laufenden bzw. letzten Feindfahrt, Typ, Stärke der Besatzung und Kennzahlen; daneben die Bilanz dieser Feindfahrt (versenkte Schiffe, Tonnage, letzte Versenkung, berechnet aus den Versenkungen),
  - „Leistungen unter Kommandant …“ (die Karriere: Kommandoübernahme, Treffer, Tiefe, Stunden auf See …),
  - die ganze Besatzung in den Gruppen Kommandant, Offiziere, Matrosen; die Gruppen sind beim Laden zugeklappt. In jeder Gruppe steht die Reserve am Ende. Filter nach Aufenthalt und Suche nach Namen; je Person die Zahl der eigenen Feindfahrten (gut sichtbar unter dem Namen), Fähigkeiten und Charakterzüge mit Erklärung aus den Spieltexten beim Überfahren mit der Maus, Antippen oder mit der Tastatur (`skillDescriptions`, `traitDescriptions`; ohne Text bleibt der Begriff schlicht; bei Matrosen steht „Der Matrose …“ statt „Der Offizier …“ der Spieltexte, `textFuerRolle` in `kartei.js`), Orden (mit kleinem Piktogramm in Tintenfarbe, im Umriss an den echten Orden angelehnt: Kreuz am Band, Steckkreuz, Strahlenstern, Kranz mit Boot, Halskreuz mit Eichenlaub/Schwertern/Brillanten, Spange, Helm über Schwertern; ohne Hakenkreuz, Adler und Hoheitszeichen, die Stellen bleiben leer) und eine aufklappbare Akte mit Lebenslauf und Leistungen (nach Art gruppiert),
  - darunter die Liste der Versenkungen (am Handy als Karten), darüber die geschätzte versenkte Ladung je Art in Tonnen (nicht die BRT: etwa 2 m³ Laderaum je BRT geteilt durch einen Staufaktor je Ladungsart, höchstens 1,6 t je BRT, bei Öl 1,4 t, ab 1942 85 % davon wegen leichter beladener Schiffe; abgeglichen an 21 versenkten Schiffen mit bekannter Ladung, Test in `format-test.js`; die Methode steht aufklappbar auf der Seite, die Werte in `LADUNG` in `kartei.js`),
  - die Ehrentafel der Gefallenen,
  - ganz unten die aktiven Mods des Spielstands (DLC, Steam Workshop mit Link, Sonstige; ohne das Spiel selbst). Im Beispielmodus ohne Links, weil die Workshop-Nummern dort erfunden sind. Stammt die Liste aus einem älteren Spielstand derselben Kampagne (`modsSavedAt` vor `savedAt`), steht „Liste aus dem Spielstand vom …“ darüber. Liefert der Server keine Liste (`mods: null`), steht dort ein Hinweis.
  - Nicht angezeigt: die zurückgelegte Strecke (`distanceTravelled`, Einheit ungeklärt) und die Gedenktafeln (`plaques`, Wunsch des Nutzers).
- **RimWorld** (`/rimworld/`, Daten aus der RimWorld-Mod über den Server):
  - im Kopf ohne Stempel „Streng geheim“ (passt nicht zu RimWorld); „Letzte Meldung vom“ mit dem Datum im Spiel (aus `colony.json`, sonst die echte Speicherzeit),
  - oben die Kolonie als Karte: Name, Fraktion, Tag seit der Landung, Erzähler, Schwierigkeit, Biom, Bewohner, Stimmung, Karma und Wohlstand in Silber, ein Klick darauf führt zur Statistik (fehlt `colony.json`, entfällt die Karte),
  - Personalakten der Kolonisten: Name mit Vor- und Nachname, Rolle, Alter, Xenotyp, Stimmung, Tage in der Kolonie, Eigenschaften, Gesundheit (wie im Spiel: fehlt ein Körperteil, entfallen die Befunde an Teilen darunter; gleiche Befunde als „×2“), Ausrüstung, Getötete, Beziehungen als aufklappbare, gegliederte Liste (Partnerschaft, Familie, Freunde, Zwiespältig, Feinde und Rivalen, mit der Meinung in beide Richtungen), Fertigkeiten aufklappbar (beim Laden zu, im Titel die drei besten) als Balken (0–20, ▲ Interesse, ▲▲ Leidenschaft, gesperrte durchgestrichen) und eine aufklappbare Akte mit dem Lebenslauf (Kindheit, Erwachsenenalter); Angaben, Fertigkeiten und Lebenslauf sind beim Laden zugeklappt, ein Klick auf den Namen klappt alle drei auf oder zu; Stempel nur für besondere Lagen wie „mit einer Karawane unterwegs“ (kein Stempel „Zuschauerfigur“, das sind fast alle),
  - „Wir gedenken: …“ mit den Verstorbenen als Friedhof (Grabstein mit Name und Todestag, Erdhügel, darunter die Angaben; eigene CSS-Zeichnung, keine Spielgrafik), nach Todestag sortiert, wenn er lesbar ist. Gleiche Namen (ein Zuschauer bekommt nach dem Tod seiner Figur eine neue mit demselben Namen) werden durchnummeriert: „Rübe I“, „Rübe II“ … erst die Verstorbenen nach Todestag, dann die Lebenden,
  - Unterseite **Soziales Geflecht** (`/rimworld/geflecht/`): oben ein Organigramm aller Lebenden, darunter Paare und Familien. Grüne Linie = Freundschaft, rote = Feindschaft, je dicker, desto stärker (Mittel beider Meinungen); halb und halb = zwiespältig; Herz = Liebespaar, Herz und Ringe = verheiratet, Totenkopf = beide sind Rivalen und das Mittel liegt bei −30 oder darunter (`SCHLIMME_FEINDSCHAFT` in `kartei.js`). Ein Klick auf eine Person zeigt nur ihre Linien und ihre Beziehungen,
  - Unterseite **Reichtum & Tierzucht** (`/rimworld/kolonie/`): Wohlstand mit Anteilen, Vorräte (mit Einzelposten, sobald die Mod `items` je Sorte mit `label`, `count`, `value`, `nutrition` schickt; Pemmikan zählt dann je 16 Stück als eine Portion, und das Essen steht getrennt nach Mahlzeiten und roher Nahrung da), Tiere mit Zuchtlinien (die aktiven Mods stehen unten auf der Hauptseite, bekannte mit Link zum Steam Workshop, Liste `RIMWORLD_WORKSHOP` in `kartei.js`; die alten Adressen `/rimworld/vorraete/` und `/rimworld/tiere/` leiten hierher weiter); oben ein Link zum Regelwerk mit Befehlen, Preisen und Mechaniken (https://bombingfritz.github.io/RimWorld-Preisliste/).
  - Gleiche Aktenoptik wie UBOAT, aber ohne Marine-Elemente: „Personalakte“ statt „Soldbuch“, Schablonenschrift statt Fraktur, schiefergrüner Aktendeckel.

Rein statisch: HTML, CSS und Vanilla-JavaScript, kein Build-Schritt, keine Abhängigkeiten. Keine Cookies, kein Tracking, keine fremden Skripte oder Schriften. Twitch-Namen stehen nie auf der Seite, nur die Namen im Spiel.

## Woher die Daten kommen

```
Twitch Companion JS server (Streaming-PC)
   └─ GitHub-API ──> Zweig „data“ dieses Repositorys: index.json, uboat/crew.json,
                     rimworld/pawns.json, rimworld/colony.json (von der RimWorld-Mod an den Server geschickt)
                                     │
Website (GitHub Pages, Zweig „main“) ──fetch im Browser──> raw.githubusercontent.com/BombingFritz/StreamKartei/data/…
```

- Die Daten veröffentlicht der Server ([BombingFritz/Twitch-Companion-JS-server](https://github.com/BombingFritz/Twitch-Companion-JS-server)) im Zweig `data`. Der Zweig hat immer genau einen Commit; er gehört allein dem Server.
- Das **Datenformat** ist in der Server-Spec [`docs/specs/stream-kartei.md`](https://github.com/BombingFritz/Twitch-Companion-JS-server/blob/main/docs/specs/stream-kartei.md) festgelegt (Server-Issue BombingFritz/Twitch-Companion-JS-server#84). Diese Website ist nur Verbraucher.
- GitHub hält die Dateien bis zu etwa 5 Minuten im Cache. Neue Spielstände erscheinen also mit etwas Verzögerung (dazu kommt der Mindestabstand von 10 Minuten zwischen Veröffentlichungen beim Server).
- Zuschauer mit `!privat` filtert schon der Server heraus.

## Beispielmodus

In [`beispiel/`](beispiel/) liegen **erfundene** Daten im selben Format: für UBOAT 25 Crewmitglieder, 3 Gefallene und ein ausgedachtes Boot mit 10 Versenkungen; für RimWorld die Dummys der Mod (4 Kolonisten, 1 Verstorbener, Kolonie „Spargelhof“), so wie der Server sie veröffentlicht. Die Seiten nehmen sie je Datei

- wenn die Adresse `?beispiel` enthält, z. B. https://bombingfritz.github.io/StreamKartei/?beispiel, oder
- wenn die Datei im Zweig `data` noch fehlt (GitHub antwortet mit 404), z. B. solange die Mod noch keinen RimWorld-Stand geschickt hat.

Dann steht oben deutlich „Beispieldaten“. Andere Ladefehler (keine Verbindung, kaputte Datei) zeigen einen Hinweis mit „Erneut versuchen“ statt einer leeren Seite.

Weitere Hinweise auf der Seite:
- Spielstand älter als 7 Tage: „Länger nicht gespielt“.
- `schemaVersion` größer als 1: „Neueres Datenformat“; die Seite zeigt trotzdem, was sie kennt.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.html` | Startseite |
| `uboat/index.html` | UBOAT-Seite |
| `rimworld/index.html`, `rimworld/kolonie/index.html` | RimWorld: Personalakten und Unterseite Reichtum & Tierzucht |
| `assets/css/kartei.css` | Gestaltung im Stil der Marine der 1940er: Unterlage aus Aktenkarton, Akten, Soldbuch-Formular, Seekarte, Stempel; nur CSS, ohne Bilder und ohne Hoheitszeichen; einzige Zeichnungen sind die eigenen Ordens-Piktogramme als SVG aus `kartei.js` (hell und dunkel nach Systemeinstellung, Handy und PC) |
| `assets/img/vorschau.jpg` | Vorschaubild für Links (1200 × 630): Aktenordner mit dem Logo von BombingFritz (Logo vom Nutzer bereitgestellt) |
| `assets/img/turm/u-68.webp` | Turmemblem von U-68 (vom Nutzer generiert und frei verwendbar, 21.12.2026; freigestellt, 360 × 291). Erscheint oben rechts auf der Seekarte, nur wenn das Boot in den Daten so heißt (`TURMEMBLEME` in `uboat.js`) |
| `assets/img/favicon.svg` | Seitensymbol: Karteikasten in den Farben der Seite (eigene Zeichnung, ohne Hoheitszeichen) |
| `assets/fonts/` | Frakturschrift UnifrakturMaguntia für Vordrucke und Titel (SIL Open Font License 1.1, Lizenz daneben); liegt hier, damit kein fremder Server abgerufen wird |
| `assets/js/kartei.js` | Gemeinsame Hilfen: Laden mit Beispiel-Rückfall, Aufbereiten, Datum, Sortierung; läuft auch in Node für die Tests |
| `assets/js/start.js`, `assets/js/uboat.js`, `assets/js/rimworld.js`, `assets/js/kolonie.js` | Aufbau der einzelnen Seiten |
| `beispiel/` | Erfundene Beispieldaten |
| `test/format-test.js` | Prüft Beispieldaten und Hilfen |
| `tools/serve.js` | Kleiner Server zum lokalen Testen |
| `tools/stand.js` | Setzt die Versionskennung `?v=…` (Prüfwert über Skripte und Stile) in allen Seiten; nach jeder Änderung an `assets/js` oder `assets/css` ausführen |
| `assets/js/notfall.js` | Lädt als erstes Skript: bricht ein Skript beim Laden ab, zeigt die Seite „Neu laden“ statt leer zu bleiben |
| `.nojekyll` | GitHub Pages veröffentlicht die Dateien unverändert |

Eine neue Spielseite: eigener Ordner wie `uboat/` oder `rimworld/`, eigenes Skript, Eintrag in `SPIELSEITEN` in `assets/js/kartei.js`. Spiele aus `index.json` ohne eigene Seite zeigt die Startseite mit „Seite folgt“.

## Lokal testen

Voraussetzung: Node.js (jede aktuelle Version), sonst nichts.

```powershell
node tools/serve.js
```

Dann im Browser http://localhost:8080/?beispiel öffnen. Ohne `?beispiel` versucht die Seite die echten Daten von GitHub zu laden und nimmt die Beispieldaten nur, solange der Zweig `data` fehlt.

Tests (ohne Abhängigkeiten):

```powershell
node test/format-test.js
```

Eine echte Datei vom Server lässt sich mitprüfen: `node test/format-test.js <crew.json> [<index.json>]`.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Fanprojekt ohne Verbindung zu den Herstellern der Spiele; keine Logos oder Grafiken aus den Spielen.
