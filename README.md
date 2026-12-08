# Cosmic

## Live website and private source

Cosmic's public website is served independently by Cloudflare Workers Static Assets:

- [Open Cosmic](https://cosmicv2.v75ultimate.workers.dev/)
- [Open Games](https://cosmicv2.v75ultimate.workers.dev/pages/lessons/lessons.html)
- [Open Cosmic Chat](https://cosmicv2.v75ultimate.workers.dev/chat.html)

The GitHub repository can stay private; pushes still trigger the Cloudflare deployment workflow. GitHub Pages is only an optional mirror when the repository is public. The Cloudflare deployment excludes the Worker source file and build/test tooling from public static asset URLs. Site assets that the browser needs (HTML, CSS, JavaScript, games, and catalog JSON) necessarily remain publicly accessible.

## Tell me if I am breaking DMCA rules before reporting me if I am breaking any. I will fix it as soon as possible if I really am breaking a DMCA rule.

## Adding a game

Create a folder under `pages/lessons` containing the game. The
Pages workflow automatically scans each folder and generates
`pages/lessons/games.json` before deployment, so no lessons page edit is needed.

The registry stores the folder path, so the folder's `index.html` is opened
automatically while all nested files and assets remain available. Add an
optional `game.json` file to set a custom name or thumbnail:

```json
{
	"title": "My Game",
	"image": "thumbnail.png"
}
```

The `image` path is relative to the game folder. Without one, the game gets a
text placeholder card. Deleting a game folder removes it from the next generated
registry automatically.

If the game does not use `index.html`, put its entry file in `game.json`:

```json
{
	"entry": "start.html"
}
```

The entry path is relative to that game folder and can include subfolders, such
as `assets/game.html`.

## Rivals

Rivals is not a local folder. Its whole game build lives in the
[`Rivals/`](https://github.com/Ultimate-Guy/rivals/tree/main/Rivals) folder of
[Ultimate-Guy/rivals](https://github.com/Ultimate-Guy/rivals) and is imported
through the pinned Worker route
`/ugs-cdn/gh/Ultimate-Guy/rivals@<sha>/Rivals/index.html`. The catalog row lives in
`pages/lessons/ugs-games.json`, `scripts/import-rivals.py` keeps it pinned, and
the `sync-rivals` job in `.github/workflows/static.yml` advances the revision and detects whether the
pinned revision has `Rivals/` or the legacy `site/` entry. The Worker reads the
revision from `pages/lessons/game-stable-launch-paths.json`, so the
browser-visible URL never changes and local saves keep working. A file alias maps
the old `site/` tree to `Rivals/`, so bookmarks made before the rename still load.

The game page also enables automatic shift lock: pointer lock is held while a
match is running and released in the menus.

The Rivals repository is private. Add a fine-grained GitHub token with
read-only Contents access as the `RIVALS_READ_TOKEN` Worker secret so the proxy
can fetch the pinned game files:

```sh
npx wrangler secret put RIVALS_READ_TOKEN --config wrangler.jsonc
```

Add the same read access as a `RIVALS_SYNC_TOKEN` repository secret so the
daily catalog sync can resolve the private repository's `main` revision. If
the repository is made public, both tokens can be removed.
