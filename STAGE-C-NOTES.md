# Stage C — Discovery Engine Foundation

The initial Stage C release combined Jamendo audio streams with iTunes metadata. Testing showed that metadata-only links did not meet the desired in-app listening experience. v0.6.0 therefore makes the official YouTube Data API + IFrame Player the mainstream discovery/playback path and keeps Jamendo as an optional stream source.

Current feeds prioritize videos that the YouTube Data API reports as embeddable and syndicated. YouTube playback remains audiovisual, visible, and controlled by the standard embedded YouTube player.
