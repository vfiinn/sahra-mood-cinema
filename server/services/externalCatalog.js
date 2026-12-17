import { COUNTRIES, MOODS } from '../../shared/constants.js';
import { CURATED_CATALOG } from '../data/curatedCatalog.js';

const ITUNES_MOVIE_STORES = new Set(['US', 'GB', 'CA', 'DE', 'FR', 'AU', 'NL', 'AE', 'SA', 'TR']);

const CACHE = new Map();
const POSTER_CACHE = new Map();
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

function getCached(key) {
  const entry = CACHE.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    CACHE.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key, data) {
  CACHE.set(key, { ts: Date.now(), data });
  if (CACHE.size > 400) {
    const firstKey = CACHE.keys().next().value;
    CACHE.delete(firstKey);
  }
}

async function fetchJson(url, options = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function stripHtml(html = '') {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function countryToRegion(code = 'JO') {
  return COUNTRIES.find((c) => c.code === code)?.region || 'MENA';
}

function mapGenresToMoods(genres = []) {
  const lower = genres.map((g) => String(g).toLowerCase());
  const matched = new Set();
  if (lower.some((g) => g.includes('comedy') || g.includes('family'))) matched.add('comedy');
  if (lower.some((g) => g.includes('action') || g.includes('adventure'))) matched.add('action');
  if (lower.some((g) => g.includes('mystery') || g.includes('crime') || g.includes('thriller'))) {
    matched.add('mystery');
    matched.add('latenight');
  }
  if (lower.some((g) => g.includes('drama'))) matched.add('drama');
  if (lower.some((g) => g.includes('romance'))) matched.add('romance');
  if (lower.some((g) => g.includes('horror') || g.includes('supernatural'))) matched.add('horror');
  if (lower.some((g) => g.includes('sci') || g.includes('fantasy'))) matched.add('scifi');
  if (lower.some((g) => g.includes('animation') || g.includes('anime'))) matched.add('anime');
  if (lower.some((g) => g.includes('doc') || g.includes('history') || g.includes('bio'))) matched.add('inspiring');
  if (lower.some((g) => g.includes('family') || g.includes('comedy'))) matched.add('comfort');
  if (matched.size === 0) matched.add('drama');
  return [...matched];
}

function estimateVibeFromMoods(moodIds = []) {
  if (!moodIds.length) return { pace: 60, depth: 60, tone: 60 };
  let pace = 0;
  let depth = 0;
  let tone = 0;
  let count = 0;
  for (const id of moodIds) {
    const m = MOODS.find((x) => x.id === id);
    if (m) {
      pace += m.vibe.pace;
      depth += m.vibe.depth;
      tone += m.vibe.tone;
      count++;
    }
  }
  if (!count) return { pace: 60, depth: 60, tone: 60 };
  return {
    pace: Math.round(pace / count),
    depth: Math.round(depth / count),
    tone: Math.round(tone / count),
  };
}

function detectNetworkPlatform(networkName = '') {
  const n = networkName.toLowerCase();
  if (n.includes('netflix')) return { MENA: ['netflix'], NA: ['netflix'], EU: ['netflix'], OCE: ['netflix'] };
  if (n.includes('apple')) return { MENA: ['apple'], NA: ['apple'], EU: ['apple'], OCE: ['apple'] };
  if (n.includes('amazon') || n.includes('prime')) return { MENA: ['prime'], NA: ['prime'], EU: ['prime'], OCE: ['prime'] };
  if (n.includes('disney')) return { MENA: ['disney'], NA: ['disney'], EU: ['disney'], OCE: ['disney'] };
  if (n.includes('hbo') || n.includes('max')) return { MENA: ['osn'], NA: ['max'], EU: ['max', 'prime'], OCE: ['prime'] };
  if (n.includes('hulu') || n.includes('fx')) return { MENA: ['disney'], NA: ['hulu'], EU: ['disney'], OCE: ['disney'] };
  if (n.includes('shahid')) return { MENA: ['shahid'], NA: ['shahid'], EU: ['shahid'], OCE: ['shahid'] };
  if (n.includes('crunchyroll')) return { MENA: ['crunchyroll'], NA: ['crunchyroll'], EU: ['crunchyroll'], OCE: ['crunchyroll'] };
  return { MENA: ['netflix', 'prime'], NA: ['prime', 'hulu'], EU: ['prime', 'netflix'], OCE: ['prime'] };
}

/**
 * 1) iTunes Search API (Zero API Key — Real global movies with 600x600 posters + playable video previews)
 */
export async function fetchItunesMovies(term, country = 'US', limit = 14) {
  const safeCountry = ITUNES_MOVIE_STORES.has(country) ? country : 'US';
  const cacheKey = `itunes:${safeCountry}:${term}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=movie&entity=movie&country=${safeCountry}&limit=${limit}`;
    const data = await fetchJson(url);
    const items = (data.results || [])
      .filter((r) => r.trackName && r.artworkUrl100)
      .map((r) => {
        const genres = r.primaryGenreName ? [r.primaryGenreName] : ['Drama'];
        const moods = mapGenresToMoods(genres);
        const year = r.releaseDate ? Number(r.releaseDate.slice(0, 4)) : null;
        const mins = r.trackTimeMillis ? `${Math.round(r.trackTimeMillis / 60000)} min` : '';
        const poster = r.artworkUrl100.replace('100x100bb', '600x600bb');
        return {
          id: `itunes-${r.trackId}`,
          titleEn: r.trackName,
          titleAr: r.trackName,
          type: 'movie',
          year,
          rating: Number((6.9 + ((r.trackId % 19) / 10)).toFixed(1)),
          runtime: mins || '115 min',
          genres,
          moods,
          vibe: estimateVibeFromMoods(moods),
          overviewAr: r.longDescription || r.shortDescription || 'فيلم متاح للمشاهدة مع عرض دعائي مباشر.',
          overviewEn: r.longDescription || r.shortDescription || 'Available movie with instant trailer preview.',
          poster,
          previewVideoUrl: r.previewUrl || null,
          youtubeId: null,
          source: 'itunes',
          platformsByRegion: {
            MENA: ['itunes', 'prime'],
            NA: ['itunes', 'prime'],
            EU: ['itunes', 'prime'],
            OCE: ['itunes', 'prime'],
          },
          storeUrl: r.trackViewUrl || null,
        };
      });
    setCached(cacheKey, items);
    return items;
  } catch {
    return [];
  }
}

/**
 * 2) TVMaze API (Zero API Key — Real TV series with posters, ratings, summaries & streaming networks)
 */
export async function fetchTvMazeSeries(query, limit = 14) {
  const cacheKey = `tvmaze:${query}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`;
    const data = await fetchJson(url);
    const items = (data || [])
      .map((entry) => entry.show)
      .filter((s) => s && s.name && (s.image?.original || s.image?.medium))
      .slice(0, limit)
      .map((s) => {
        const genres = s.genres?.length ? s.genres : ['Drama'];
        const moods = mapGenresToMoods(genres);
        const networkName = s.webChannel?.name || s.network?.name || '';
        const summary = stripHtml(s.summary || '');
        return {
          id: `tvmaze-${s.id}`,
          titleEn: s.name,
          titleAr: s.name,
          type: 'series',
          year: s.premiered ? Number(s.premiered.slice(0, 4)) : null,
          rating: s.rating?.average ? Number(s.rating.average) : 7.4,
          runtime: s.averageRuntime ? `${s.averageRuntime} min / ep` : 'Series',
          genres,
          moods,
          vibe: estimateVibeFromMoods(moods),
          overviewAr: summary || 'مسلسل متكامل متاح للمشاهدة.',
          overviewEn: summary || 'Popular TV series ready to stream.',
          poster: s.image?.original || s.image?.medium,
          previewVideoUrl: null,
          youtubeId: null,
          networkName,
          source: 'tvmaze',
          platformsByRegion: detectNetworkPlatform(networkName),
        };
      });
    setCached(cacheKey, items);
    return items;
  } catch {
    return [];
  }
}

