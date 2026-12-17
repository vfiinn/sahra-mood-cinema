import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { generateRecommendations } from './services/moodEngine.js';
import { fetchTmdbTrailer, searchAllCatalogs, resolvePlatformsForCountry } from './services/externalCatalog.js';
import {
  createRoom,
  ensureRoomFromStatelessPayload,
  getRoom,
  joinRoom,
  normalizeCode,
  recordSwipe,
  subscribeToRoom,
  updateRoomDeck,
} from './services/roomStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distPath = path.resolve(__dirname, '..', 'dist');

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'sahra-mood-cinema', timestamp: Date.now() });
});

// Solo or Duo recommendations
app.post('/api/catalog/recommend', async (req, res) => {
  try {
    const tmdbKey = req.headers['x-tmdb-key'] || req.body?.tmdbKey || '';
    const { mode = 'solo', personA, personB = null, contentType = 'all', lang = 'ar', limit = 24 } = req.body || {};

    const result = await generateRecommendations({
      mode,
      personA,
      personB,
      contentType,
      tmdbKey: String(tmdbKey),
      lang,
      limit,
    });
    res.json(result);
  } catch (err) {
    console.error('Recommend error:', err);
    res.status(500).json({ error: 'Failed to generate recommendations' });
  }
});

// Universal Search across iTunes + TVMaze + Jikan (+ TMDB if key set)
app.get('/api/catalog/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const country = String(req.query.country || 'JO');
    const countryB = req.query.countryB ? String(req.query.countryB) : null;
    const lang = String(req.query.lang || 'ar');
    const tmdbKey = String(req.headers['x-tmdb-key'] || '');

    if (!q) return res.json({ items: [] });

    const raw = await searchAllCatalogs({ query: q, tmdbKey, country, lang });
    const items = raw.map((item) => {
      const platformsA = resolvePlatformsForCountry(item, country);
      const platformsB = countryB ? resolvePlatformsForCountry(item, countryB) : [];
      const sharedPlatforms = countryB ? platformsA.filter((p) => platformsB.includes(p)) : platformsA;
      return {
        ...item,
        platformsA,
        platformsB,
        sharedPlatforms,
      };
    });

    res.json({ items });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Search failed' });
  }
});

// Resolve TMDB trailer ID on demand
app.get('/api/catalog/trailer', async (req, res) => {
  try {
    const tmdbKey = String(req.headers['x-tmdb-key'] || '');
    const type = String(req.query.type || 'movie');
    const tmdbId = String(req.query.tmdbId || '');
    if (!tmdbKey || !tmdbId) {
      return res.json({ youtubeId: null });
    }
    const youtubeId = await fetchTmdbTrailer(tmdbKey, type, tmdbId);
    res.json({ youtubeId });
  } catch {
    res.json({ youtubeId: null });
  }
});

// ===== LIVE DUO ROOMS =====

// Create a Duo Room (Person A)
app.post('/api/rooms', (req, res) => {
  try {
    const { personA, contentType = 'all' } = req.body || {};
    if (!personA || !Array.isArray(personA.moods) || personA.moods.length === 0) {
      return res.status(400).json({ error: 'personA with moods is required' });
    }
    const room = createRoom({ personA, contentType });
    res.status(201).json({ room });
  } catch (err) {
    console.error('Create room error:', err);
    res.status(500).json({ error: 'Could not create room' });
  }
});

// Get room state
app.get('/api/rooms/:code', (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  res.json({ room });
});

// Join a Duo Room (Person B) — automatically computes shared blended deck!
app.post('/api/rooms/:code/join', async (req, res) => {
  try {
    const code = normalizeCode(req.params.code);
    const tmdbKey = String(req.headers['x-tmdb-key'] || '');
    const { personB, fallbackPersonA = null, contentType = 'all', lang = 'ar' } = req.body || {};

    if (!personB || !Array.isArray(personB.moods) || personB.moods.length === 0) {
      return res.status(400).json({ error: 'personB with moods is required' });
    }

    let existing = getRoom(code);
    if (!existing && fallbackPersonA) {
      // Seamless recovery from stateless shared URL even if server restarted!
      existing = ensureRoomFromStatelessPayload({
        code,
        personA: fallbackPersonA,
        contentType,
      });
    }
    if (!existing) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const effectiveContentType = existing.contentType || contentType || 'all';
    const deck = await generateRecommendations({
      mode: 'duo',
      personA: existing.personA,
      personB,
      contentType: effectiveContentType,
      tmdbKey,
      lang,
      limit: 24,
    });

    const room = joinRoom(code, { personB, deck, contentType: effectiveContentType });
    res.json({ room });
  } catch (err) {
    console.error('Join room error:', err);
    res.status(500).json({ error: 'Could not join room' });
  }
});

// Record swipe (like / pass / superlike) & detect real-time mutual matches
app.post('/api/rooms/:code/swipe', (req, res) => {
  try {
    const { role, itemId, decision } = req.body || {};
    if (!itemId || !decision) {
      return res.status(400).json({ error: 'itemId and decision required' });
    }
    const result = recordSwipe(req.params.code, { role, itemId, decision });
    if (!result) {
      return res.status(404).json({ error: 'Room not found' });
    }
    res.json(result);
  } catch (err) {
    console.error('Swipe error:', err);
    res.status(500).json({ error: 'Could not record swipe' });
  }
});

// Refresh deck for an existing Duo room
app.post('/api/rooms/:code/refresh', async (req, res) => {
  try {
    const code = normalizeCode(req.params.code);
    const existing = getRoom(code);
    if (!existing || !existing.personB) {
      return res.status(404).json({ error: 'Ready room not found' });
    }
    const tmdbKey = String(req.headers['x-tmdb-key'] || '');
    const { contentType = existing.contentType, lang = 'ar' } = req.body || {};
    const deck = await generateRecommendations({
      mode: 'duo',
      personA: existing.personA,
      personB: existing.personB,
      contentType,
      tmdbKey,
      lang,
      limit: 24,
    });
    const room = updateRoomDeck(code, deck);
    res.json({ room });
  } catch (err) {
    console.error('Refresh room error:', err);
    res.status(500).json({ error: 'Could not refresh room' });
  }
});

// Real-time Server-Sent Events (SSE) stream for live room sync!
app.get('/api/rooms/:code/events', (req, res) => {
  const code = normalizeCode(req.params.code);
  const room = getRoom(code);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  if (room) {
    res.write(`event: room_updated\ndata: ${JSON.stringify(room)}\n\n`);
  }

  const unsubscribe = subscribeToRoom(code, res);
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

// Serve built production frontend if dist exists
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🎬 Sahra API running at http://0.0.0.0:${PORT}`);
});
