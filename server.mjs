import http from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

let InnertubeLib = null;
try {
  InnertubeLib = await import('youtubei.js');
} catch {
  InnertubeLib = null;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

function loadEnvFile() {
  try {
    const raw = readFileSync(path.join(__dirname, '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const item = line.trim();
      if (!item || item.startsWith('#')) continue;
      const splitAt = item.indexOf('=');
      if (splitAt < 1) continue;
      const key = item.slice(0, splitAt).trim();
      const value = item.slice(splitAt + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // .env is optional
  }
}
loadEnvFile();

const TEST_CLIENT_ID = '709fa152';
const jamendoClientId = (process.env.JAMENDO_CLIENT_ID || '').trim();
const usingTestClientId = jamendoClientId === TEST_CLIENT_ID;
const placeholderClientId = !jamendoClientId || /^(your[_ -]?own[_ -]?client[_ -]?id|your[_ -]?client[_ -]?id|change[_ -]?me)$/i.test(jamendoClientId);
const jamendoConfigured = !placeholderClientId && !usingTestClientId;

const appleMusicToken = process.env.APPLE_MUSIC_DEVELOPER_TOKEN || '';
const storefront = process.env.APPLE_MUSIC_STOREFRONT || 'id';

const youtubeApiKey = (process.env.YOUTUBE_API_KEY || '').trim();
const youtubeConfigured = Boolean(youtubeApiKey);
const defaultRegion = (process.env.YOUTUBE_REGION || 'ID').trim().toUpperCase();
const youtubeMusicCategoryId = '10';

const innertubeAvailable = Boolean(InnertubeLib?.Innertube);
const innertubeClients = new Map();
const dataCache = new Map();
const streamUrlCache = new Map();

const regionLabels = {
  ID: 'Indonesia',
  US: 'Global / US',
  JP: 'Japan',
  KR: 'South Korea',
  GB: 'United Kingdom',
  BR: 'Brazil',
  DE: 'Germany'
};

const regionSeedQueries = {
  ID: { trending: 'Top Hits Indonesia Lagu Populer', latest: 'Rilisan Lagu Indonesia Terbaru' },
  US: { trending: 'Global Top 50 Pop Hits', latest: 'New Music Friday Official Audio' },
  JP: { trending: 'J-Pop Top Hits Japan', latest: 'Japanese New Music Release' },
  KR: { trending: 'K-Pop Top Chart Hits', latest: 'K-Pop New Release Official Audio' },
  GB: { trending: 'UK Top 40 Singles Chart', latest: 'UK New Music Releases' },
  BR: { trending: 'Top Brasil Hits Populares', latest: 'Lancamentos Musicais Brasil' },
  DE: { trending: 'Deutschpop Top Hits Charts', latest: 'Neue Musik Releases' }
};

const moodCatalog = {
  good: {
    label: 'Good Mood',
    tags: ['happy', 'uplifting', 'pop', 'funk', 'feelgood'],
    fallback: 'happy uplifting feel good pop hits'
  },
  euphoria: {
    label: 'Euforia',
    tags: ['dance', 'electronic', 'house', 'energetic', 'trance'],
    fallback: 'energetic dance electronic house anthem'
  },
  bad: {
    label: 'Bad Mood',
    tags: ['chillout', 'downtempo', 'ambient', 'moody', 'trip-hop'],
    fallback: 'chillout downtempo lofi ambient beats'
  },
  bored: {
    label: 'Jenuh',
    tags: ['groove', 'funk', 'indie', 'disco', 'alternative'],
    fallback: 'indie groove funk alternative fresh'
  },
  irritable: {
    label: 'Mudah Kesal',
    tags: ['rock', 'punk', 'metal', 'energetic', 'alternative'],
    fallback: 'energetic alternative rock punk hits'
  },
  gloomy: {
    label: 'Murung',
    tags: ['melancholy', 'acoustic', 'piano', 'sad', 'slow'],
    fallback: 'melancholy acoustic piano ballad songs'
  }
};

const genreCatalog = {
  pop: { label: 'Pop', tags: ['pop', 'synthpop', 'mainstream'], query: 'Top Pop Hits Official Audio' },
  indopop: { label: 'Indo Pop', tags: ['pop', 'indie', 'acoustic'], query: 'Lagu Pop Indonesia Terbaru Hits' },
  lofi: { label: 'Lo-Fi & Chill', tags: ['lofi', 'chillout', 'downtempo'], query: 'lofi hip hop chill beats study' },
  rnb: { label: 'R&B / Soul', tags: ['rnb', 'soul', 'neosoul'], query: 'Smooth R&B Soul Hits Official Audio' },
  hiphop: { label: 'Hip-Hop / Rap', tags: ['hiphop', 'rap', 'trap'], query: 'Hip Hop Rap Hits Official Audio' },
  rock: { label: 'Rock & Alternative', tags: ['rock', 'alternative', 'indierock'], query: 'Alternative Rock Classics & Hits' },
  edm: { label: 'EDM / Electronic', tags: ['electronic', 'house', 'edm'], query: 'Electronic Dance House EDM Hits' },
  jazz: { label: 'Jazz', tags: ['jazz', 'smoothjazz', 'swing'], query: 'Smooth Jazz Night Instrumental & Vocal' },
  indie: { label: 'Indie', tags: ['indie', 'dreampop', 'folk'], query: 'Indie Pop Dream Pop Essential Tracks' },
  kpop: { label: 'K-Pop', tags: ['kpop', 'pop', 'dance'], query: 'K-Pop Top Hits Official Audio' },
  jpop: { label: 'J-Pop & Anime', tags: ['jpop', 'electronic', 'rock'], query: 'J-Pop Anime Opening Hits Official Audio' },
  acoustic: { label: 'Acoustic', tags: ['acoustic', 'folk', 'singer-songwriter'], query: 'Acoustic Guitar Chill Covers & Originals' },
  classical: { label: 'Classical & Piano', tags: ['classical', 'piano', 'instrumental'], query: 'Peaceful Classical Piano Solo Works' },
  metal: { label: 'Metal & Hard Rock', tags: ['metal', 'hardrock', 'punk'], query: 'Modern Metal Hard Rock Anthems' }
};

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload terlalu besar (maksimal 2MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Format JSON request tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

function sanitizeRegion(raw) {
  const code = String(raw || defaultRegion).trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : defaultRegion;
}

async function cachedValue(key, ttlMs, loader) {
  const now = Date.now();
  const hit = dataCache.get(key);
  if (hit && hit.expiresAt > now) return hit.promise;
  const promise = loader();
  dataCache.set(key, { expiresAt: now + ttlMs, promise });
  try {
    const value = await promise;
    dataCache.set(key, { expiresAt: now + ttlMs, promise: Promise.resolve(value) });
    return value;
  } catch (error) {
    dataCache.delete(key);
    throw error;
  }
}

async function getInnertube(region = defaultRegion) {
  if (!innertubeAvailable) throw new Error('INNERTUBE_NOT_INSTALLED');
  const loc = sanitizeRegion(region);
  if (!innertubeClients.has(loc)) {
    const { Innertube, UniversalCache } = InnertubeLib;
    const promise = Innertube.create({
      cache: new UniversalCache(false),
      generate_session_locally: true,
      lang: loc === 'ID' ? 'id' : 'en',
      location: loc
    }).catch(err => {
      innertubeClients.delete(loc);
      throw err;
    });
    innertubeClients.set(loc, promise);
  }
  return innertubeClients.get(loc);
}

function textOf(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value.toString === 'function') {
    const str = value.toString();
    if (str && str !== '[object Object]') return str.trim();
  }
  if (typeof value.text === 'string') return value.text.trim();
  return '';
}

function upgradeArtworkUrl(url = '') {
  if (!url) return '';
  let clean = String(url).trim();
  if (clean.startsWith('//')) clean = `https:${clean}`;
  return clean
    .replace(/=w\d+-h\d+[^&?]*/i, '=w544-h544-l90-rj')
    .replace(/\/default\.jpg$/i, '/hqdefault.jpg');
}

function extractThumbnailCandidates(rawThumb, bucket = [], depth = 0) {
  if (!rawThumb || depth > 4) return bucket;
  if (typeof rawThumb === 'string') {
    bucket.push({ url: rawThumb, width: 300 });
    return bucket;
  }
  if (Array.isArray(rawThumb)) {
    for (const entry of rawThumb) extractThumbnailCandidates(entry, bucket, depth + 1);
    return bucket;
  }
  if (typeof rawThumb.url === 'string' && rawThumb.url) {
    bucket.push({ url: rawThumb.url, width: Number(rawThumb.width || 0) });
  }
  if (rawThumb.contents) extractThumbnailCandidates(rawThumb.contents, bucket, depth + 1);
  if (rawThumb.thumbnails) extractThumbnailCandidates(rawThumb.thumbnails, bucket, depth + 1);
  if (rawThumb.thumbnail) extractThumbnailCandidates(rawThumb.thumbnail, bucket, depth + 1);
  return bucket;
}

function pickBestThumbnail(item, videoId = '') {
  const candidates = [];
  if (item) {
    extractThumbnailCandidates(item.thumbnails, candidates);
    extractThumbnailCandidates(item.thumbnail, candidates);
    extractThumbnailCandidates(item.best_thumbnail, candidates);
    extractThumbnailCandidates(item.music_thumbnail_renderer, candidates);
  }
  if (candidates.length) {
    const sorted = [...candidates].sort((a, b) => (Number(b.width || 0) - Number(a.width || 0)));
    const best = upgradeArtworkUrl(sorted[0]?.url || '');
    if (best) return best;
  }
  if (videoId && /^[\w-]{11}$/.test(String(videoId))) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(String(videoId))}/hqdefault.jpg`;
  }
  return '';
}

function parseDurationSeconds(raw) {
  if (!raw) return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  if (typeof raw === 'object' && Number.isFinite(raw.seconds)) return Math.round(raw.seconds);
  const str = textOf(raw);
  if (!str) return 0;
  const parts = str.split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function normalizeInnerTubeItem(item, sourceLabel = 'YouTube Music') {
  if (!item) return null;
  const videoId = item.id || item.video_id || item.endpoint?.payload?.videoId;
  if (!videoId || !/^[\w-]{11}$/.test(String(videoId))) return null;

  const title = textOf(item.title) || textOf(item.name);
  if (!title) return null;

  let artist = '';
  if (Array.isArray(item.artists) && item.artists.length) {
    artist = item.artists.map(a => textOf(a.name || a)).filter(Boolean).join(', ');
  } else if (Array.isArray(item.authors) && item.authors.length) {
    artist = item.authors.map(a => textOf(a.name || a)).filter(Boolean).join(', ');
  } else if (item.author) {
    artist = textOf(item.author.name || item.author);
  } else if (item.subtitle) {
    const sub = textOf(item.subtitle);
    artist = sub.split('•')[0]?.trim() || sub;
  }
  if (!artist) artist = 'Unknown artist';

  const album = textOf(item.album?.name || item.album) || sourceLabel;
  const duration = parseDurationSeconds(item.duration);
  const image = pickBestThumbnail(item, String(videoId));

  return {
    id: `youtube-${videoId}`,
    youtubeVideoId: String(videoId),
    title,
    artist,
    album,
    duration,
    image,
    audioUrl: `/api/stream?id=${encodeURIComponent(videoId)}`,
    sourceUrl: `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
    licenseUrl: '',
    license: 'InnerTube Ad-Free Audio',
    releaseDate: textOf(item.published) || '',
    source: sourceLabel,
    tags: [],
    playable: true
  };
}

function extractItemsFromContainer(container, bucket = [], depth = 0) {
  if (!container || depth > 5) return bucket;
  if (Array.isArray(container)) {
    for (const entry of container) extractItemsFromContainer(entry, bucket, depth + 1);
    return bucket;
  }
  if (container.id || container.video_id) {
    bucket.push(container);
  }
  if (Array.isArray(container.results)) extractItemsFromContainer(container.results, bucket, depth + 1);
  if (Array.isArray(container.contents)) extractItemsFromContainer(container.contents, bucket, depth + 1);
  if (Array.isArray(container.items)) extractItemsFromContainer(container.items, bucket, depth + 1);
  if (Array.isArray(container.sections)) extractItemsFromContainer(container.sections, bucket, depth + 1);
  if (Array.isArray(container.videos)) extractItemsFromContainer(container.videos, bucket, depth + 1);
  return bucket;
}

async function innertubeSearch(query, { limit = 24, region = defaultRegion, filter = 'songs' } = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const loc = sanitizeRegion(region);
  const mode = filter === 'videos' ? 'videos' : 'songs';
  const cacheKey = `it:search:${loc}:${mode}:${q.toLowerCase()}:${limit}`;

  return cachedValue(cacheKey, 10 * 60 * 1000, async () => {
    const yt = await getInnertube(loc);
    let tracks = [];

    try {
      const musicSearch = await yt.music.search(q, { type: mode === 'videos' ? 'video' : 'song' });
      const rawItems = extractItemsFromContainer(musicSearch);
      tracks = rawItems
        .map(item => normalizeInnerTubeItem(item, mode === 'videos' ? 'YouTube Video' : 'YouTube Music'))
        .filter(Boolean);
    } catch {
      // Fallback to standard InnerTube video search below
    }

    if (tracks.length < 4) {
      const webSearch = await yt.search(mode === 'songs' ? `${q} audio` : q, { type: 'video' });
      const rawWeb = extractItemsFromContainer(webSearch);
      const fallbackTracks = rawWeb
        .map(item => normalizeInnerTubeItem(item, 'YouTube Music'))
        .filter(Boolean);
      tracks = dedupeTracks([tracks, fallbackTracks]);
    }

    return tracks.slice(0, limit);
  });
}

async function innertubeTrending(limit = 16, region = defaultRegion) {
  const loc = sanitizeRegion(region);
  return cachedValue(`it:trending:${loc}:${limit}`, 15 * 60 * 1000, async () => {
    const yt = await getInnertube(loc);
    let tracks = [];

    try {
      const explore = await yt.music.getExplore();
      const raw = extractItemsFromContainer(explore);
      tracks = raw.map(item => normalizeInnerTubeItem(item, 'YouTube Music')).filter(Boolean);
    } catch {
      // Fallback to regional chart search
    }

    if (tracks.length < limit) {
      const seed = regionSeedQueries[loc]?.trending || `${regionLabels[loc] || loc} Top Music Hits`;
      const extra = await innertubeSearch(seed, { limit, region: loc, filter: 'songs' });
      tracks = dedupeTracks([tracks, extra]);
    }

    return tracks.slice(0, limit);
  });
}

async function innertubeLatest(limit = 20, region = defaultRegion) {
  const loc = sanitizeRegion(region);
  return cachedValue(`it:latest:${loc}:${limit}`, 20 * 60 * 1000, async () => {
    const yt = await getInnertube(loc);
    let tracks = [];

    try {
      const home = await yt.music.getHomeFeed();
      const raw = extractItemsFromContainer(home);
      tracks = raw.map(item => normalizeInnerTubeItem(item, 'YouTube Music')).filter(Boolean);
    } catch {
      // Fallback to fresh releases query
    }

    if (tracks.length < limit) {
      const seed = regionSeedQueries[loc]?.latest || `New Music Releases ${regionLabels[loc] || loc}`;
      const extra = await innertubeSearch(seed, { limit, region: loc, filter: 'songs' });
      tracks = dedupeTracks([tracks, extra]);
    }

    return tracks.slice(0, limit);
  });
}

async function innertubeLookupIds(ids, region = defaultRegion) {
  const cleanIds = [...new Set(ids)].filter(id => /^[\w-]{11}$/.test(id)).slice(0, 50);
  if (!cleanIds.length) return [];
  const yt = await getInnertube(region);
  const settled = await Promise.allSettled(
    cleanIds.map(async id => {
      const info = await yt.getBasicInfo(id);
      const details = info?.basic_info;
      if (!details?.id) return null;
      return {
        id: `youtube-${details.id}`,
        youtubeVideoId: details.id,
        title: details.title || 'Untitled track',
        artist: details.author || details.channel?.name || 'Unknown artist',
        album: 'YouTube Music',
        duration: Number(details.duration || 0),
        image: pickBestThumbnail(details, details.id),
        audioUrl: `/api/stream?id=${encodeURIComponent(details.id)}`,
        sourceUrl: `https://music.youtube.com/watch?v=${encodeURIComponent(details.id)}`,
        licenseUrl: '',
        license: 'InnerTube Ad-Free Audio',
        releaseDate: '',
        source: 'YouTube Music',
        tags: [],
        playable: true
      };
    })
  );
  return settled
    .filter(r => r.status === 'fulfilled' && r.value)
    .map(r => r.value);
}

async function innertubeRelated(videoId, region = defaultRegion) {
  if (!/^[\w-]{11}$/.test(videoId)) return [];
  const loc = sanitizeRegion(region);
  return cachedValue(`it:related:${loc}:${videoId}`, 20 * 60 * 1000, async () => {
    const yt = await getInnertube(loc);
    let tracks = [];
    try {
      const upNext = await yt.music.getUpNext(videoId);
      const raw = extractItemsFromContainer(upNext);
      tracks = raw
        .map(item => normalizeInnerTubeItem(item, 'YouTube Music'))
        .filter(t => t && t.youtubeVideoId !== videoId);
    } catch {
      // Fallback to watch_next_feed from getInfo
    }

    if (tracks.length < 5) {
      const info = await yt.getInfo(videoId);
      const rawFeed = extractItemsFromContainer(info?.watch_next_feed);
      const extra = rawFeed
        .map(item => normalizeInnerTubeItem(item, 'YouTube Music'))
        .filter(t => t && t.youtubeVideoId !== videoId);
      tracks = dedupeTracks([tracks, extra]);
    }

    return tracks.slice(0, 20);
  });
}

async function matchQueryListToInnerTube(items, region = defaultRegion, maxItems = 100) {
  const cleanList = items
    .map(entry => ({
      title: String(entry?.title || '').trim(),
      artist: String(entry?.artist || '').trim()
    }))
    .filter(entry => entry.title)
    .slice(0, maxItems);

  const results = [];
  const concurrency = 4;

  for (let i = 0; i < cleanList.length; i += concurrency) {
    const batch = cleanList.slice(i, i + concurrency);
    const settled = await Promise.allSettled(
      batch.map(async item => {
        const query = item.artist ? `${item.artist} - ${item.title}` : item.title;
        const found = await innertubeSearch(query, { limit: 3, region, filter: 'songs' });
        return found[0] || null;
      })
    );
    for (const res of settled) {
      if (res.status === 'fulfilled' && res.value) {
        results.push(res.value);
      }
    }
  }

  return dedupeTracks([results]);
}

async function importSpotifyPlaylist(playlistId, region = defaultRegion) {
  const embedUrl = `https://open.spotify.com/embed/playlist/${encodeURIComponent(playlistId)}`;
  const response = await fetch(embedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml'
    },
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error(`Spotify mengembalikan status HTTP ${response.status}. Pastikan playlist bersifat Publik.`);
  }

  const html = await response.text();
  let playlistName = 'Imported Spotify Playlist';
  let rawTracks = [];

  const nextDataMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/i);
  if (nextDataMatch?.[1]) {
    try {
      const nextJson = JSON.parse(nextDataMatch[1]);
      const entity = nextJson?.props?.pageProps?.state?.data?.entity;
      if (entity?.name || entity?.title) {
        playlistName = String(entity.name || entity.title).trim();
      }
      if (Array.isArray(entity?.trackList)) {
        rawTracks = entity.trackList.map(t => ({
          title: t.title || t.name || '',
          artist: t.subtitle || (Array.isArray(t.artists) ? t.artists.map(a => a.name).join(', ') : '')
        }));
      }
    } catch {
      // Fallback below
    }
  }

  if (!rawTracks.length) {
    const titleTagMatch = html.match(/<title>([^<]+)<\/title>/i);
    if (titleTagMatch?.[1]) {
      playlistName = titleTagMatch[1].replace(/\s*[-|]\s*playlist by.*$/i, '').replace(/\s*\|\s*Spotify$/i, '').trim() || playlistName;
    }
    const trackRegex = /"title":"([^"]+)","subtitle":"([^"]*)"/g;
    let match;
    while ((match = trackRegex.exec(html)) !== null && rawTracks.length < 100) {
      rawTracks.push({
        title: match[1].replace(/\\u0026/g, '&').replace(/\\"/g, '"'),
        artist: match[2].replace(/\\u0026/g, '&').replace(/\\"/g, '"')
      });
    }
  }

  if (!rawTracks.length) {
    throw new Error('Tidak dapat membaca lagu dari playlist Spotify ini. Pastikan link benar dan playlist tidak di-Private.');
  }

  const matchedTracks = await matchQueryListToInnerTube(rawTracks, region, 100);
  return {
    name: playlistName,
    source: 'Spotify',
    requestedCount: rawTracks.length,
    tracks: matchedTracks,
    cappedBySpotifyEmbed: rawTracks.length >= 100
  };
}

// Import Public YouTube / YouTube Music Playlist with Full Continuation Pagination (up to 600 tracks)
async function importYouTubePlaylist(listId, region = defaultRegion, maxTracks = 600) {
  const yt = await getInnertube(region);
  let title = 'Imported YouTube Music Playlist';
  let allRawItems = [];

  // Try standard YouTube playlist endpoint first because its pagination (getContinuation) reliably loads >100 items
  try {
    let currentPl = await yt.getPlaylist(listId);
    title = textOf(currentPl?.info?.title) || title;
    allRawItems.push(...extractItemsFromContainer(currentPl));

    let safetyPages = 0;
    while (currentPl?.has_continuation && allRawItems.length < maxTracks && safetyPages < 15) {
      safetyPages += 1;
      try {
        currentPl = await currentPl.getContinuation();
        const pageItems = extractItemsFromContainer(currentPl);
        if (!pageItems.length) break;
        allRawItems.push(...pageItems);
      } catch {
        break;
      }
    }
  } catch {
    // Fallback to yt.music.getPlaylist
  }

  if (allRawItems.length < 10) {
    try {
      let musicPl = await yt.music.getPlaylist(listId);
      title = textOf(musicPl?.header?.title) || title;
      allRawItems.push(...extractItemsFromContainer(musicPl));

      let safetyPages = 0;
      while (musicPl?.has_continuation && allRawItems.length < maxTracks && safetyPages < 15) {
        safetyPages += 1;
        try {
          musicPl = await musicPl.getContinuation();
          const pageItems = extractItemsFromContainer(musicPl);
          if (!pageItems.length) break;
          allRawItems.push(...pageItems);
        } catch {
          break;
        }
      }
    } catch (err) {
      if (!allRawItems.length) {
        throw new Error(`Gagal membuka playlist YouTube/YT Music (${err?.message || 'Private atau ID salah'}).`);
      }
    }
  }

  const normalized = dedupeTracks([
    allRawItems.map(item => normalizeInnerTubeItem(item, 'YouTube Music')).filter(Boolean)
  ]).slice(0, maxTracks);

  if (!normalized.length) {
    throw new Error('Playlist kosong atau bersifat Private sehingga tidak dapat diimpor.');
  }

  return {
    name: title,
    source: 'YouTube Music',
    requestedCount: normalized.length,
    tracks: normalized
  };
}

async function handleImportPlaylist(url, res) {
  const rawUrl = (url.searchParams.get('url') || '').trim();
  const region = sanitizeRegion(url.searchParams.get('region'));

  if (!rawUrl) {
    return sendJson(res, 400, { error: 'Masukkan tautan playlist Spotify atau YouTube / YouTube Music.' });
  }

  try {
    const spotifyMatch = rawUrl.match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?playlist\/([a-zA-Z0-9]+)/i);
    if (spotifyMatch?.[1]) {
      const imported = await importSpotifyPlaylist(spotifyMatch[1], region);
      return sendJson(res, 200, imported);
    }

    let listId = '';
    try {
      const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
      listId = parsed.searchParams.get('list') || '';
    } catch {
      if (/^(PL|OLAK5uy_|RDCLAK5uy_|UU|LL)[\w-]+$/.test(rawUrl)) {
        listId = rawUrl;
      }
    }

    if (listId) {
      const imported = await importYouTubePlaylist(listId, region, 600);
      return sendJson(res, 200, imported);
    }

    return sendJson(res, 400, {
      error: 'Link tidak dikenali. Gunakan link playlist Spotify (open.spotify.com/playlist/...) atau YouTube/YT Music (...playlist?list=...).'
    });
  } catch (error) {
    return sendJson(res, 502, { error: error?.message || 'Gagal mengimpor playlist.' });
  }
}

async function handleMatchTracks(req, url, res) {
  const region = sanitizeRegion(url.searchParams.get('region'));
  try {
    const body = await readJsonBody(req);
    const items = Array.isArray(body?.tracks) ? body.tracks : [];
    if (!items.length) {
      return sendJson(res, 400, { error: 'Daftar lagu kosong.' });
    }
    const tracks = await matchQueryListToInnerTube(items, region, 100);
    return sendJson(res, 200, {
      tracks,
      requestedCount: items.length,
      matchedCount: tracks.length
    });
  } catch (error) {
    return sendJson(res, 400, { error: error?.message || 'Gagal mencocokkan daftar lagu.' });
  }
}

async function resolveInnerTubeStream(videoId, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh) {
    const hit = streamUrlCache.get(videoId);
    if (hit && hit.expiresAt > now) return hit;
  }

  const yt = await getInnertube(defaultRegion);
  const clientOrder = ['IOS', 'ANDROID', undefined];
  let lastError = null;

  for (const client of clientOrder) {
    try {
      const info = client ? await yt.getBasicInfo(videoId, client) : await yt.getBasicInfo(videoId);
      const format = info.chooseFormat({ type: 'audio', quality: 'best' });
      const resolvedUrl = format?.decipher(yt.session.player);
      if (resolvedUrl) {
        const entry = {
          url: resolvedUrl,
          mimeType: (format.mime_type || 'audio/mp4').split(';')[0].trim(),
          contentLength: Number(format.content_length || 0),
          expiresAt: now + 45 * 60 * 1000
        };
        streamUrlCache.set(videoId, entry);
        return entry;
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Tidak dapat mengambil stream audio dari InnerTube.');
}

async function handleAudioStream(req, url, res) {
  const videoId = (url.searchParams.get('id') || '').trim();
  if (!/^[\w-]{11}$/.test(videoId)) {
    return sendJson(res, 400, { error: 'ID video tidak valid.' });
  }

  try {
    let streamInfo = await resolveInnerTubeStream(videoId, false);
    const rangeHeader = req.headers.range;
    const upstreamHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: '*/*'
    };
    if (rangeHeader) upstreamHeaders.Range = rangeHeader;

    let upstream = await fetch(streamInfo.url, {
      headers: upstreamHeaders,
      signal: AbortSignal.timeout(20000)
    });

    if (upstream.status === 403) {
      streamInfo = await resolveInnerTubeStream(videoId, true);
      upstream = await fetch(streamInfo.url, {
        headers: upstreamHeaders,
        signal: AbortSignal.timeout(20000)
      });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return sendJson(res, 502, { error: `Upstream audio returned HTTP ${upstream.status}` });
    }

    const responseHeaders = {
      'Content-Type': upstream.headers.get('content-type') || streamInfo.mimeType || 'audio/mp4',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    };
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    if (contentLength) responseHeaders['Content-Length'] = contentLength;
    if (contentRange) responseHeaders['Content-Range'] = contentRange;

    res.writeHead(upstream.status === 206 ? 206 : 200, responseHeaders);

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body);
    req.on('close', () => {
      try { nodeStream.destroy(); } catch {}
    });
    nodeStream.on('error', () => {
      try { res.end(); } catch {}
    });
    nodeStream.pipe(res);
  } catch (error) {
    if (!res.headersSent) {
      sendJson(res, 502, { error: error?.message || 'Gagal memutar aliran audio InnerTube.' });
    }
  }
}

async function handleLyrics(url, res) {
  const videoId = (url.searchParams.get('id') || '').trim();
  const title = (url.searchParams.get('title') || '').trim();
  const artist = (url.searchParams.get('artist') || '').trim();
  const cacheKey = `lyrics:${videoId}:${title.toLowerCase()}:${artist.toLowerCase()}`;

  try {
    const result = await cachedValue(cacheKey, 60 * 60 * 1000, async () => {
      if (title) {
        try {
          const lrcUrl = new URL('https://lrclib.net/api/get');
          lrcUrl.searchParams.set('track_name', title.replace(/\s*\(.*?\)\s*/g, '').trim());
          if (artist) lrcUrl.searchParams.set('artist_name', artist.split(',')[0].trim());
          const lrcRes = await fetch(lrcUrl, { signal: AbortSignal.timeout(6000) });
          if (lrcRes.ok) {
            const data = await lrcRes.json();
            if (data?.syncedLyrics || data?.plainLyrics) {
              return {
                synced: Boolean(data.syncedLyrics),
                syncedLyrics: data.syncedLyrics || '',
                plainLyrics: data.plainLyrics || '',
                source: 'LRCLIB'
              };
            }
          }
        } catch {
          // Fall through to InnerTube lyrics
        }
      }

      if (/^[\w-]{11}$/.test(videoId) && innertubeAvailable) {
        const yt = await getInnertube(defaultRegion);
        const lyricsData = await yt.music.getLyrics(videoId);
        const plain = textOf(lyricsData?.description);
        if (plain) {
          return {
            synced: false,
            syncedLyrics: '',
            plainLyrics: plain,
            source: textOf(lyricsData?.footer) || 'YouTube Music'
          };
        }
      }

      return null;
    });

    if (!result) {
      return sendJson(res, 404, { error: 'Lirik belum tersedia untuk lagu ini.' });
    }
    return sendJson(res, 200, result);
  } catch (error) {
    return sendJson(res, 500, { error: error?.message || 'Gagal memuat lirik.' });
  }
}

function normalizeJamendo(track) {
  const id = String(track.id || '');
  return {
    id,
    title: track.name || 'Untitled track',
    artist: track.artist_name || 'Unknown artist',
    album: track.album_name || 'Single',
    duration: Number(track.duration || 0),
    image: track.album_image || track.image || '',
    audioUrl: track.audio || '',
    sourceUrl: track.shareurl || `https://www.jamendo.com/track/${encodeURIComponent(id)}`,
    licenseUrl: track.license_ccurl || '',
    license: track.license_ccurl ? 'Creative Commons (check track terms)' : 'See source page',
    releaseDate: track.releasedate || '',
    source: 'Jamendo',
    tags: [...(track.musicinfo?.tags?.genres || []), ...(track.musicinfo?.tags?.vartags || [])].filter(Boolean),
    playable: Boolean(track.audio),
    youtubeVideoId: ''
  };
}

function makeJamendoUrl(params) {
  const url = new URL('https://api.jamendo.com/v3.0/tracks/');
  url.searchParams.set('client_id', jamendoClientId);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(params.limit));
  url.searchParams.set('audioformat', 'mp32');
  url.searchParams.set('imagesize', '300');
  url.searchParams.set('include', 'licenses+musicinfo+stats');
  url.searchParams.set('type', 'single albumtrack');
  if (params.ids?.length) url.searchParams.set('id', params.ids.join('+'));
  else if (params.query) {
    url.searchParams.set('search', params.query);
    url.searchParams.set('boost', 'popularity_month');
  } else if (params.mood) {
    url.searchParams.set('fuzzytags', params.mood.tags.join('+'));
    url.searchParams.set('boost', 'popularity_month');
  } else if (params.genre) {
    url.searchParams.set('fuzzytags', params.genre.tags.join('+'));
    url.searchParams.set('boost', 'popularity_month');
  } else if (params.type === 'latest') {
    url.searchParams.set('order', 'releasedate_desc');
  } else {
    url.searchParams.set('order', 'popularity_week_desc');
    url.searchParams.set('groupby', 'artist_id');
  }
  return url;
}

