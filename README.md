# big-message

[![A laptop that shows "Happy birthday!" and a phone that shows "GO! GO! GO!", each as large as the screen allows, next to the words "Your message, as big as your screen. Type it. Hold it up like a sign. Share it as a link."](assets/readme.png)](https://sincekmori.github.io/big-message/)

A web app that shows a message as large as the screen allows.
It is published at <https://sincekmori.github.io/big-message/>.

## Overview

- The message is shown in the center, at the largest font size that fits both the width and the height of the screen.
- A click or a tap on the screen lets you edit the message in place.
  On a device with a mouse, a page without a message takes what you type right away.
- The message is kept in the `message` parameter of the URL, so sharing the URL shows the same message to someone else.
  It is written there in base64, so that the link keeps the surprise until someone opens it.
  This is not encryption, because anyone who has the link can read it.
- A button shows the URL as a QR code, so that people nearby can open the message on their own device.
  The page draws the QR code by itself and sends the URL to nobody.
- The page has no display language.
  The controls and the short guide are pictures, and the placeholder says "big message" in 19 languages, one after another.
- On a tall screen, a button turns the message sideways, so that it can use the longer side even when the device does not rotate the screen.
- The theme follows the system.
  A button opens a small menu for those who want it to be always light or always dark.

Search engines, link previews, browser tabs, and screen readers cannot work with pictures alone.
For them, the page title, the description, and the labels of the pictures are in English.

There is no framework and no build step.
GitHub Pages serves the HTML, CSS, and JavaScript in `docs/` as they are.

| Path | Contents |
| --- | --- |
| `docs/index.html` | The page |
| `docs/app.css`, `docs/app.js` | The CSS and JavaScript of the page |
| `docs/lean-qr.js`, `docs/LICENSE-lean-qr.txt` | The library that makes the QR code, which is `index.mjs` of [Lean QR](https://github.com/davidje13/lean-qr) 2.7.4 as it is, and its license |
| `docs/LICENSE-lucide.txt` | The license of the Lucide icons embedded in the HTML |
| `docs/LICENSE-octicons.txt` | The license of the GitHub icon embedded in the HTML, which is from [Octicons](https://primer.style/octicons/) |
| `assets/readme.png` | The image at the top of this file |
| `scripts/serve.js` | The local server for development |
| `scripts/images.js` | The script that draws the PNG images in `docs/` and `assets/` |
| `tests/` | The Playwright tests |

## Development

You need [Bun](https://bun.sh/).
The only dependencies are Playwright and jsQR, which reads the QR code in the tests, and both are used for development only.

```bash
bun install
```

```bash
bunx playwright install chromium firefox webkit
```

```bash
bun run dev
```

The local server serves `docs/` at <http://127.0.0.1:4173/big-message/>.
It uses the same `/big-message/` path as GitHub Pages, so that a link that only works at the root of a host fails during development.

`docs/og.png`, `docs/favicon.png`, `docs/apple-touch-icon.png`, and `assets/readme.png` are generated images that are committed to the repository.
Draw them again only after you change their design, or the look of the page that `assets/readme.png` shows.

```bash
bun run images
```

## Testing

```bash
bun run test
```

Playwright runs the tests in Chromium, Firefox, and WebKit, each at a desktop and a phone screen size.
Playwright starts the local server by itself.

## Deployment

The site is published from a branch with GitHub Pages.
Every push to the `main` branch makes GitHub publish the contents of `docs/`.
The repository has no GitHub Actions workflow file.

GitHub Pages on the free plan works only for a public repository, so the following setup is needed once.

1. Make the repository public.
2. In Settings, under Pages, set Source to "Deploy from a branch", Branch to `main`, and the folder to `/docs`, then save.

With `gh`, these two commands do the same.

```bash
gh repo edit sincekmori/big-message --visibility public --accept-visibility-change-consequences
```

```bash
gh api -X POST repos/sincekmori/big-message/pages -f "source[branch]=main" -f "source[path]=/docs"
```

Search engines do not find `docs/sitemap.xml` by themselves, because they look for `robots.txt` only at the root of a host.
Submit the sitemap directly, for example in Google Search Console.

## License

[Apache License 2.0](LICENSE)

The Lucide icons in the page have [a license of their own](docs/LICENSE-lucide.txt), and so do [the GitHub icon](docs/LICENSE-octicons.txt) and [Lean QR](docs/LICENSE-lean-qr.txt).
