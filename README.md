# Sportboard

Trainings-App fürs iPhone, die die bisherige Trainings-Excel ersetzt. Technisch aufgebaut wie das Aufgabenboard:
statische Web-App ohne Build-Schritt (GitHub Pages), Google Apps Script als Backend, ein Google Sheet als Speicher.
Optik und Bedienung nach der SATE App (dunkel, Reiter-Leiste unten mit Plus-Kreis).

## Reiter

| Reiter | Inhalt |
|---|---|
| Start | Begrüßung, laufendes bzw. nächstes Training, Woche im Zyklus, diese Woche in Zahlen, Körpergewicht, letzte Einheiten, Einstellungen |
| Plan | Trainingstage und Übungen mit der 3-Wochen-Welle (Sätze, Wdh. von–bis, RIR), Tempo, Pause, Ziel; alle Übungen mit Muskelgruppen und Gewichtsschritt |
| ＋ Training | Einheit starten, Satz für Satz eintragen: Gewichtsvorschlag, Werte vom letzten Mal, Stepper für kg und Wdh. |
| Fortschritt | 1RM-Verlauf je Übung, Tonnage je Woche, Sätze pro Muskel im Vergleich zur Empfehlung, Körpergewicht |
| Verlauf | Kalender und alle Einheiten (ansehen, korrigieren, löschen) |

## Aufbau

```
index.html, manifest.webmanifest   Gerüst, CSP (Daten nur an script.google.com), iPhone-Meta-Tags
css/tokens.css                     Farben und Maße der SATE App
css/style.css                      Leiste, Ansichten, Blätter, Stepper, Listen, Diagramme
js/config.js                       nur API_URL (öffentlich, kein Geheimnis)
js/api.js                          einzige Stelle mit Netzwerk: POST {code, action, table, id, data} als text/plain
js/store.js                        Zustand: bestätigter Stand + laufende Änderungen, Cache im Gerät, Rückgängig
js/rules.js                        Regeln des Backends im Browser (sofortige Anzeige), getestet gegen Code.gs
js/calc.js                         Trainingsrechnung: 1RM, Last, Tonnage, Dauer, Zykluswoche, Gewichtsvorschlag
js/model.js                        Abfragen auf dem Datenstand (Plan, letzte Einheit, Vorschlag, Verlauf …)
js/ui/                             Ansichten und Bausteine
apps-script/Code.gs                Backend
apps-script/tests/                 Tests (jsc) und lokale Vorschau
icons/icon-1024.png                Vorlage des App-Icons; tools/make_icons.py erzeugt daraus alle Größen
```

## Rechenregeln

| Größe | Regel | Abweichung zur Excel |
|---|---|---|
| Last eines Satzes | (kg + Zusatzgewicht) × Wdh.; bei Haltezeit-Übungen 0 | Zusatzgewicht zählt mit |
| Geschätztes 1RM | (kg + Zusatz) × Faktor(Wdh.), Tabelle der Excel für 1–15 Wdh. | 2 Wdh. mit 1,053 statt 1,018; 16–30 Wdh. mit +1/30 je Wdh. fortgesetzt; über 30 Wdh. kein 1RM |
| Max. Loaded Set | Satz mit der höchsten Last, nicht dem höchsten Gewicht | – |
| Dauer | Ende − Start | Ende vor Start (über Mitternacht): + 24 h |
| Körpergewicht | letzter bekannter Wert | statt „BW?“ |
| Gewichtsvorschlag | bestes 1RM der letzten Einheit ÷ Faktor(obere Wdh.-Grenze + RIR), abgerundet auf den Gewichtsschritt der Übung | neu |
| Woche im Zyklus | ab dem Zyklusstart (Einstellungen) jede Woche I → II → III → I … | neu |

Offene Punkte stehen als `OFFEN:` in `js/calc.js`.

## Tests und lokale Vorschau

```sh
cd apps-script
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
$JSC tests/test_code.js    # Backend
$JSC tests/test_rules.js   # Vorhersage im Browser = Backend (inkl. Rückgängig)
$JSC tests/test_calc.js    # Rechnung und Abfragen

python3 tests/preview.py   # http://127.0.0.1:8011, Code: vorschau-code-1234567
```

In der Vorschau laufen die echte Oberfläche und das echte `Code.gs` mit einem nachgebildeten Sheet im Browser-Tab.
`http://127.0.0.1:8011/?demo` meldet sich selbst an und legt Beispieldaten an; `?demo&aktiv` startet zusätzlich ein
laufendes Training.

## Einrichtung

1. **Google Sheet** anlegen (z. B. „Sportboard“), dann *Erweiterungen → Apps Script*.
2. Inhalt von `apps-script/Code.gs` in das Skript kopieren und speichern.
3. *Projekteinstellungen → Skripteigenschaften*: `ACCESS_CODE` mit einem Zugangscode von mindestens 16 Zeichen anlegen.
   Der Code gehört in keine Datei des Repositorys.
4. Im Editor einmal `setup()` ausführen (legt die Blätter an) und die Berechtigung bestätigen.
   Optional `checkTextStorage()` ausführen: prüft, dass Sheets Eingaben unverändert als Text speichert.
5. *Bereitstellen → Neue Bereitstellung → Web-App*: Ausführen als „Ich“, Zugriff „Jeder“. Die Adresse (endet auf `/exec`)
   in `js/config.js` als `API_URL` eintragen.
6. Repository auf GitHub anlegen (z. B. `plg7000/sportboard`), pushen, *Settings → Pages*: Branch `main`, Ordner `/`.
7. Auf dem iPhone die Pages-Adresse in Safari öffnen, Zugangscode eingeben, *Teilen → Zum Home-Bildschirm*.

Nach jeder Änderung an `Code.gs`: *Bereitstellen → Bereitstellungen verwalten → Bearbeiten → Neue Version*
(die Adresse bleibt gleich).