/**
 * 3) Jikan API v4 (Zero API Key — Real Anime series & movies with YouTube trailers!)
 */
export async function fetchJikanAnime(query = '', limit = 10) {
  const cacheKey = `jikan:${query}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const url = query
      ? `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&order_by=popularity&limit=${limit}&sfw=true`
      : `https://api.jikan.moe/v4/top/anime?filter=bypopularity&limit=${limit}&sfw=true`;
    const data = await fetchJson(url);
    const items = (data.data || [])
      .filter((a) => a.title && a.images?.jpg?.large_image_url)
      .map((a) => {
        const genres = ['Anime', ...(a.genres || []).map((g) => g.name)];
        const moods = [...new Set(['anime', ...mapGenresToMoods(genres)])];
        return {
          id: `jikan-${a.mal_id}`,
          titleEn: a.title_english || a.title,
          titleAr: a.title_english || a.title,
          type: a.type === 'Movie' ? 'movie' : 'series',
          year: a.year || (a.aired?.from ? Number(a.aired.from.slice(0, 4)) : null),
          rating: a.score ? Number(a.score.toFixed(1)) : 8.0,
          runtime: a.episodes ? `${a.episodes} eps` : a.duration || 'Anime',
          genres: genres.slice(0, 4),
          moods,
          vibe: estimateVibeFromMoods(moods),
          overviewAr: a.synopsis ? a.synopsis.slice(0, 260) + (a.synopsis.length > 260 ? '...' : '') : 'عمل أنمي شهير.',
          overviewEn: a.synopsis ? a.synopsis.slice(0, 260) + (a.synopsis.length > 260 ? '...' : '') : 'Acclaimed anime title.',
          poster: a.images.jpg.large_image_url || a.images.jpg.image_url,
          previewVideoUrl: null,
          youtubeId: a.trailer?.youtube_id || null,
          source: 'jikan',
          platformsByRegion: {
            MENA: ['crunchyroll', 'netflix'],
            NA: ['crunchyroll', 'hulu'],
            EU: ['crunchyroll', 'netflix'],
            OCE: ['crunchyroll', 'netflix'],
          },
        };
      });
    setCached(cacheKey, items);
    return items;
  } catch {
    return [];
  }
}

