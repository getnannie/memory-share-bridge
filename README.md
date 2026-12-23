# memory-share-bridge

A lightweight Android share bridge for my personal memory app.

**Current stage: proof of concept.** This is a static Progressive Web App (PWA) that:

1. is published with GitHub Pages,
2. can be installed on Android (tested target: Samsung Galaxy S25 Ultra, Chrome),
3. appears as a destination in Android's native **Share** menu, and
4. receives and displays the shared **title**, **text** and **URL**.

It does not connect to the memory app yet. It has no backend, no dependencies, no build step and no stored data.

## Files

| Path | Purpose |
| --- | --- |
| `index.html` | Home page and install instructions (`start_url`) |
| `share.html` | Share target: reads `?title=&text=&url=` and displays them |
| `js/share.js` | Reads the query parameters and renders them with `textContent` only |
| `css/styles.css` | Mobile-friendly styles (light and dark mode) |
| `manifest.webmanifest` | PWA manifest, including the `share_target` configuration |
| `icons/icon-192.png`, `icons/icon-512.png` | App icons (also used as maskable icons) |
| `tools/generate_icons.py` | Regenerates the icons (Python stdlib only) |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are, without Jekyll processing |

## How the share target works

`manifest.webmanifest` contains:

```json
"share_target": {
  "action": "./share.html",
  "method": "GET",
  "params": { "title": "title", "text": "text", "url": "url" }
}
```

Once the PWA is installed, Chrome on Android wraps it in a WebAPK, a real Android package. Android then lists it in the system share sheet. When you share to it, Android opens:

```text
https://getnannie.github.io/memory-share-bridge/share.html?title=…&text=…&url=…
```

`share.js` reads these values with `URLSearchParams` and shows them. All paths are relative, so the app works under the `/memory-share-bridge/` project-site path and needs no server routing.

## Run locally

From the repository root:

```bash
python3 -m http.server 8000
```

Then open:

- <http://localhost:8000/> (home page)
- <http://localhost:8000/share.html?title=Hello&text=Some%20text&url=https%3A%2F%2Fexample.com> (simulated share)
- <http://localhost:8000/share.html> (empty state)

Browsers treat `localhost` as a secure context, so desktop Chrome DevTools → **Application** → **Manifest** shows the manifest, the icons and any installability warnings. The Android share sheet can only be tested with the HTTPS site on GitHub Pages.

To regenerate the icons:

```bash
python3 tools/generate_icons.py
```

## Deploy to GitHub Pages

1. Push `main` to `github.com/getnannie/memory-share-bridge`. The repository must be public on a free plan.
2. On GitHub, open **Settings** → **Pages**.
3. Under **Build and deployment**, choose **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`**, then **Save**.
4. Wait a minute or two, then open <https://getnannie.github.io/memory-share-bridge/>.

## Test on the Samsung phone

1. On the phone, open <https://getnannie.github.io/memory-share-bridge/> in **Google Chrome**, not Samsung Internet.
2. Tap **⋮** → **Install app** (it may be labelled **Add to home screen** → **Install**). Confirm that **Memory Bridge** appears in the app drawer.
3. Open Chrome, YouTube, Google Keep or a similar app, tap **Share**, and choose **Memory Bridge**. You may need to tap **More** or scroll the share sheet. Samsung's share sheet can also show it in its app row.
4. Check that the share page shows **"✓ Content received"** with the title, text and URL.
5. Open the app from its home-screen icon, then go to `share.html` without parameters. Check that the **"Nothing was shared"** message appears.

If the app doesn't appear in the share sheet:

- Make sure it was installed as an app, not as a shortcut. Under **Settings** → **Apps**, it should appear as **Memory Bridge**.
- Updates to the share target can take time to reach an installed WebAPK. Uninstall the app, then reinstall it from Chrome.

## Limitations and notes

- **Many apps put the link in `text`, not `url`.** For example, Chrome and YouTube often send the URL inside `text`. The page shows whatever was sent and doesn't try to pull a URL out of the text.
- **No service worker.** Recent versions of Chrome on Android no longer need one to install a PWA, and a GET share target doesn't need one either.
- **GET sends the shared content to GitHub Pages.** A GET share target puts the shared values in the URL, so opening `share.html` sends them to GitHub's servers as part of the request, where they may be logged. The app itself doesn't save, upload or log anything. For the real integration, we should use a service worker that serves `share.html` from cache, or a POST share target handled by a service worker, so shared content stays on the device.
- Displayed values are trimmed and limited to 10,000 characters per field. Shared URLs are shown as plain text, not as clickable links.
- File and image sharing isn't supported. That needs POST with `multipart/form-data` and a service worker.
- **Continue** currently returns to the home page. It will hand off to the memory app later.
