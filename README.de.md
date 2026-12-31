# ![MediaSphere](docs/banner.png)

[English](README.md) · **Deutsch**

Du weißt noch, dass das Poster blau war, aber der Titel fällt dir nicht mehr ein? Wähle **Posterfarbe** und ziehe die Wand zu den blauen Motiven. Oder starte mit **Genre**, wenn du nach einem Film suchst, der zu deinem letzten Fund passt.

| Jellyfin-Standardansicht (0.6.1) | Mit Custom CSS (0.6.1) |
|:---:|:---:|
| [![MediaSphere · Jellyfin-Standardansicht](docs/preview.jpg)](docs/preview.jpg) | [![MediaSphere · Mit Custom CSS](docs/preview-custom.png)](docs/preview-custom.png) |

## Die Bibliothek erkunden

Öffne **MediaSphere** bei den Favoriten oder im Seitenmenü. Die Wand startet an einer zufälligen Stelle. Filme und einzelne Staffeln stehen nebeneinander, und du kannst dich in jede Richtung bewegen, ohne umzublättern.

- **Thema:** Wähle Genre, Jahrzehnt, Altersfreigabe, Laufzeit, Kategorien / Tags oder Posterfarbe. Jedes Thema ordnet dieselbe Sammlung anders an. Auch Titel mit fehlenden Angaben bleiben dabei.
- **Ansicht:** Mit **Zoom** holst du die Poster näher heran. Über **Krümmung** stellst du die Wand von flach bis stark gewölbt ein. Krümmung: 0–200 %, Zoom: 65–160 %. Der Browser merkt sich beides.
- **Family:** Blendet erkennbare Altersfreigaben ab 16 aus. Unbekannte oder fehlende Angaben bleiben sichtbar. Der Filter ersetzt keine Jugendschutzeinstellungen.
- **Leiste:** Links steht die Anzahl, rechts die gewählte Kategorie und der Titel. Die Poster selbst wölben sich mit WebGL 2. Meldet der Browser höchstens vier logische Prozessoren oder höchstens 4 GiB Arbeitsspeicher, bleiben die Poster auch mit WebGL 2 von Anfang an schräg. Fehlt WebGL 2 oder fällt es aus, zeigt die Wand geneigte Poster mit geraden Kanten. Das spart Rechenleistung.
- **Navigation:** Ziehe die Wand mit der Maus oder bewege die Auswahl mit den Pfeiltasten. Ein Klick oder **Enter** öffnet die Details. Mit **Zurück** landest du wieder an derselben Stelle. Das Rastersymbol neben **Zoom** bringt die Tastatursteuerung zurück zur Wand.

Wenn du auch [HyperZap](https://github.com/Geisinius/HyperZap/blob/main/README.de.md) nutzt, fügt **+** auf einem Filmposter den Film direkt deiner Rotation hinzu.

## Installation

Für Jellyfin Web im Browser. Getestet mit Server 12.4 und File Transformation 3.0.3.0.

1. Installiere [File Transformation](https://github.com/IAmParadox27/jellyfin-plugin-file-transformation) und starte den Server neu.
2. Füge den [Plugin-Katalog](https://github.com/Geisinius/jellyfin-plugins/blob/main/README.de.md) hinzu, falls er noch fehlt, und installiere **MediaSphere**.
3. Starte den Server neu und lade die Weboberfläche mit **Strg+F5** neu.

Unabhängiges Plugin. Kein offizielles Angebot des Jellyfin-Projekts.

[GPL-3.0-only](LICENSE) · [Build](BUILD.md) · [Bildquellen](docs/credits.md)
