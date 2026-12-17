import { MOODS, getFusionRecipe } from '../../shared/constants.js';
import { CURATED_CATALOG } from '../data/curatedCatalog.js';
import {
  enrichCuratedPoster,
  fetchItunesMovies,
  fetchJikanAnime,
  fetchTmdbDiscover,
  fetchTvMazeSeries,
  resolvePlatformsForCountry,
} from './externalCatalog.js';

function normalizeTitle(str = '') {
  return str
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '')
    .trim();
}

function vibeSimilarity(itemVibe, targetVibe) {
  if (!itemVibe || !targetVibe) return 0.7;
  const dPace = Math.abs((itemVibe.pace ?? 55) - (targetVibe.pace ?? 55));
  const dDepth = Math.abs((itemVibe.depth ?? 55) - (targetVibe.depth ?? 55));
  const dTone = Math.abs((itemVibe.tone ?? 55) - (targetVibe.tone ?? 55));
  const avgDist = (dPace + dDepth + dTone) / 3;
  return Math.max(0, 1 - avgDist / 100);
}

function computeDuoCompatibility(moodsA = [], moodsB = [], vibeA, vibeB) {
  const setA = new Set(moodsA);
  const setB = new Set(moodsB);
  const overlap = moodsA.filter((m) => setB.has(m)).length;
  const union = new Set([...moodsA, ...moodsB]).size || 1;
  const moodSim = overlap / union;
  const vibeSim = vibeSimilarity(vibeA, vibeB);
  // Keep score fun and encouraging (58% - 99%)
  return Math.min(99, Math.max(58, Math.round(58 + moodSim * 24 + vibeSim * 18)));
}

function pickLiveSearchTerms(moodIds = []) {
  const terms = [];
  for (const id of moodIds.slice(0, 3)) {
    const mood = MOODS.find((m) => m.id === id);
    if (mood?.itunesTerms?.length) {
      terms.push(mood.itunesTerms[0]);
      if (mood.itunesTerms[1]) terms.push(mood.itunesTerms[1]);
    }
  }
  return [...new Set(terms)].slice(0, 3);
}

function pickTvMazeTerms(moodIds = []) {
  const map = {
    comedy: 'comedy',
    action: 'action',
    mystery: 'detective',
    drama: 'drama',
    romance: 'love',
    horror: 'horror',
    scifi: 'space',
    comfort: 'friends',
    inspiring: 'crown',
    latenight: 'crime',
    anime: 'anime',
    arabic: 'habibi',
  };
  const terms = moodIds.map((m) => map[m]).filter(Boolean);
  return [...new Set(terms)].slice(0, 2);
}

