# Stage C.1 — Search Resilience (v0.5.1)

This stage removed the suspended Jamendo public test key as an automatic fallback, added local `.env` configuration, and kept catalog discovery responsive through iTunes metadata when Jamendo was unavailable.

The iTunes metadata-only behavior is retained only to support recovery of old saved references. It is no longer added to new discovery/search results in v0.6.0 because the user requires songs to play inside Mood to Music rather than navigating to an outside store.