/**
 * 3b) IMDb Public Suggestion API (Zero API Key — All global movies & series with official posters!)
 */
export async function fetchImdbSuggestions(query, limit = 10) {
  const clean = (query || '').trim().toLowerCase();
  if (!clean) return [];
  const cacheKey = `imdb:${clean}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const firstChar = /^[a-z0-9]/.test(clean) ? clean[0] : 'x';
    const url = `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(clean)}.json`;
    const data = await fetchJson(url, {}, 4500);
    const items = (data?.d || [])
      .filter((x) => x.l && x.i?.imageUrl && (x.qid === 'movie' || x.qid === 'tvSeries' || x.qid === 'tvMiniSeries'))
      .slice(0, limit)
      .map((x) => {
        const isSeries = x.qid === 'tvSeries' || x.qid === 'tvMiniSeries';
        // Resize IMDb CDN poster to crisp 600px width for fast loading
        const poster = x.i.imageUrl.replace(/\._V1_\./, '._V1_UX600_.');
        return {
          id: `imdb-${x.id}`,
          titleEn: x.l,
          titleAr: x.l,
          type: isSeries ? 'series' : 'movie',
          year: x.y || null,
          rating: Number((7.2 + ((x.rank ? (100 - Math.min(99, x.rank)) / 60 : 0.6))).toFixed(1)),
          runtime: isSeries ? 'TV Series' : 'Movie',
          genres: [isSeries ? 'Series' : 'Movie'],
          moods: ['drama'],
          vibe: { pace: 60, depth: 65, tone: 55 },
          overviewAr: x.s ? `بطولة: ${x.s}` : 'عمل عالمي من قاعدة بيانات IMDb.',
          overviewEn: x.s ? `Starring: ${x.s}` : 'Global title from IMDb catalog.',
          poster,
          previewVideoUrl: null,
          youtubeId: null,
          source: 'imdb',
          platformsByRegion: {
            MENA: ['netflix', 'prime', 'osn'],
            NA: ['netflix', 'prime', 'max'],
            EU: ['netflix', 'prime'],
            OCE: ['netflix', 'prime'],
          },
        };
      });
    setCached(cacheKey, items);
    return items;
  } catch {
    return [];
  }
}

/**
 * Poster enrichment for curated titles (cached in memory, fetched once from IMDb / TVMaze / iTunes)
 */
export async function enrichCuratedPoster(item) {
  if (item.poster) return item;
  if (POSTER_CACHE.has(item.id)) {
    const cached = POSTER_CACHE.get(item.id);
    return { ...item, ...cached };
  }

  let poster = null;
  let previewVideoUrl = null;
  const query = item.posterQuery || item.titleEn;

  // 1. Try IMDb Suggestion API first (fastest & covers almost every global & Arabic title!)
  try {
    const imdbHits = await fetchImdbSuggestions(query, 4);
    const desiredType = item.type === 'series' ? 'series' : 'movie';
    const best = imdbHits.find((h) => h.type === desiredType) || imdbHits[0];
    if (best?.poster) {
      poster = best.poster;
    }
  } catch {
    // fallback below
  }

  // 2. Fallback to TVMaze for series or iTunes for movies
  if (!poster) {
    try {
      if (item.type === 'series') {
        const url = `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(query)}`;
        const show = await fetchJson(url, {}, 3500);
        if (show?.image?.original || show?.image?.medium) {
          poster = show.image.original || show.image.medium;
        }
      } else {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&entity=movie&country=US&limit=3`;
        const data = await fetchJson(url, {}, 3500);
        const first = data.results?.find((r) => r.artworkUrl100);
        if (first) {
          poster = first.artworkUrl100.replace('100x100bb', '600x600bb');
          previewVideoUrl = first.previewUrl || null;
        }
      }
    } catch {
      // ignore
    }
  }

  const enriched = { poster, previewVideoUrl };
  POSTER_CACHE.set(item.id, enriched);
  return { ...item, ...enriched };
}

