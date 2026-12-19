# SouthKings Records

Official static website for SouthKings Records. The homepage and 404//SANITY's artist page share the same release catalogue.

## Preview locally

From the repository root, serve the site over HTTP:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. Opening HTML directly from Finder may prevent the browser from fetching the JSON catalogue.

## Updating music

Edit `data/releases.json` and put the corresponding artwork in `assets/` (file names are case sensitive on hosting). Each record has a unique `id`, `artist`, `title`, `type`, `releaseDate` (YYYY-MM-DD), and `cover`. A past or current date automatically moves the release into Out Now at midnight US Central, updates the newest three on the homepage and updates the featured release. Future dates appear in Coming Soon. A legacy already-released record with no verified date may use `releaseDate: null` and `alreadyReleased: true`. Add an optional original `description` for the featured release and news.

Only artists listed in the public `artists` map appear in the catalogue. RonJon is intentionally not live. The streaming buttons lead to verified artist profiles, not unverified individual release URLs.

The catalogue preserves the eight releases with artwork in the October 1 checkpoint. The older Not Again single has no confirmed date; dates for Numb and I Was Here were confirmed on Qobuz, and the Voices in the Static album date was confirmed on Apple Music.

## Hosting

No build command or dependencies are required. Serve the repository root as the publish directory. Test on a local HTTP server before merging to the deployment branch to avoid unnecessary Netlify builds.
