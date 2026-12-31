# ![MediaSphere](docs/banner.png)

[English](README.md) · **Deutsch**

Du weißt noch, dass das Poster blau war, aber der Titel fällt dir nicht mehr ein? Wähle **Posterfarbe** und ziehe die Wand zu den blauen Motiven. Oder starte mit **Genre**, wenn du nach einem Film suchst, der zu deinem letzten Fund passt.

| Jellyfin-Standardansicht (0.8.2) | Mit Custom CSS (0.8.2) |
|:---:|:---:|
| [![MediaSphere · Jellyfin-Standardansicht](docs/preview-de.jpg)](docs/preview-de.jpg) | [![MediaSphere · Mit Custom CSS](docs/preview-de-custom.png)](docs/preview-de-custom.png) |

## Die Bibliothek erkunden

Öffne **MediaSphere** bei den Favoriten oder im Seitenmenü. Die Wand startet an einer zufälligen Stelle. Filme und einzelne Staffeln stehen nebeneinander, und du kannst dich in jede Richtung bewegen, ohne umzublättern.

- **Thema:** Wähle Genre, Jahrzehnt, Altersfreigabe, Laufzeit, Kategorien / Tags oder Posterfarbe. Jedes Thema ordnet dieselbe Sammlung anders an. Auch Titel mit fehlenden Angaben bleiben dabei.
- **Ansicht:** Die Wand startet mit **Posterfarbe**. Nur hier nimmt die Vignette einen leichten Farbton der ausgewählten Gruppe an. In allen anderen Themen bleibt sie schwarz. **Sphere** unten links schaltet Wölbung und Vignette zusammen ein oder aus. Der Browser merkt sich die Einstellung.
- **Family:** Blendet erkennbare Altersfreigaben ab 16 aus. Unbekannte oder fehlende Angaben bleiben sichtbar. Der Filter ersetzt keine Jugendschutzeinstellungen.
- **Ecken:** Oben links steht die Anzahl, oben rechts wählst du das Thema. Unten rechts siehst du Kategorie und Titel. Ohne WebGL 2 bleiben die Poster bei aktiver Wölbung schräg mit geraden Kanten.
- **Navigation:** Ziehe die Wand mit der Maus oder bewege die Auswahl mit den Pfeiltasten. Ein Klick oder **Enter** öffnet die Details. Mit **Zurück** landest du wieder an derselben Stelle.

Wenn du auch [HyperZap](https://github.com/Geisinius/HyperZap/blob/main/README.de.md) nutzt und dort unter **Optionen** das Plus aktivierst, fügt **+** auf einem Filmposter den Film direkt deiner Rotation hinzu.

## Installation

Für Jellyfin Web im Browser. Getestet mit Server 12.4 und File Transformation 3.0.3.0.

1. Installiere [File Transformation](https://github.com/IAmParadox27/jellyfin-plugin-file-transformation) und starte den Server neu.
2. Füge den [Plugin-Katalog](https://github.com/Geisinius/jellyfin-plugins/blob/main/README.de.md) hinzu, falls er noch fehlt, und installiere **MediaSphere**.
3. Starte den Server neu und lade die Weboberfläche mit **Strg+F5** neu.

Unabhängiges Plugin. Kein offizielles Angebot des Jellyfin-Projekts.

[GPL-3.0-only](LICENSE) · [Build](BUILD.md) · [Bildquellen](docs/credits.md)
