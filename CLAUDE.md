# Dart-Zähler

Statische Seite ohne Build und ohne Paketliste, gedacht für GitHub Pages (Branch `main`, Ordner `/`). **Öffentliches Repo: Ein Push auf `main` geht live.** Oberfläche, Kommentare und Commits auf Deutsch.

## Aufbau
- `index.html`: Hülle. `data-own` schaltet eigene Erkennung und Caller ein, `data-db` nennt das Firebase-Projekt der Gruppe.
- `app.js`: Oberfläche, Zustand, Steuerung, `localStorage` (Schlüssel `dart.*`). Ansichten `start`, `play`, `end`, `stats`.
- `engine.js`: Spielregeln. `replay(cfg, log)` rechnet alles aus der Dart-Liste neu, Rückgängig heißt: letzten Dart streichen. Dazu `checkout()`.
- `voice.js`: Text in Darts übersetzen und Darts in Sprache. Kein Zugriff auf Seite oder Mikrofon.
- `ohr.js`: Mikrofon und Vosk-Erkennung. `pcm.js`: AudioWorklet, liefert ihr den Ton in Stücken.
- `filter.js`: Lautstärke-Tor und Aufräumen des Erkannten, Hintergrund raus.
- `caller.js`: spielt die Ansagen aus `caller.bin` ab, Verzeichnis in `caller.json`.
- `stats.js`: Spielerprofile, Sicherung (`pack`/`unpack`), strenge Prüfung fremder Spiele (`check`).
- `gruppe.js`: gemeinsame Spiele über die Firestore-REST-Schnittstelle, ohne SDK.
- `sw.js`: Service Worker. Programm erst aus dem Netz, dann aus dem Speicher.
- Fremd, nicht bearbeiten: `vendor/` (Vosk), `model/de.tar.gz`, `fonts/`.

## Spracherkennung
`ohr.js` erkennt auf dem Gerät (Vosk, WebAssembly), das Modell wird beim ersten Mal geladen und gespeichert. Lädt `ohr.js` nicht, bleibt auf der eigenen Seite (`data-own`) nur das Textfeld. `mic()` darf dort nie auf die Erkennung des Browsers ausweichen, denn die kann Ton an einen Server schicken.

## Lokal starten und testen
```
python3 -m http.server 8000      # dann http://localhost:8000/
node --test tests/*.test.mjs     # Regeln, Dateiliste, Syntax
node tests/smoke.cjs             # Handyformat, braucht playwright mit Chromium
```
Nicht per `file://` öffnen, Module und Service Worker brauchen HTTP. Mikrofon nur über `localhost` oder HTTPS. Dieselben Tests laufen in `.github/workflows/tests.yml`; sie halten die Veröffentlichung nicht auf, also vor dem Push laufen lassen.

## Neue oder umbenannte Dateien
Liste `FILES` in `sw.js` anpassen. Fehlt dort eine Datei, geht sie offline eventuell nicht. Steht dort eine, die es nicht gibt, scheitert die Installation des Service Workers.

## Firestore-Regeln
`firestore.rules` ist der vollständige Regelsatz eines Firebase-Projekts, das sich mehrere Apps teilen. Die Datei muss byte-gleich mit der im Repo `laurenzschlenk-bot.github.io` sein: immer beide zusammen ändern. Ein Push veröffentlicht sie nicht, das geht nur in der Firebase-Konsole. Nie einen Teil davon einfügen, sonst sind die anderen Apps ausgesperrt.

## Herkunft der Dateien
Die eigenen `.js` haben lange Zeilen, aber sprechende Kommentare, und sind nicht minifiziert. Der Commit „Seite neu bauen“ ist leer und hat nur die Veröffentlichung neu angestoßen. Ein Bauskript liegt hier nicht, auch keines für `caller.bin`, `caller.json` und `model/grammar.json`. Diese drei nicht von Hand ändern.

## Feste Regeln
- Kein Gruppenschlüssel und kein Gruppenlink (`#g=…`) ins Repo, auch nicht in Tests, Commits oder Screenshots. In den Regeln steht nur sein SHA-256.
- Keine Spieldaten, Sicherungen (`dart-sicherung-*.json`) oder echten Namen. Tests nutzen „A“ und „B“.
- Keine Zugangsdaten und nichts Persönliches: Alles hier ist öffentlich lesbar.