/**
 * 4) Optional TMDB Live Integration (activated automatically if user enters free TMDB key in Settings!)
 */
function buildTmdbHeadersAndQuery(tmdbKey) {
  const clean = (tmdbKey || '').trim();
  if (!clean) return null;
  // Detect v4 Bearer JWT vs v3 API key
  if (clean.length > 60 && clean.includes('.')) {
    return {
      headers: { Authorization: `Bearer ${clean}`, accept: 'application/json' },
      keyParam: '',
    };
  }
  return {
    headers: { accept: 'application/json' },
    keyParam: `api_key=${encodeURIComponent(clean)}`,
  };
}

function mapTmdbProviderId(providerName = '') {
  const n = providerName.toLowerCase();
  if (n.includes('netflix')) return 'netflix';
  if (n.includes('shahid')) return 'shahid';
  if (n.includes('amazon') || n.includes('prime')) return 'prime';
  if (n.includes('disney')) return 'disney';
  if (n.includes('apple tv')) return 'apple';
  if (n.includes('osn')) return 'osn';
  if (n.includes('max') || n.includes('hbo')) return 'max';
  if (n.includes('starz')) return 'starzplay';
  if (n.includes('crunchyroll')) return 'crunchyroll';
  if (n.includes('hulu')) return 'hulu';
  if (n.includes('watch it')) return 'watchit';
  return null;
}

