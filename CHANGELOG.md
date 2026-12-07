# Changelog

## v0.6.0 — YouTube in-page playback and Indonesian music discovery
- Added YouTube Data API v3 as the primary mainstream music-video catalog.
- Added Indonesia Music-category popular chart feed.
- Added recent music-video uploads using date-filtered search.
- Search now aggregates YouTube music videos and Jamendo tracks.
- Added the official YouTube IFrame Player API with a persistent visible video dock.
- Connected existing player controls to the embedded YouTube player.
- Removed source link-outs from track cards/rows; playback remains within Mood to Music.
- Added embeddability/syndication filters and runtime embed-error messaging.
- Added YouTube API key setup scripts that preserve the local Jamendo Client ID.
- Added server-side caching and updated provider status / docs.
- No InnerTube, raw stream extraction, video/audio separation, ad blocking, or hidden/background play.

## v0.5.1 — Search resilience and provider configuration
- Removed the suspended public Jamendo test key as an automatic fallback.
- Added Jamendo setup helper and provider diagnostics.
- Kept catalog search alive with iTunes metadata when Jamendo was unavailable (legacy behavior; no longer used in current feeds).

## v0.5.0 — Stage C: Federated Search and cold UI
- Added Jamendo + iTunes metadata search aggregation.
- Added basic cross-source deduplication.
- Refined dark/cold palette and search presentation.
