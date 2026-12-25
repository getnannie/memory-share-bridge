# memory-share-bridge

A lightweight Android share bridge for my personal memory app.

**Current stage: Stage 2C, connected to the Memory App.** This is a static Progressive Web App (PWA) that:

1. is published with GitHub Pages,
2. can be installed on Android (tested target: Samsung Galaxy S25 Ultra, Chrome),
3. appears as a destination in Android's native **Share** menu, and
4. receives and displays the shared **title**, **text** and **URL**,
5. shows exactly what it will send, and
6. opens the Memory App with the details filled in when you tap **Continue**.

Nothing is ever saved automatically. The Memory App asks who the capture belongs to and waits for **Keep it**. The bridge has no backend, no dependencies, no build step and no stored data.

## Files

| Path | Purpose |
| --- | --- |
| `index.html` | Home page and install instructions (`start_url`) |
| `share.html` | Share target: reads `?title=&text=&url=` and displays them |
| `js/bridge.js` | Turns the shared values into the Memory App's `url` and `note` and builds the fixed Continue link (pure functions) |
| `js/share.js` | Reads the query parameters and renders them with `textContent` only |
| `tests/run_tests.js` | Tests for `bridge.js` and `share.js` (no dependencies) |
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

## Memory App contract

Continue opens the fixed address `https://memoriesofabhishek.streamlit.app/`. That address is set in `js/bridge.js` and is never built from shared content. Only two query parameters are sent, each at most once, and only when they aren't empty:

| Parameter | Content |
| --- | --- |
| `url` | The shared link, if it's a valid `http`/`https` address of at most 2,048 characters, with no spaces or control characters, no username or password, and an ASCII website name. |
| `note` | The shared title and text, joined by a blank line. The title is left out if the text already contains it. |

How the link is recognised:

- **`url` is valid:** it's sent as `url`.
- **`url` is empty and `text` is just a link,** or the page title followed by a link: that link is sent as `url`.
- **`text` is ordinary text that contains a link:** it's kept whole in `note`, and nothing is extracted.
- **`url` is invalid:** it's added to `note` as `Shared link: …` and shown with a warning. It's never sent as `url`.

Length limits:

- The note is kept within 10,000 characters, because the Memory App rejects longer notes.
- The whole Continue link is kept within 8,000 characters after URL encoding.
- If either limit is reached, only the note is shortened. It ends with `[… truncated by Share Bridge]` and the page shows a warning.

Placeholder values count as missing. If a whole field is just `Not Provided`, `undefined` or `null` (in any case or spacing), the bridge treats it as empty. Some apps send these instead of leaving a field empty: a Facebook Reel shared from Chrome arrived with the title `Not Provided`. Text that only contains these words, such as "Not provided yet", is kept.

`title`, `sid` and `user` are never sent.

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

Run the tests. They use JavaScriptCore, which is built into macOS. These are not browser tests: `share.js` runs against a minimal fake DOM.

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/run_tests.js
```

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
4. Check that the share page shows **"✓ Content received"** with the title, text and URL, and the **Will be sent to the Memory App** preview.
5. Tap **Continue to Memory App**. Sign in if Streamlit asks, then check that the link and note are filled in. Choose a user and press **Keep it** only if you want to save it.
6. Open the app from its home-screen icon, then go to `share.html` without parameters. Check that the **"Nothing was shared"** message appears.

If the app doesn't appear in the share sheet:

- Make sure it was installed as an app, not as a shortcut. Under **Settings** → **Apps**, it should appear as **Memory Bridge**.
- Updates to the share target can take time to reach an installed WebAPK. Uninstall the app, then reinstall it from Chrome.

## Limitations and notes

- **Many apps put the link in `text`, not `url`.** The bridge recognises text that is just a link, or a title followed by a link. Anything else stays in the note, link included.
- **IPv6 and non-ASCII website names aren't sent as `url`.** They stay in the note instead. This is stricter than the Memory App's own check, which keeps it simple.
- **Streamlit sign-in may lose the parameters.** This hasn't been tested yet. If the Memory App asks you to sign in, or has to wake up first, it may not keep `url` and `note`. If that happens, share again after signing in.
- **The Memory App address is public.** It's in this public repository. Viewers are limited by the Streamlit app's own access settings, not by the bridge.
- **No service worker.** Recent versions of Chrome on Android no longer need one to install a PWA, and a GET share target doesn't need one either.
- **Shared content passes through GitHub Pages and Streamlit.** A GET share target puts the shared values in the URL. Opening `share.html` sends them to GitHub's servers, and **Continue** sends `url` and `note` to Streamlit's servers. Either may log them. The bridge itself doesn't save, upload or log anything.
- Displayed values are trimmed and limited to 10,000 characters per field. Shared URLs are shown as plain text, not as clickable links.
- File and image sharing isn't supported. That needs POST with `multipart/form-data` and a service worker.
- The Memory App prevents duplicate saves within a single browser session. Sharing the same item twice into two sessions can still save it twice, until the Memory App supports a capture ID (`sid`).