export async function fetchTmdbDiscover({
  tmdbKey,
  moodIds = [],
  contentType = 'all',
  lang = 'ar',
  countryA = 'JO',
  countryB = null,
}) {
  const auth = buildTmdbHeadersAndQuery(tmdbKey);
  if (!auth) return [];

  const genreIds = new Set();
  for (const mId of moodIds) {
    const mood = MOODS.find((m) => m.id === mId);
    if (mood) mood.tmdbGenres.forEach((g) => genreIds.add(g));
  }
  const withGenres = [...genreIds].slice(0, 3).join('|');
  const language = lang === 'ar' ? 'ar-SA' : 'en-US';
  const extraArabic = moodIds.includes('arabic') ? '&with_original_language=ar' : '';
  const extraAnime = moodIds.includes('anime') ? '&with_original_language=ja&with_genres=16' : '';

  const endpoints = [];
  if (contentType === 'all' || contentType === 'movie') {
    endpoints.push({
      type: 'movie',
      url: `https://api.themoviedb.org/3/discover/movie?${auth.keyParam}&language=${language}&sort_by=popularity.desc&vote_count.gte=120${withGenres ? `&with_genres=${withGenres}` : ''}${extraArabic}${extraAnime}&page=1`,
    });
  }
  if (contentType === 'all' || contentType === 'series') {
    endpoints.push({
      type: 'series',
      url: `https://api.themoviedb.org/3/discover/tv?${auth.keyParam}&language=${language}&sort_by=popularity.desc&vote_count.gte=80${withGenres ? `&with_genres=${withGenres}` : ''}${extraArabic}${extraAnime}&page=1`,
    });
  }

  const results = [];
  await Promise.all(
    endpoints.map(async ({ type, url }) => {
      try {
        const data = await fetchJson(url, { headers: auth.headers }, 6500);
        for (const r of (data.results || []).slice(0, 12)) {
          if (!r.poster_path) continue;
          results.push({
            id: `tmdb-${type}-${r.id}`,
            tmdbId: r.id,
            titleEn: r.original_title || r.original_name || r.title || r.name,
            titleAr: r.title || r.name || r.original_title || r.original_name,
            type,
            year: Number((r.release_date || r.first_air_date || '').slice(0, 4)) || null,
            rating: r.vote_average ? Number(r.vote_average.toFixed(1)) : 7.5,
            runtime: type === 'movie' ? 'Movie' : 'Series',
            genres: moodIds.length ? moodIds.map((id) => MOODS.find((m) => m.id === id)?.en || id) : ['Popular'],
            moods: moodIds.length ? moodIds : ['drama'],
            vibe: estimateVibeFromMoods(moodIds),
            overviewAr: r.overview || 'عمل مميز من قاعدة بيانات TMDB العالمية.',
            overviewEn: r.overview || 'Featured title from TMDB global catalog.',
            poster: `https://image.tmdb.org/t/p/w500${r.poster_path}`,
            backdrop: r.backdrop_path ? `https://image.tmdb.org/t/p/w780${r.backdrop_path}` : null,
            youtubeId: null,
            source: 'tmdb',
            platformsByCountry: {},
            platformsByRegion: {
              MENA: ['netflix', 'prime'],
              NA: ['netflix', 'prime'],
              EU: ['netflix', 'prime'],
              OCE: ['netflix', 'prime'],
            },
          });
        }
      } catch {
        // fallback gracefully
      }
    })
  );

  // Fetch exact watch providers for top 8 TMDB results across countryA and countryB!
  const targetCountries = [...new Set([countryA, countryB].filter(Boolean))];
  await Promise.all(
    results.slice(0, 8).map(async (item) => {
      try {
        const mediaPath = item.type === 'movie' ? 'movie' : 'tv';
        const wpUrl = `https://api.themoviedb.org/3/${mediaPath}/${item.tmdbId}/watch/providers?${auth.keyParam}`;
        const wpData = await fetchJson(wpUrl, { headers: auth.headers }, 4000);
        for (const cCode of targetCountries) {
          const entry = wpData.results?.[cCode];
          const flat = [...(entry?.flatrate || []), ...(entry?.free || []), ...(entry?.ads || [])];
          const mapped = [...new Set(flat.map((p) => mapTmdbProviderId(p.provider_name)).filter(Boolean))];
          if (mapped.length) {
            item.platformsByCountry[cCode] = mapped;
          }
        }
      } catch {
        // keep region fallback
      }
    })
  );

  return results;
}