export async function generateRecommendations({
  mode = 'solo',
  personA,
  personB = null,
  contentType = 'all',
  tmdbKey = '',
  lang = 'ar',
  limit = 24,
}) {
  const moodsA = personA?.moods?.length ? personA.moods : ['comedy'];
  const moodsB = mode === 'duo' && personB?.moods?.length ? personB.moods : [];
  const allMoods = [...new Set([...moodsA, ...moodsB])];

  const countryA = personA?.country || 'JO';
  const countryB = mode === 'duo' ? personB?.country || 'SA' : null;

  const vibeA = personA?.vibe || { pace: 60, depth: 55, tone: 65 };
  const vibeB = mode === 'duo' ? personB?.vibe || { pace: 60, depth: 55, tone: 65 } : null;

  const targetVibe =
    mode === 'duo' && vibeB
      ? {
          pace: Math.round((vibeA.pace + vibeB.pace) / 2),
          depth: Math.round((vibeA.depth + vibeB.depth) / 2),
          tone: Math.round((vibeA.tone + vibeB.tone) / 2),
        }
      : vibeA;

  // 1. Gather candidates from Curated + Live Public APIs (+ TMDB if configured)
  const movieTerms = pickLiveSearchTerms(allMoods);
  const tvTerms = pickTvMazeTerms(allMoods);

  const fetchPromises = [];
  if (tmdbKey && tmdbKey.trim()) {
    fetchPromises.push(
      fetchTmdbDiscover({
        tmdbKey,
        moodIds: allMoods,
        contentType,
        lang,
        countryA,
        countryB,
      })
    );
  }
  if (contentType === 'all' || contentType === 'movie') {
    for (const term of movieTerms.slice(0, 2)) {
      fetchPromises.push(fetchItunesMovies(term, countryA, 8));
    }
  }
  if (contentType === 'all' || contentType === 'series') {
    for (const term of tvTerms.slice(0, 2)) {
      fetchPromises.push(fetchTvMazeSeries(term, 8));
    }
  }
  if (allMoods.includes('anime')) {
    fetchPromises.push(fetchJikanAnime('', 8));
  }

  const externalBatches = await Promise.all(fetchPromises);
  const externalItems = externalBatches.flat();

  // Filter curated items by contentType
  const curatedCandidates = CURATED_CATALOG.filter((item) => {
    if (contentType === 'movie' && item.type !== 'movie') return false;
    if (contentType === 'series' && item.type !== 'series') return false;
    return true;
  }).map((item) => ({ ...item, source: 'curated' }));

  const filteredExternal = externalItems.filter((item) => {
    if (contentType === 'movie' && item.type !== 'movie') return false;
    if (contentType === 'series' && item.type !== 'series') return false;
    return true;
  });

  // Deduplicate — prefer curated (has Arabic synopsis + YouTube trailer + accurate regional platforms) or TMDB
  const seen = new Map();
  for (const item of [...curatedCandidates, ...filteredExternal]) {
    const key = `${item.type}:${normalizeTitle(item.titleEn || item.titleAr)}`;
    if (!key || seen.has(key)) continue;
    seen.set(key, item);
  }

  const allCandidates = [...seen.values()];

  // 2. Score every candidate
  const scored = allCandidates.map((item) => {
    const itemMoods = new Set(item.moods || []);
    const hitsA = moodsA.filter((m) => itemMoods.has(m));
    const hitsB = mode === 'duo' ? moodsB.filter((m) => itemMoods.has(m)) : [];

    let score = 0;
    if (mode === 'duo') {
      const aRatio = hitsA.length / Math.max(1, moodsA.length);
      const bRatio = hitsB.length / Math.max(1, moodsB.length);
      // Strong bridge bonus if title satisfies BOTH people!
      const bridgeBonus = hitsA.length > 0 && hitsB.length > 0 ? 34 : 0;
      score += aRatio * 28 + bRatio * 28 + bridgeBonus;
    } else {
      const aRatio = hitsA.length / Math.max(1, moodsA.length);
      score += aRatio * 58;
    }

    const vSim = vibeSimilarity(item.vibe, targetVibe);
    score += vSim * 20;

    // Rating quality boost
    score += ((item.rating || 7.2) - 6.0) * 3.5;

    // Rich metadata boost (curated & TMDB have cleaner Arabic info & trailers)
    if (item.source === 'curated') score += 9;
    if (item.source === 'tmdb') score += 11;

    // Streaming platform overlap across both regions!
    const platformsA = resolvePlatformsForCountry(item, countryA);
    const platformsB = countryB ? resolvePlatformsForCountry(item, countryB) : [];
    const sharedPlatforms = countryB ? platformsA.filter((p) => platformsB.includes(p)) : platformsA;

    if (mode === 'duo' && sharedPlatforms.length > 0) {
      score += 8;
    }

    // Build personalized match reason
    const moodNamesAr = (ids) =>
      ids
        .map((id) => MOODS.find((m) => m.id === id)?.ar)
        .filter(Boolean)
        .slice(0, 2)
        .join(' + ');
    const moodNamesEn = (ids) =>
      ids
        .map((id) => MOODS.find((m) => m.id === id)?.en)
        .filter(Boolean)
        .slice(0, 2)
        .join(' + ');

    let matchReasonAr = '';
    let matchReasonEn = '';

    if (mode === 'duo') {
      if (hitsA.length && hitsB.length) {
        matchReasonAr = `يجمع بين ذوق ${personA.name || 'الأول'} (${moodNamesAr(hitsA)}) وذوق ${personB?.name || 'الثاني'} (${moodNamesAr(hitsB)})`;
        matchReasonEn = `Bridges ${personA.name || 'Person 1'} (${moodNamesEn(hitsA)}) & ${personB?.name || 'Person 2'} (${moodNamesEn(hitsB)})`;
      } else if (hitsA.length) {
        matchReasonAr = `قريب لمزاج ${personA.name || 'الأول'} مع إيقاع يناسب الطرفين`;
        matchReasonEn = `Matches ${personA.name || 'Person 1'}'s vibe with balanced pacing for both`;
      } else if (hitsB.length) {
        matchReasonAr = `قريب لمزاج ${personB?.name || 'الثاني'} مع جو ممتع للطرفين`;
        matchReasonEn = `Matches ${personB?.name || 'Person 2'}'s vibe with broad appeal for both`;
      } else {
        matchReasonAr = 'اختيار متوازن يناسب جو سهرتكم المشتركة';
        matchReasonEn = 'Balanced wild-card pick tuned to your combined vibe';
      }
    } else {
      matchReasonAr = hitsA.length
        ? `مثالي لمزاجك: ${moodNamesAr(hitsA)}`
        : 'مقترح متوافق مع إيقاع ومزاج سهرتك';
      matchReasonEn = hitsA.length
        ? `Tailored to your mood: ${moodNamesEn(hitsA)}`
        : 'Tuned to your pace & tone sliders';
    }

    const matchPercent = Math.min(99, Math.max(64, Math.round(score)));

    return {
      ...item,
      score,
      matchPercent,
      platformsA,
      platformsB,
      sharedPlatforms,
      matchReasonAr,
      matchReasonEn,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, limit);

  // 3. Enrich posters for curated items in parallel (cached after first fetch!)
  const enriched = await Promise.all(
    top.map((item) => (item.source === 'curated' && !item.poster ? enrichCuratedPoster(item) : item))
  );

  const fusion = mode === 'duo' ? getFusionRecipe(moodsA, moodsB) : null;
  const compatibility =
    mode === 'duo' ? computeDuoCompatibility(moodsA, moodsB, vibeA, vibeB) : null;

  return {
    mode,
    fusion,
    compatibility,
    targetVibe,
    sourcesUsed: [...new Set(enriched.map((x) => x.source))],
    tmdbActive: Boolean(tmdbKey && tmdbKey.trim()),
    items: enriched,
  };
}
