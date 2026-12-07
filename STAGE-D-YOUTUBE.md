# Stage D — YouTube Catalog and In-Page Playback (v0.6.0)

## Discovery endpoints
- `GET /api/tracks?type=popular&limit=12` — YouTube `videos.list` chart `mostPopular`, region `ID`, Music category `10`, plus Jamendo weekly popularity if configured.
- `GET /api/tracks?type=latest&limit=20` — YouTube `search.list`, `order=date`, Music category `10`, `publishedAfter` based on `YOUTUBE_LATEST_DAYS` (default 30), plus Jamendo latest releases if configured.
- `GET /api/search?q=<query>&limit=25` — combines YouTube music-video search with Jamendo search.
- `GET /api/tracks?mood=<mood-id>&limit=20` — combines YouTube mood-term search and Jamendo mood tags.

YouTube search requests are cached for five minutes, popular chart results for ten minutes, and recent uploads for thirty minutes. The YouTube Data API key remains server-side in `.env`.

## Playback
- YouTube results are played with the official YouTube IFrame Player API.
- The video dock is visible while a YouTube video is playing; the user can pause/close it.
- App bottom controls call the embedded player's official methods for play/pause, seeking, volume, next/previous, queue, repeat, and shuffle.
- Jamendo audio URL playback remains supported where supplied and permitted.
- iTunes catalog-only results are no longer injected into current search/discovery, because those do not provide an authorized full in-app stream.

## User setup
- Enable YouTube Data API v3 in Google Cloud Console and create an API key.
- Run `CONFIGURE-YOUTUBE.bat`; it adds `YOUTUBE_API_KEY` without removing `JAMENDO_CLIENT_ID`.
- Optionally run `CONFIGURE-JAMENDO.bat` to add a Jamendo Client ID.
- Restart the server after any `.env` change.

## Limitations
- YouTube results are music videos, not guaranteed audio-only tracks.
- Some videos may disallow embedding or fail due to age, region, removal, or rights restrictions.
- YouTube may serve its own ads. The application cannot block or remove them.
- YouTube content cannot be separated into an audio-only stream, hidden in a background player, or played in the background via this integration.
- API key presence does not guarantee API access; quota and API activation are controlled in Google Cloud Console.
