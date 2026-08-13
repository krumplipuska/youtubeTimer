# YouTube Tages-Timer

Chrome-Extension, die misst, wie viel Zeit du **heute** auf YouTube verbringst.

Der Timer erscheint in der YouTube-Kopfzeile (zwischen Suche und „Erstellen“) und startet jeden Tag um Mitternacht neu.

## Installation (ungeladen)

1. Chrome öffnen → `chrome://extensions`
2. **Entwicklermodus** aktivieren
3. **Entpackte Erweiterung laden** → Ordner `youtubeTimer` wählen
4. YouTube neu laden

## Verhalten

- Zählt nur, wenn der YouTube-Tab sichtbar und fokussiert ist
- Anzeige als `HH:MM:SS`
- Tagesreset um Mitternacht
- Popup: aktuelle Zeit + manueller Reset

## Dateien

- `manifest.json` – Manifest V3
- `background.js` – Speicherung & Tagesreset
- `content.js` – Timer-UI in YouTube
- `styles.css` – Badge-Styling
- `popup.html` / `popup.js` – kleines Popup
