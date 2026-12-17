const TMDB_STORAGE_KEY = 'sahra_tmdb_key';

export function getStoredTmdbKey() {
  try {
    return localStorage.getItem(TMDB_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveStoredTmdbKey(val) {
  try {
    const clean = (val || '').trim();
    if (clean) localStorage.setItem(TMDB_STORAGE_KEY, clean);
    else localStorage.removeItem(TMDB_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const key = getStoredTmdbKey();
  if (key) headers['x-tmdb-key'] = key;
  return headers;
}

export async function fetchRecommendations(payload) {
  const res = await fetch('/api/catalog/recommend', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to fetch recommendations');
  return res.json();
}

export async function searchCatalog({ query, country = 'JO', countryB = null, lang = 'ar' }) {
  const params = new URLSearchParams({ q: query, country, lang });
  if (countryB) params.set('countryB', countryB);
  const res = await fetch(`/api/catalog/search?${params.toString()}`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error('Search failed');
  return res.json();
}

export async function fetchTmdbTrailerKey(type, tmdbId) {
  const res = await fetch(`/api/catalog/trailer?type=${encodeURIComponent(type)}&tmdbId=${encodeURIComponent(tmdbId)}`, {
    headers: authHeaders(),
  });
  if (!res.ok) return { youtubeId: null };
  return res.json();
}

export async function createDuoRoom({ personA, contentType }) {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ personA, contentType }),
  });
  if (!res.ok) throw new Error('Could not create room');
  return res.json();
}

export async function fetchDuoRoom(code) {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
  if (!res.ok) return null;
  return res.json();
}

export async function joinDuoRoom(code, { personB, fallbackPersonA, contentType, lang }) {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ personB, fallbackPersonA, contentType, lang }),
  });
  if (!res.ok) throw new Error('Could not join room');
  return res.json();
}

export async function recordDuoSwipe(code, { role, itemId, decision }) {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/swipe`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ role, itemId, decision }),
  });
  if (!res.ok) throw new Error('Swipe failed');
  return res.json();
}

export async function refreshDuoRoom(code, { contentType, lang }) {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/refresh`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ contentType, lang }),
  });
  if (!res.ok) throw new Error('Refresh failed');
  return res.json();
}

export function subscribeToDuoRoom(code, { onRoomUpdate, onMatchFound }) {
  const es = new EventSource(`/api/rooms/${encodeURIComponent(code)}/events`);
  es.addEventListener('room_updated', (ev) => {
    try {
      const data = JSON.parse(ev.data);
      const room = data.room || data;
      onRoomUpdate?.(room);
    } catch {
      // ignore parse errors
    }
  });
  es.addEventListener('match_found', (ev) => {
    try {
      const data = JSON.parse(ev.data);
      if (data.room) onRoomUpdate?.(data.room);
      if (data.newMatch) onMatchFound?.(data.newMatch);
    } catch {
      // ignore parse errors
    }
  });
  return () => es.close();
}

// UTF-8 safe Base64 URL encoding so invite links carry Person A's mood as instant fallback!
export function encodeSharePayload(obj) {
  try {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function decodeSharePayload(encoded) {
  try {
    if (!encoded) return null;
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 ? '='.repeat(4 - (base64.length % 4)) : '';
    const binary = atob(base64 + pad);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function buildInviteUrl(roomCode, personA, contentType) {
  const payload = encodeSharePayload({ personA, contentType });
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('room', roomCode);
  if (payload) url.searchParams.set('p', payload);
  return url.toString();
}