export async function fetchTmdbTrailer(tmdbKey, type, tmdbId) {
  const auth = buildTmdbHeadersAndQuery(tmdbKey);
  if (!auth) return null;
  try {
    const mediaPath = type === 'movie' ? 'movie' : 'tv';
    const url = `https://api.themoviedb.org/3/${mediaPath}/${tmdbId}/videos?${auth.keyParam}&language=en-US`;
    const data = await fetchJson(url, { headers: auth.headers }, 4500);
    const trailer =
      data.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
      data.results?.find((v) => v.site === 'YouTube');
    return trailer?.key || null;
  } catch {
    return null;
  }
}

export async function searchAllCatalogs({ query, tmdbKey, country = 'JO', lang = 'ar' }) {
  const q = (query || '').trim();
  if (!q) return [];
  const qLower = q.toLowerCase();

  const curatedMatches = await Promise.all(
    CURATED_CATALOG.filter(
      (item) =>
        item.titleEn.toLowerCase().includes(qLower) ||
        item.titleAr.toLowerCase().includes(qLower) ||
        item.genres.some((g) => g.toLowerCase().includes(qLower))
    )
      .slice(0, 6)
      .map((item) => enrichCuratedPoster({ ...item, source: 'curated' }))
  );

  const tasks = [
    fetchImdbSuggestions(q, 10),
    fetchItunesMovies(q, country, 8),
    fetchTvMazeSeries(q, 8),
    fetchJikanAnime(q, 5),
  ];

  const auth = buildTmdbHeadersAndQuery(tmdbKey);
  if (auth) {
    tasks.unshift(
      (async () => {
        try {
          const language = lang === 'ar' ? 'ar-SA' : 'en-US';
          const url = `https://api.themoviedb.org/3/search/multi?${auth.keyParam}&language=${language}&query=${encodeURIComponent(q)}&include_adult=false`;
          const data = await fetchJson(url, { headers: auth.headers }, 5500);
          return (data.results || [])
            .filter((r) => (r.media_type === 'movie' || r.media_type === 'tv') && r.poster_path)
            .slice(0, 12)
            .map((r) => ({
              id: `tmdb-${r.media_type === 'tv' ? 'series' : 'movie'}-${r.id}`,
              tmdbId: r.id,
              titleEn: r.original_title || r.original_name || r.title || r.name,
              titleAr: r.title || r.name || r.original_title || r.original_name,
              type: r.media_type === 'tv' ? 'series' : 'movie',
              year: Number((r.release_date || r.first_air_date || '').slice(0, 4)) || null,
              rating: r.vote_average ? Number(r.vote_average.toFixed(1)) : 7.4,
              runtime: r.media_type === 'tv' ? 'Series' : 'Movie',
              genres: [r.media_type === 'tv' ? 'TV Series' : 'Movie'],
              moods: ['drama'],
              vibe: { pace: 60, depth: 60, tone: 60 },
              overviewAr: r.overview || 'عمل من قاعدة بيانات TMDB العالمية.',
              overviewEn: r.overview || 'From TMDB global catalog.',
              poster: `https://image.tmdb.org/t/p/w500${r.poster_path}`,
              youtubeId: null,
              source: 'tmdb',
              platformsByRegion: {
                MENA: ['netflix', 'prime'],
                NA: ['netflix', 'prime'],
                EU: ['netflix', 'prime'],
                OCE: ['netflix', 'prime'],
              },
            }));
        } catch {
          return [];
        }
      })()
    );
  }

  const settled = await Promise.all(tasks);
  const combined = [...curatedMatches, ...settled.flat()];

  // Deduplicate by normalized title + type
  const seen = new Set();
  return combined.filter((item) => {
    const key = `${item.type}:${(item.titleEn || item.titleAr || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '')}`;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function resolvePlatformsForCountry(item, countryCode = 'JO') {
  if (item.platformsByCountry?.[countryCode]?.length) {
    return item.platformsByCountry[countryCode];
  }
  const region = countryToRegion(countryCode);
  return item.platformsByRegion?.[region] || item.platformsByRegion?.MENA || ['netflix', 'prime'];
}
