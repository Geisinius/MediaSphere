# ![MediaSphere](docs/banner.png)

**English** · [Deutsch](README.de.md)

You remember a blue poster, but the title escapes you. Choose **Posterfarbe** (poster color) and drag the wall over to the blue covers. Or start with **Genre** to find something similar to a film you just discovered.

| Default Jellyfin interface (0.6.1) | With custom CSS (0.6.1) |
|:---:|:---:|
| [![MediaSphere · Default Jellyfin interface](docs/preview.jpg)](docs/preview.jpg) | [![MediaSphere · With custom CSS](docs/preview-custom.png)](docs/preview-custom.png) |

## Explore your library

Open **MediaSphere** next to Favorites or in the sidebar. Each visit starts at a random spot. Movies and individual seasons share the same wall, and you can move in any direction without turning a page.

- **Theme:** Group your collection by genre, decade, age rating, runtime, tags or poster color. Each theme rearranges the same library. Titles with missing details stay on the wall.
- **View:** Use **Zoom** to bring posters closer and **Krümmung** (curvature) to go from a flat grid to a curved wall. Your browser remembers curvature (0–200%) and zoom (65–160%).
- **Family:** Hide recognized ratings for ages 16 and up. Missing and unknown ratings stay visible. This filter does not replace parental controls.
- **Toolbar:** The count appears on the left and the selected title with its category on the right. WebGL 2 curves the posters themselves. When the browser reports up to four logical processors or up to 4 GiB of memory, posters stay tilted from the start, even with WebGL 2. If WebGL 2 is unavailable or stops working, the wall uses lightweight tilted posters with straight edges.
- **Navigation:** Drag the wall or move the selection with the arrow keys. Click a poster or press **Enter** for details. Go back to pick up browsing at the same spot. The grid icon next to **Zoom** returns keyboard focus to the wall.

If you also use [HyperZap](https://github.com/Geisinius/HyperZap), select **+** on a movie poster to add it straight to your rotation.

## Installation

For Jellyfin Web in a browser. Tested with Server 12.4 and File Transformation 3.0.3.0. The plugin uses German labels.

1. Install [File Transformation](https://github.com/IAmParadox27/jellyfin-plugin-file-transformation) and restart the server.
2. Add the [plugin catalog](https://github.com/Geisinius/jellyfin-plugins) if needed, then install **MediaSphere**.
3. Restart the server and refresh the web app with **Ctrl+F5**.

Independent plugin. Not affiliated with the Jellyfin project.

[GPL-3.0-only](LICENSE) · [Build](BUILD.md) · [Image credits](docs/credits.md)
