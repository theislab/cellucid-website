# www.cellucid.com

The front page of [Cellucid](https://www.cellucid.com). The app is at [app.cellucid.com](https://app.cellucid.com) and lives in [`theislab/cellucid`](https://github.com/theislab/cellucid), with its history, its issues and its releases.

| | |
| --- | --- |
| `site/` | All that is served |
| `site/index.html` | The page |
| `site/arrival.js` | Its first script: sends a link with a `?` or `#` on to the app, whole, and takes away the service worker the app left here |
| `site/404.html` | Sends every other address to the same one of the app |
| `site/cellucid-web-assets.json` | Tells a `cellucid` package up to 0.9.9, which looks for the app here, to update |
| `site/landing/` | What the page loads |
| `tests/` | `node --test tests/`, with nothing to install |
| `tools/` | Run by hand after a change; each says at its top what it does. They write the still, the typefaces and the picture a link shows, and `walk.mjs`, `contrast.mjs` and `seam.mjs` look at the page in the browsers of `theislab/cellucid` |

The logo and the icons are the app's (`assets/img/` there); the test compares them. After a change of the logo there, take it over here.

**To change the page,** edit `site/` and push `main`: it goes live once the test has passed (`.github/workflows/site.yml`). To look at it first, open `site/index.html` in a browser.

Questions, faults and ideas: the [issues of `theislab/cellucid`](https://github.com/theislab/cellucid/issues). Published by Helmholtz Munich. [BSD 3-Clause](LICENSE).
