# Mood to Music — Stage D Preview (v0.6.0)

Mood to Music is a lightweight music-discovery prototype with a cold dark interface, six mood collections, trending Indonesian music videos, YouTube search, visible in-page YouTube playback, Jamendo audio streams, and a browser-local library.

## What changed in v0.6.0

- YouTube Data API v3 is now the primary mainstream music-video catalog.
- Home shows the YouTube Music-category `mostPopular` chart for Indonesia (`regionCode=ID`, `videoCategoryId=10`).
- Discover has a recent-upload feed (default last 30 days), sorted newest first and filtered for videos that allow embedding/syndication.
- Search combines YouTube music-video results and Jamendo tracks when both sources are configured.
- YouTube videos play **inside Mood to Music** using the official YouTube IFrame Player API. The visible player dock appears when a YouTube result is played; the app's bottom controls operate play/pause, previous/next, seek, volume, shuffle, repeat, and queue.
- YouTube tracks are filtered to embeddable/syndicated videos, and video errors such as embed restrictions are reported in the app.
- Jamendo remains an optional in-app audio-stream source where its API and track permissions permit it.
- Removed external Apple/iTunes link-out results from current discovery/search feeds. Old iTunes favorites may remain in local storage but are metadata-only and not playable.
- The source label is informational, not a link that navigates the user away.
- Updated provider status and Windows setup helper for a YouTube Data API key.
- No third-party npm packages are required.

## Important YouTube playback behavior

This uses official YouTube API services, **not InnerTube or extracted media URLs**. The Data API discovers music videos; the IFrame Player API plays them in the page. The video and standard YouTube player controls remain visible while playing. YouTube may serve its own ads, and Mood to Music cannot remove or block those ads. The app does not extract audio from videos, hide the player, or continue playback in the background. These limits follow YouTube's embedded-player/developer policies.

A YouTube music video is audiovisual content, not a guaranteed audio-only track. Some uploads cannot be embedded, may be age-restricted, may be removed, or may be unavailable in Indonesia. The app filters for embeddable/syndicated videos where the Data API exposes those properties, but YouTube can still reject playback at runtime.

## Indonesian trending and recent releases

- **Popular right now:** `videos.list` with `chart=mostPopular`, `regionCode=ID`, and `videoCategoryId=10` (Music). The result is the current YouTube popular chart in Indonesia, not an editorial Spotify-like weekly ranking.
- **Fresh music videos:** `search.list` for Music-category uploads from the recent `YOUTUBE_LATEST_DAYS` window (default 30 days), sorted by date. Search indexing may lag, and newest uploads may not immediately appear.
- **Search:** explicit user-submitted searches only; the UI does not send requests for every keystroke. Search results are cached in the local server for five minutes. Trending is cached for ten minutes and recent uploads for thirty minutes.

YouTube Data API quota applies. Search requests consume quota, so avoid repeatedly refreshing search with the same query. The app sends a request only when the user submits a search and uses short-term caching.

## Requirements

- Node.js 18.18.0 or newer (Node 20/22 recommended).
- Internet access to Google/YouTube API services, YouTube embedded player, and optionally Jamendo.
- A YouTube Data API v3 key for YouTube search and trending catalog results.
- A Jamendo Client ID is optional and only needed for Jamendo streams.

## Set up YouTube Data API (required for mainstream/current results)

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create/select a project.
3. Enable **YouTube Data API v3** in APIs & Services → Library.
4. Open APIs & Services → Credentials → Create credentials → API key.
5. In API key restrictions, restrict the key to **YouTube Data API v3**. This app calls Google from its local Node server, so do not use an HTTP-referrer-only restriction for a browser website; use an appropriate server-side restriction for your deployment. Keep the key private.
6. In the extracted project folder, double-click `CONFIGURE-YOUTUBE.bat` and paste the API key.
7. The helper writes `YOUTUBE_API_KEY` to the local `.env` file and preserves any existing Jamendo settings.
8. Restart the server with `Ctrl+C`, then `npm.cmd run dev`.

Manual `.env` entry is also supported:

```env
YOUTUBE_API_KEY=YOUR_GOOGLE_CLOUD_API_KEY
YOUTUBE_REGION=ID
YOUTUBE_LATEST_DAYS=30
```

Do not put the key in `index.html`, `src/app.js`, or a message to ChatGPT. The server keeps it out of browser-side source code.

## Optional Jamendo setup

1. Double-click `CONFIGURE-JAMENDO.bat`.
2. Paste your personal Jamendo Client ID from [Jamendo Developer Portal](https://devportal.jamendo.com/).
3. The script preserves the YouTube key already stored in `.env`.
4. Restart the server.

Manual `.env` entry:

```env
JAMENDO_CLIENT_ID=YOUR_PERSONAL_JAMENDO_CLIENT_ID
```

The public test ID `709fa152` is blocked and is not used automatically.

## Run on Windows / VS Code

1. Extract `Mood-to-Music-Stage-D-v0.6.0.zip`.
2. Open the extracted folder itself in VS Code. `package.json`, `server.mjs`, `index.html`, and `src` are directly inside it.
3. Open Terminal → New Terminal.
4. Run:

   ```powershell
   node -v
   npm.cmd run check
   npm.cmd run dev
   ```

5. Open <http://localhost:3000>.

No `npm install` is needed; the project uses Node.js built-in modules.

## Verify

- <http://localhost:3000/api/status> — shows whether YouTube Data API and Jamendo are configured.
- <http://localhost:3000/api/tracks?type=popular&limit=12> — current popular music videos in Indonesia plus Jamendo tracks where available.
- <http://localhost:3000/api/tracks?type=latest&limit=20> — recent uploads within the configured date window.
- <http://localhost:3000/api/search?q=indonesia%20pop&limit=20> — YouTube + Jamendo search.

`providers.youtube.configured: true` confirms that a key was loaded, not that Google has accepted it. Verify a live API response and play a video in the browser to confirm the key, quota, and embedding all work.

## Local library

Favorites, playlists, and recently played IDs are stored in browser local storage. No login or cloud account is required. Existing saved Jamendo IDs can be reloaded if the Jamendo Client ID is still configured. Existing iTunes metadata items are not playable and may not restore if the legacy catalog lookup is unavailable.

## Main files

- `server.mjs` — server-side YouTube Data API, Jamendo integration, caching, and API routes.
- `src/app.js` — catalog browsing, moods, search, queue, persistent controls, and embedded YouTube playback.
- `src/styles.css` — responsive cold/dark UI and visible YouTube video dock.
- `CONFIGURE-YOUTUBE.bat` / `configure-youtube.ps1` — local YouTube API key setup.
- `CONFIGURE-JAMENDO.bat` / `configure-jamendo.ps1` — local Jamendo Client ID setup.
- `.env` — local configuration, excluded from the ZIP.

## Validation

```powershell
npm.cmd run check
```

This validates JavaScript syntax. It does not prove Google API access or actual YouTube playback on your PC; those require your own API key, available quota, internet connection, and videos that permit embedding.
