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
