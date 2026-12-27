# Dart-Zähler

Dart-Zähler, der zuhört. Darts ansagen („Triple 20“, „Doppel 8“, „daneben“, „zurück“), Punkte und Finish werden vorgelesen.

- Statische Seite ohne Build, gedacht für GitHub Pages (Branch `main`, Ordner `/`).
- Die Spracherkennung läuft im Browser auf dem Gerät. Es wird kein Ton übertragen.
- Spiele bleiben im Speicher des Browsers. Wer einem Gruppenlink folgt und beitritt, teilt sie über Firestore mit der Gruppe (`gruppe.js`, Zugriffsregeln in `firestore.rules`).
- `firestore.rules` ist der gemeinsame, vollständige Regelsatz des Firebase-Projekts, liegt byte-gleich auch im Repo `laurenzschlenk-bot.github.io` und wird durch einen Push nicht veröffentlicht, sondern nur in der Firebase-Konsole.

## Verwendete Teile
- [Vosk](https://alphacephei.com/vosk/) mit dem Modell `vosk-model-small-de-0.15` und [@lichess-org/vosk-browser](https://github.com/lichess-org/vosk-browser), Apache-2.0 (`vendor/LICENSE-Apache-2.0.txt`)
- Schriften Barlow und Barlow Condensed, SIL Open Font License (`fonts/OFL.txt`)
- Ansagen (`caller.bin`, `caller.json`): vorab erzeugt mit [Kokoro-82M](https://github.com/hexgrad/kokoro), Stimme `bm_lewis`, Apache-2.0
