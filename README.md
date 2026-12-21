# Squire

A mobile-first web skin for Lyrion Music Server (LMS), built with Vue 3, TypeScript and Tailwind.

## Development

```sh
pnpm install
LMS_URL=http://<host>:9000 pnpm dev   # defaults to http://100.93.75.65:9000
pnpm test
```

The dev server proxies `/jsonrpc.js`, `/music`, `/imageproxy`, `/plugins` and `/html` to `LMS_URL`.

## Installing on LMS

From a release: in LMS, Settings → Plugins → Additional repositories, add `https://github.com/nesnass/SQuire/releases/latest/download/repo.xml`, install Squire, and open `http://<host>:9000/squire/`.

From source: `pnpm build` writes the skin to `plugin/Squire/HTML/squire`. Copy `plugin/Squire` into the LMS `Plugins` directory, restart LMS, and open `http://<host>:9000/squire/`.

LMS caches `index.html` for up to an hour and a build deletes the assets it names, so restart LMS after `pnpm build` or the skin won't load. `pnpm build:dev` keeps earlier assets, so the cached page still loads until LMS picks up the new one.

## Supported plugins

Squire works with a plain LMS. These plugins add features when installed; without them the features are hidden.

| Plugin | Adds |
| --- | --- |
| [Music & Artist Information](https://github.com/michaelherger/lms-plugin-musicartistinfo) | Lyrics in Now Playing, artist biographies and photos, album reviews. |
| Podcasts (bundled with LMS) | Podcast shows and episodes in the Library, with subscribe and unsubscribe. |
| [Ratings Light](https://github.com/AF-1/lms-ratingslight) | Star ratings for library tracks in Now Playing. Tap the current rating to clear it. |

To use Squire inside the LyrPlay iOS app, see [docs/lyrplay-bridge.md](docs/lyrplay-bridge.md).

## Releasing

`scripts/release.sh https://github.com/nesnass/SQuire/releases/download/v<version>` builds the skin and writes `dist/Squire-<version>.zip` and `dist/repo.xml`. Attach both to a GitHub release tagged `v<version>`. Run it from a separate worktree if LMS serves `plugin/Squire` through a symlink, since the build deletes the assets LMS has cached. Bump the version in `package.json` and `plugin/Squire/install.xml` together.

GitHub Actions runs `pnpm typecheck` and `pnpm test` on pushes to `main` and on pull requests.