async function requestJamendo(url) {
  if (!jamendoConfigured) {
    if (usingTestClientId) throw new Error('JAMENDO_TEST_KEY_BLOCKED');
    throw new Error('JAMENDO_CLIENT_ID_MISSING');
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(16000) });
  if (!response.ok) throw new Error(`Jamendo returned HTTP ${response.status}.`);
  const payload = await response.json();
  if (payload?.headers?.status !== 'success') {
    throw new Error(payload?.headers?.error_message || 'Jamendo did not accept the request.');
  }
  return payload.results || [];
}

function parseIsoDuration(value = '') {
  const match = String(value).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
  if (!match) return 0;
  return Math.round((Number(match[1] || 0) * 3600) + (Number(match[2] || 0) * 60) + Number(match[3] || 0));
}

function normalizeYoutubeDataApiVideo(item) {
  const videoId = typeof item.id === 'string' ? item.id : item.id?.videoId;
  const snippet = item.snippet || {};
  if (!videoId || item.status?.embeddable === false) return null;
  const thumbnails = snippet.thumbnails || {};
  const thumbnail = thumbnails.maxres || thumbnails.standard || thumbnails.high || thumbnails.medium || thumbnails.default;
  return {
    id: `youtube-${videoId}`,
    youtubeVideoId: videoId,
    title: snippet.title || 'Untitled music video',
    artist: snippet.channelTitle || 'Unknown channel',
    album: 'YouTube Music',
    duration: parseIsoDuration(item.contentDetails?.duration || ''),
    image: thumbnail?.url || `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`,
    audioUrl: innertubeAvailable ? `/api/stream?id=${encodeURIComponent(videoId)}` : '',
    sourceUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
    licenseUrl: '',
    license: innertubeAvailable ? 'InnerTube Ad-Free Audio' : 'YouTube embedded player',
    releaseDate: snippet.publishedAt || '',
    source: 'YouTube',
    tags: Array.isArray(snippet.tags) ? snippet.tags.slice(0, 12) : [],
    playable: true
  };
}

