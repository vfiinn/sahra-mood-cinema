const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const rooms = new Map();
const subscribers = new Map(); // code -> Set<res>

function generateCode() {
  let part = '';
  for (let i = 0; i < 4; i++) {
    part += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return `SH-${part}`;
}

export function normalizeCode(code = '') {
  return String(code).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

function cleanupExpiredRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (now - room.updatedAt > ROOM_TTL_MS) {
      rooms.delete(code);
      subscribers.delete(code);
    }
  }
}

export function createRoom({ personA, contentType = 'all' }) {
  cleanupExpiredRooms();
  let code = generateCode();
  while (rooms.has(code)) {
    code = generateCode();
  }
  const now = Date.now();
  const room = {
    code,
    createdAt: now,
    updatedAt: now,
    contentType,
    status: 'waiting',
    personA,
    personB: null,
    deck: null,
    swipes: { A: {}, B: {} },
    matches: [],
  };
  rooms.set(code, room);
  return room;
}

export function getRoom(code) {
  const norm = normalizeCode(code);
  return rooms.get(norm) || null;
}

export function joinRoom(code, { personB, deck, contentType }) {
  const norm = normalizeCode(code);
  const room = rooms.get(norm);
  if (!room) return null;
  room.personB = personB;
  if (contentType) room.contentType = contentType;
  room.deck = deck;
  room.status = 'ready';
  room.swipes = { A: {}, B: {} };
  room.matches = [];
  room.updatedAt = Date.now();
  broadcastRoom(norm, 'room_updated', room);
  return room;
}

export function ensureRoomFromStatelessPayload({ code, personA, personB, contentType, deck }) {
  const norm = normalizeCode(code) || generateCode();
  let room = rooms.get(norm);
  const now = Date.now();
  if (!room) {
    room = {
      code: norm,
      createdAt: now,
      updatedAt: now,
      contentType: contentType || 'all',
      status: personB ? 'ready' : 'waiting',
      personA,
      personB: personB || null,
      deck: deck || null,
      swipes: { A: {}, B: {} },
      matches: [],
    };
    rooms.set(norm, room);
  } else if (personB) {
    room.personB = personB;
    room.deck = deck || room.deck;
    room.status = 'ready';
    room.updatedAt = now;
  }
  broadcastRoom(norm, 'room_updated', room);
  return room;
}

export function recordSwipe(code, { role, itemId, decision }) {
  const norm = normalizeCode(code);
  const room = rooms.get(norm);
  if (!room) return null;
  const side = role === 'B' ? 'B' : 'A';
  const other = side === 'A' ? 'B' : 'A';

  room.swipes[side][itemId] = decision;
  room.updatedAt = Date.now();

  const isPositive = (d) => d === 'like' || d === 'superlike';
  let newMatch = null;
  if (isPositive(decision) && isPositive(room.swipes[other][itemId])) {
    if (!room.matches.includes(itemId)) {
      room.matches.push(itemId);
      newMatch = room.deck?.items?.find((x) => x.id === itemId) || { id: itemId };
    }
  }

  broadcastRoom(norm, newMatch ? 'match_found' : 'room_updated', {
    room,
    newMatch,
  });

  return { room, newMatch };
}

export function updateRoomDeck(code, deck) {
  const norm = normalizeCode(code);
  const room = rooms.get(norm);
  if (!room) return null;
  room.deck = deck;
  room.swipes = { A: {}, B: {} };
  room.matches = [];
  room.updatedAt = Date.now();
  broadcastRoom(norm, 'room_updated', room);
  return room;
}

export function subscribeToRoom(code, res) {
  const norm = normalizeCode(code);
  if (!subscribers.has(norm)) {
    subscribers.set(norm, new Set());
  }
  subscribers.get(norm).add(res);

  return () => {
    const set = subscribers.get(norm);
    if (set) {
      set.delete(res);
      if (set.size === 0) subscribers.delete(norm);
    }
  };
}

function broadcastRoom(code, eventName, payload) {
  const set = subscribers.get(code);
  if (!set || set.size === 0) return;
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(serialized);
    } catch {
      set.delete(res);
    }
  }
}
