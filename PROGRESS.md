# Mood to Music — Development Progress

**Package:** v0.6.0 · YouTube In-Page Playback + Indonesia Music Discovery

| Stage | Status | Notes |
|---|---|---|
| Stage A — Mood MVP | Foundation retained | Six plain-language moods and short explanations. |
| Stage B — Core Platform | Prototype retained | Home, Discover, Search, Moods, Library, persistent controls, queue, favorites, playlists, and local history. |
| Stage C — Discovery Engine | Expanded | YouTube Data API music-video catalog + Jamendo where configured; dedupe and provider diagnostics. |
| Stage D.1 — YouTube playback | Implemented in code; live playback test required | Official visible YouTube IFrame Player, dock shown during playback; bottom controls are wired to YouTube player. |
| Stage D.2 — Popular / recent feeds | Implemented in code; live API test required | Indonesia `mostPopular` Music-category chart and recent Music-category uploads (default 30-day window). |
| Stage E — Personalization | Not started | Guest mode and local storage; no login/cloud sync. |

## v0.6.0 changes

- YouTube Data API v3 added as mainstream music-video discovery source.
- Home trending feed uses `videos.list chart=mostPopular` with Indonesia region and Music category.
- Discover latest feed uses `search.list` with `order=date`, `publishedAfter`, Music category, and embed/syndication filters.
- Search combines YouTube videos and Jamendo tracks where configured.
- All YouTube results include a `youtubeVideoId` and are played in a visible official IFrame player inside the web app.
- Existing bottom play/pause, previous/next, seek, volume, shuffle, repeat, queue, favorites, and recent controls support YouTube track records.
- The in-page video dock can only be closed by pausing playback; hidden/background YouTube playback is not implemented.
- Removed clickable provider/source links from track cards and rows to avoid unexpectedly navigating away from Mood to Music.
- Added YouTube Data API setup scripts; the setup script preserves Jamendo values in `.env`.
- Added short-lived in-memory caching for trending, recent uploads, and repeated queries.
- iTunes is no longer a source for new discovery feeds because its search response does not provide the full-track in-app playback the user asked for.

## Verification in build environment

- `node --check server.mjs` — pass.
- `node --check src/app.js` — pass.
- `npm.cmd run check` — pass.
- Local HTTP smoke test without provider credentials — pass: `/api/status`, `/api/tracks?type=popular`, and `/api/search` returned HTTP 200 with clear setup warnings and no automatic test key.
- Mocked YouTube API smoke test — pass: Indonesia trending chart mapping, YouTube search/details normalization, and recent-upload route.
- Live YouTube API search/trending — not verified because no user API key is present in this build environment.
- Real embedded playback — not verified in the build environment; must be tested on the user's PC after setting `YOUTUBE_API_KEY`.
- No InnerTube stream extraction, audio/video separation, ad blocking, or background playback is implemented.