async function fetchYoutubeDataApi(endpoint, params) {
  if (!youtubeConfigured) throw new Error('YOUTUBE_API_KEY_MISSING');
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [key, value] of Object.entries({ ...params, key: youtubeApiKey })) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message || `YouTube API HTTP ${response.status}`);
  return payload;
}

async function fallbackYoutubeSearch(query, limit = 20, region = defaultRegion) {
  const results = await fetchYoutubeDataApi('search', {
    part: 'snippet',
    q: query,
    type: 'video',
    videoCategoryId: youtubeMusicCategoryId,
    regionCode: region,
    maxResults: Math.min(Math.max(limit, 1), 25),
    videoEmbeddable: 'true'
  });
  const ids = (results.items || []).map(i => i.id?.videoId).filter(Boolean);
  if (!ids.length) return [];
  const details = await fetchYoutubeDataApi('videos', {
    part: 'snippet,contentDetails,status',
    id: ids.join(',')
  });
  return (details.items || []).map(normalizeYoutubeDataApiVideo).filter(Boolean);
}

async function lookupITunes(ids) {
  if (!ids.length) return [];
  const lookupUrl = new URL('https://itunes.apple.com/lookup');
  lookupUrl.searchParams.set('id', ids.join(','));
  lookupUrl.searchParams.set('entity', 'song');
  lookupUrl.searchParams.set('country', storefront);
  const response = await fetch(lookupUrl, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`iTunes lookup HTTP ${response.status}`);
  const payload = await response.json();
  return (Array.isArray(payload.results) ? payload.results : [])
    .filter(item => item.wrapperType === 'track' || item.kind === 'song')
    .map(item => ({
      id: `itunes-${item.trackId || item.collectionId || encodeURIComponent(item.trackName || '')}`,
      title: item.trackName || item.collectionName || 'Untitled',
      artist: item.artistName || 'Unknown artist',
      album: item.collectionName || 'Single',
      duration: Math.round((item.trackTimeMillis || 0) / 1000),
      image: (item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
      audioUrl: '',
      sourceUrl: item.trackViewUrl || '',
      licenseUrl: item.trackViewUrl || '',
      license: 'Apple/iTunes catalog metadata',
      releaseDate: item.releaseDate || '',
      source: 'Apple/iTunes',
      tags: [],
      playable: false
    }));
}

function normalizeSearchText(value = '') {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function dedupeTracks(groups) {
  const seen = new Set();
  return groups.flat().filter(track => {
    if (!track || !track.title) return false;
    const key = track.youtubeVideoId
      ? `yt:${track.youtubeVideoId}`
      : `${normalizeSearchText(track.title)}|${normalizeSearchText(track.artist)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function handleTracks(url, res) {
  const query = (url.searchParams.get('q') || '').trim().slice(0, 120);
  const moodId = (url.searchParams.get('mood') || '').trim().toLowerCase();
  const genreId = (url.searchParams.get('genre') || '').trim().toLowerCase();
  const type = (url.searchParams.get('type') || '').trim().toLowerCase();
  const region = sanitizeRegion(url.searchParams.get('region'));
  const requestedIds = (url.searchParams.get('ids') || '')
    .split(',')
    .map(v => v.trim())
    .filter(Boolean)
    .slice(0, 60);

  const youtubeIds = requestedIds.map(v => v.match(/^youtube-([\w-]{11})$/i)?.[1]).filter(Boolean);
  const jamendoIds = requestedIds.filter(v => /^\d+$/.test(v));
  const itunesIds = requestedIds.map(v => v.match(/^itunes-(\d+)$/i)?.[1]).filter(Boolean);
  const unsupportedIds = requestedIds.filter(
    v => !/^\d+$/.test(v) && !/^itunes-\d+$/i.test(v) && !/^youtube-[\w-]{11}$/i.test(v)
  );

  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 24), 1), 60);
  if (unsupportedIds.length) {
    return sendJson(res, 400, { error: 'Format ID lagu tidak dikenal.' });
  }
  const mood = moodCatalog[moodId];
  if (moodId && !mood) {
    return sendJson(res, 400, { error: 'Mood tidak dikenal.' });
  }
  const genre = genreCatalog[genreId];
  if (genreId && !genre) {
    return sendJson(res, 400, { error: 'Genre tidak dikenal.' });
  }

  const savedLookup = requestedIds.length > 0;

  const primaryYoutubeJob = async () => {
    if (savedLookup) {
      if (!youtubeIds.length) return [];
      if (innertubeAvailable) return innertubeLookupIds(youtubeIds, region);
      if (youtubeConfigured) {
        const details = await fetchYoutubeDataApi('videos', {
          part: 'snippet,contentDetails,status',
          id: youtubeIds.join(',')
        });
        return (details.items || []).map(normalizeYoutubeDataApiVideo).filter(Boolean);
      }
      return [];
    }

    if (innertubeAvailable) {
      if (query) return innertubeSearch(query, { limit, region, filter: 'songs' });
      if (mood) return innertubeSearch(mood.fallback, { limit, region, filter: 'songs' });
      if (genre) return innertubeSearch(genre.query, { limit, region, filter: 'songs' });
      if (type === 'latest') return innertubeLatest(limit, region);
      return innertubeTrending(limit, region);
    }

    if (youtubeConfigured) {
      const q = query || mood?.fallback || genre?.query || (type === 'latest' ? 'New Music Video' : 'Top Music Hits');
      return fallbackYoutubeSearch(q, limit, region);
    }

    throw new Error('INNERTUBE_NOT_INSTALLED');
  };

  const jamendoJob = (!savedLookup || jamendoIds.length) && jamendoConfigured
    ? requestJamendo(makeJamendoUrl({ query, mood, genre, type, ids: jamendoIds, limit: jamendoIds.length || limit }))
        .then(rows => rows.map(normalizeJamendo))
    : Promise.resolve([]);

  const legacyITunesJob = savedLookup && itunesIds.length ? lookupITunes(itunesIds) : Promise.resolve([]);

  const [youtubeResult, jamendoResult, itunesResult] = await Promise.allSettled([
    primaryYoutubeJob(),
    jamendoJob,
    legacyITunesJob
  ]);

  const youtube = youtubeResult.status === 'fulfilled' ? youtubeResult.value : [];
  const jamendo = jamendoResult.status === 'fulfilled' ? jamendoResult.value : [];
  const legacyITunes = itunesResult.status === 'fulfilled' ? itunesResult.value : [];
  const tracks = dedupeTracks([youtube, jamendo, legacyITunes]);

  const warnings = [];
  if (youtubeResult.status === 'rejected') {
    const msg = youtubeResult.reason?.message || '';
    warnings.push(
      msg === 'INNERTUBE_NOT_INSTALLED'
        ? 'Jalankan "npm install" terlebih dahulu untuk mengaktifkan InnerTube tanpa API key.'
        : `InnerTube warning: ${msg}`
    );
  }
  if (jamendoResult.status === 'rejected' && jamendoConfigured) {
    warnings.push(jamendoResult.reason?.message || 'Koneksi ke Jamendo gagal.');
  }

  return sendJson(res, 200, {
    tracks,
    count: tracks.length,
    provider: 'InnerTube + Jamendo',
    providers: {
      innertube: innertubeAvailable && youtubeResult.status === 'fulfilled',
      youtube: youtubeResult.status === 'fulfilled',
      jamendo: jamendoConfigured && jamendoResult.status === 'fulfilled'
    },
    partial: [youtubeResult, jamendoResult].some(r => r.status === 'rejected'),
    strategy: query ? 'innertube-search' : mood ? 'innertube-mood' : genre ? 'innertube-genre' : type || 'trending',
    mood: mood?.label || null,
    genre: genre?.label || null,
    region,
    regionLabel: regionLabels[region] || region,
    warnings,
    message: 'Ad-free audio powered by InnerTube direct audio stream.'
  });
}

async function handleUnifiedSearch(url, res) {
  const query = (url.searchParams.get('q') || '').trim().slice(0, 100);
  const filter = (url.searchParams.get('filter') || 'songs').trim().toLowerCase();
  const region = sanitizeRegion(url.searchParams.get('region'));
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 25), 1), 35);

  if (!query) return sendJson(res, 400, { error: 'Masukkan kata pencarian.' });

  const includeInnertube = filter !== 'jamendo';
  const includeJamendo = jamendoConfigured && (filter === 'all' || filter === 'jamendo' || filter === 'songs');

  const innertubeJob = includeInnertube
    ? (innertubeAvailable
        ? innertubeSearch(query, { limit, region, filter: filter === 'videos' ? 'videos' : 'songs' })
        : youtubeConfigured
          ? fallbackYoutubeSearch(query, limit, region)
          : Promise.reject(new Error('INNERTUBE_NOT_INSTALLED')))
    : Promise.resolve([]);

  const jamendoJob = includeJamendo
    ? requestJamendo(makeJamendoUrl({ query, limit: Math.min(limit, 12) })).then(rows => rows.map(normalizeJamendo))
    : Promise.resolve([]);

  const settled = await Promise.allSettled([innertubeJob, jamendoJob]);
  const ytTracks = settled[0].status === 'fulfilled' ? settled[0].value : [];
  const jamendoTracks = settled[1].status === 'fulfilled' ? settled[1].value : [];
  const tracks = dedupeTracks([ytTracks, jamendoTracks]);

  const warnings = [];
  if (settled[0].status === 'rejected') {
    const msg = settled[0].reason?.message || '';
    warnings.push(
      msg === 'INNERTUBE_NOT_INSTALLED'
        ? 'Jalankan "npm install" untuk memasang youtubei.js agar pencarian gratis tanpa iklan aktif.'
        : msg
    );
  }

  return sendJson(res, 200, {
    tracks,
    count: tracks.length,
    strategy: 'innertube-federated-search',
    providers: {
      innertube: settled[0].status === 'fulfilled' && innertubeAvailable,
      youtube: settled[0].status === 'fulfilled',
      jamendo: settled[1].status === 'fulfilled' && jamendoConfigured
    },
    partial: settled.some(r => r.status === 'rejected'),
    warnings,
    message: 'InnerTube ad-free streams ready.'
  });
}

async function handleRelated(url, res) {
  const videoId = (url.searchParams.get('id') || '').trim();
  const region = sanitizeRegion(url.searchParams.get('region'));
  if (!/^[\w-]{11}$/.test(videoId)) {
    return sendJson(res, 400, { error: 'ID lagu tidak valid untuk radio/rekomendasi.' });
  }
  try {
    const tracks = await innertubeRelated(videoId, region);
    return sendJson(res, 200, { tracks, count: tracks.length, region });
  } catch (error) {
    return sendJson(res, 500, { error: error?.message || 'Gagal memuat lagu serupa.' });
  }
}

async function serveStatic(pathname, res) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = '/';
  }
  if (decoded === '/') decoded = '/index.html';
  const relative = path.normalize(decoded).replace(/^[/\\]+/, '');
  const filePath = path.resolve(__dirname, relative);
  if (filePath !== __dirname && !filePath.startsWith(`${__dirname}${path.sep}`)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  try {
    const stat = statSync(filePath);
    if (!stat.isFile()) throw new Error('Not a file');
    res.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    createReadStream(filePath).pipe(res);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'POST' && url.pathname === '/api/match-tracks') {
    return handleMatchTracks(req, url, res);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD, POST' });
    res.end();
    return;
  }

  if (url.pathname === '/api/status' || url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      provider: 'InnerTube + Jamendo',
      providers: {
        innertube: {
          configured: innertubeAvailable,
          adFreeAudio: true,
          region: defaultRegion,
          needsInstall: !innertubeAvailable
        },
        youtube: {
          configured: innertubeAvailable || youtubeConfigured,
          region: defaultRegion,
          category: 'Music',
          player: innertubeAvailable ? 'InnerTube Ad-Free Stream' : 'YouTube IFrame Player'
        },
        jamendo: {
          configured: jamendoConfigured,
          testKey: usingTestClientId,
          needsSetup: !jamendoConfigured
        },
        itunes: { available: true, metadataOnly: true },
        appleMusic: { configured: Boolean(appleMusicToken), storefront }
      },
      regions: regionLabels,
      moods: Object.keys(moodCatalog),
      genres: Object.keys(genreCatalog),
      version: '0.9.2'
    });
  }

  if (url.pathname === '/api/import-playlist') return handleImportPlaylist(url, res);
  if (url.pathname === '/api/stream') return handleAudioStream(req, url, res);
  if (url.pathname === '/api/lyrics') return handleLyrics(url, res);
  if (url.pathname === '/api/related') return handleRelated(url, res);
  if (url.pathname === '/api/tracks') return handleTracks(url, res);
  if (url.pathname === '/api/search') return handleUnifiedSearch(url, res);
  return serveStatic(url.pathname, res);
});

server.listen(PORT, () => {
  console.log(`\n  Mood to Music v0.9.2 is running at http://localhost:${PORT}`);
  console.log(`  InnerTube Engine: ${innertubeAvailable ? `ACTIVE · Free & Ad-Free Audio (${defaultRegion})` : 'NOT INSTALLED · Run "npm install" first'}`);
  console.log(`  Features:         Playlist Sorting (Title/Artist/Album) · Sync 600+ Tracks · Drag Video Dock`);
  console.log('\n  Press Ctrl+C to stop the server.\n');
});