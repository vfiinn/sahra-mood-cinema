import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  HeartHandshake,
  LayoutGrid,
  Layers,
  MessageCircle,
  RotateCcw,
  Search,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { COUNTRIES, MOODS } from '../shared/constants.js';
import { TRANSLATIONS } from './i18n.js';
import {
  buildInviteUrl,
  createDuoRoom,
  decodeSharePayload,
  fetchDuoRoom,
  fetchRecommendations,
  getStoredTmdbKey,
  joinDuoRoom,
  recordDuoSwipe,
  refreshDuoRoom,
  searchCatalog,
  subscribeToDuoRoom,
} from './utils/api.js';
import Navbar from './components/Navbar.jsx';
import MoodPicker from './components/MoodPicker.jsx';
import SwipeDeck from './components/SwipeDeck.jsx';
import MediaCard from './components/MediaCard.jsx';
import TrailerModal from './components/TrailerModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import MatchModal from './components/MatchModal.jsx';

const DEFAULT_PROFILE_A = {
  name: '',
  country: 'JO',
  moods: ['comedy', 'mystery'],
  vibe: { pace: 65, depth: 55, tone: 70 },
};

const DEFAULT_PROFILE_B = {
  name: '',
  country: 'SA',
  moods: ['action', 'romance'],
  vibe: { pace: 70, depth: 60, tone: 65 },
};

function getCountryInfo(code) {
  return COUNTRIES.find((c) => c.code === code) || COUNTRIES[0];
}

export default function App() {
  const [lang, setLang] = useState('ar');
  const t = TRANSLATIONS[lang];

  const [activeTab, setActiveTab] = useState('duo'); // 'solo' | 'duo' | 'explore'
  const [tmdbActive, setTmdbActive] = useState(() => Boolean(getStoredTmdbKey()));
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Trailer modal state
  const [trailerContext, setTrailerContext] = useState(null);

  // ===== SOLO STATE =====
  const [soloProfile, setSoloProfile] = useState(DEFAULT_PROFILE_A);
  const [soloContentType, setSoloContentType] = useState('all');
  const [soloResults, setSoloResults] = useState(null);
  const [soloLoading, setSoloLoading] = useState(false);
  const [soloView, setSoloView] = useState('grid'); // 'grid' | 'swipe'
  const [soloSwipes, setSoloSwipes] = useState({});

  // ===== DUO STATE =====
  const [duoSubTab, setDuoSubTab] = useState('create'); // 'create' | 'join'
  const [duoProfileA, setDuoProfileA] = useState(DEFAULT_PROFILE_A);
  const [duoProfileB, setDuoProfileB] = useState(DEFAULT_PROFILE_B);
  const [duoContentType, setDuoContentType] = useState('all');
  const [duoRoom, setDuoRoom] = useState(null);
  const [duoRole, setDuoRole] = useState('A'); // 'A' | 'B'
  const [duoLoading, setDuoLoading] = useState(false);
  const [duoError, setDuoError] = useState('');
  const [duoView, setDuoView] = useState('swipe'); // 'swipe' | 'grid' | 'matches'
  const [copiedLink, setCopiedLink] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [pendingInvite, setPendingInvite] = useState(null); // { code, personA, contentType }
  const [matchPopupItem, setMatchPopupItem] = useState(null);

  // ===== EXPLORE STATE =====
  const [exploreQuery, setExploreQuery] = useState('');
  const [exploreCountry, setExploreCountry] = useState('JO');
  const [exploreItems, setExploreItems] = useState([]);
  const [exploreLoading, setExploreLoading] = useState(false);
  const [exploreSearched, setExploreSearched] = useState(false);

  // Sync document direction, language & page title
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title =
      lang === 'ar'
        ? 'سَهرة | Sahra — مزاجك ومزاج اللي تحبّه بسهرة وحدة'
        : 'Sahra | Mood Cinema — Blend Two Moods Into One Watch Night';
  }, [lang]);

  // Detect invite URL (?room=SH-XXXX&p=...) on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const payloadParam = params.get('p');
    if (!roomParam) return;

    setActiveTab('duo');
    setDuoSubTab('join');
    setJoinCodeInput(roomParam.toUpperCase());

    const decoded = decodeSharePayload(payloadParam);
    fetchDuoRoom(roomParam).then((data) => {
      if (data?.room) {
        if (data.room.status === 'ready') {
          setDuoRoom(data.room);
          setDuoRole('B');
        } else {
          setPendingInvite({
            code: data.room.code,
            personA: data.room.personA,
            contentType: data.room.contentType || 'all',
          });
          setDuoContentType(data.room.contentType || 'all');
        }
      } else if (decoded?.personA) {
        setPendingInvite({
          code: roomParam.toUpperCase(),
          personA: decoded.personA,
          contentType: decoded.contentType || 'all',
        });
        setDuoContentType(decoded.contentType || 'all');
      } else {
        setDuoError(TRANSLATIONS.ar.roomNotFound);
      }
    });
  }, []);

  // Subscribe to real-time SSE room updates whenever we have an active Duo Room
  useEffect(() => {
    if (!duoRoom?.code) return undefined;
    const unsubscribe = subscribeToDuoRoom(duoRoom.code, {
      onRoomUpdate: (updatedRoom) => {
        setDuoRoom(updatedRoom);
      },
      onMatchFound: (matchedItem) => {
        if (matchedItem) setMatchPopupItem(matchedItem);
      },
    });
    return unsubscribe;
  }, [duoRoom?.code]);

  // ===== SOLO HANDLERS =====
  const handleGenerateSolo = async () => {
    setSoloLoading(true);
    setSoloSwipes({});
    try {
      const data = await fetchRecommendations({
        mode: 'solo',
        personA: soloProfile,
        contentType: soloContentType,
        lang,
        limit: 24,
      });
      setSoloResults(data);
    } catch {
      // handled gracefully
    } finally {
      setSoloLoading(false);
    }
  };

  // ===== DUO HANDLERS =====
  const handleCreateDuoRoom = async () => {
    setDuoError('');
    setDuoLoading(true);
    try {
      const { room } = await createDuoRoom({
        personA: {
          ...duoProfileA,
          name: duoProfileA.name.trim() || (lang === 'ar' ? 'الشخص الأول' : 'Person 1'),
        },
        contentType: duoContentType,
      });
      setDuoRoom(room);
      setDuoRole('A');
      setPendingInvite(null);
    } catch {
      setDuoError(lang === 'ar' ? 'تعذر إنشاء الغرفة — تأكد من تشغيل الخادم.' : 'Could not create room.');
    } finally {
      setDuoLoading(false);
    }
  };

  const handleLookupRoomCode = async (e) => {
    e.preventDefault();
    setDuoError('');
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    setDuoLoading(true);
    try {
      const data = await fetchDuoRoom(code);
      if (!data?.room) {
        setDuoError(t.roomNotFound);
        return;
      }
      if (data.room.status === 'ready') {
        setDuoRoom(data.room);
        setDuoRole('B');
      } else {
        setPendingInvite({
          code: data.room.code,
          personA: data.room.personA,
          contentType: data.room.contentType || 'all',
        });
        setDuoContentType(data.room.contentType || 'all');
      }
    } finally {
      setDuoLoading(false);
    }
  };

  const handleJoinAndBlend = async () => {
    if (!pendingInvite) return;
    setDuoError('');
    setDuoLoading(true);
    try {
      const { room } = await joinDuoRoom(pendingInvite.code, {
        personB: {
          ...duoProfileB,
          name: duoProfileB.name.trim() || (lang === 'ar' ? 'الشخص الثاني' : 'Person 2'),
        },
        fallbackPersonA: pendingInvite.personA,
        contentType: pendingInvite.contentType,
        lang,
      });
      setDuoRoom(room);
      setDuoRole('B');
      setPendingInvite(null);
      setDuoView('swipe');
    } catch {
      setDuoError(t.roomNotFound);
    } finally {
      setDuoLoading(false);
    }
  };

  const handleDuoSwipe = async (itemId, decision) => {
    if (!duoRoom?.code) return;
    // Optimistic update
    setDuoRoom((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        swipes: {
          ...prev.swipes,
          [duoRole]: { ...(prev.swipes?.[duoRole] || {}), [itemId]: decision },
        },
      };
    });
    try {
      const res = await recordDuoSwipe(duoRoom.code, {
        role: duoRole,
        itemId,
        decision,
      });
      if (res?.room) setDuoRoom(res.room);
      if (res?.newMatch) setMatchPopupItem(res.newMatch);
    } catch {
      // ignore transient errors
    }
  };

  const handleRefreshDuoDeck = async () => {
    if (!duoRoom?.code) return;
    setDuoLoading(true);
    try {
      const { room } = await refreshDuoRoom(duoRoom.code, {
        contentType: duoRoom.contentType,
        lang,
      });
      setDuoRoom(room);
    } finally {
      setDuoLoading(false);
    }
  };

  const resetDuoFlow = () => {
    setDuoRoom(null);
    setPendingInvite(null);
    setDuoError('');
    setMatchPopupItem(null);
    const url = new URL(window.location.href);
    url.search = '';
    window.history.replaceState({}, '', url.toString());
  };

  // ===== EXPLORE HANDLERS =====
  const handleExploreSearch = async (e) => {
    e?.preventDefault();
    if (!exploreQuery.trim()) return;
    setExploreLoading(true);
    setExploreSearched(true);
    try {
      const data = await searchCatalog({
        query: exploreQuery,
        country: exploreCountry,
        lang,
      });
      setExploreItems(data.items || []);
    } finally {
      setExploreLoading(false);
    }
  };

  const inviteUrl = useMemo(() => {
    if (!duoRoom?.code || !duoRoom?.personA) return '';
    return buildInviteUrl(duoRoom.code, duoRoom.personA, duoRoom.contentType);
  }, [duoRoom?.code, duoRoom?.personA, duoRoom?.contentType]);

  const copyInviteLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // fallback
    }
  };

  const duoMatches = useMemo(() => {
    if (!duoRoom?.matches?.length || !duoRoom?.deck?.items?.length) return [];
    const set = new Set(duoRoom.matches);
    return duoRoom.deck.items.filter((x) => set.has(x.id));
  }, [duoRoom?.matches, duoRoom?.deck?.items]);

  const myDuoSwipes = duoRoom?.swipes?.[duoRole] || {};
  const partnerDuoSwipes = duoRoom?.swipes?.[duoRole === 'A' ? 'B' : 'A'] || {};

  const moodLabelList = (ids = []) =>
    ids
      .map((id) => {
        const m = MOODS.find((x) => x.id === id);
        return m ? `${m.emoji} ${lang === 'ar' ? m.ar : m.en}` : '';
      })
      .filter(Boolean);

  return (
    <>
      <Navbar
        lang={lang}
        setLang={setLang}
        t={t}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        tmdbActive={tmdbActive}
      />

      <main className="container">
        {/* ================= SOLO TAB ================= */}
        {activeTab === 'solo' && (
          <>
            <section className="hero">
              <div className="hero-badge">
                <Sparkles size={15} />
                <span>{t.heroBadge}</span>
              </div>
              <h1>{t.heroTitle}</h1>
              <p>{t.heroDescSolo}</p>
            </section>

            {!soloResults ? (
              <div className="panel">
                <MoodPicker
                  lang={lang}
                  t={t}
                  profile={soloProfile}
                  onChange={setSoloProfile}
                  contentType={soloContentType}
                  onContentTypeChange={setSoloContentType}
                />

                <div className="cta-bar">
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={handleGenerateSolo}
                    disabled={soloLoading}
                  >
                    <Sparkles size={18} />
                    <span>{t.btnGetSolo}</span>
                  </button>
                </div>
              </div>
            ) : null}

            {soloLoading && (
              <div className="loader-box">
                <div className="spinner" />
                <p>{t.loadingRecs}</p>
              </div>
            )}

            {soloResults && !soloLoading && (
              <>
                <div className="results-toolbar">
                  <div className="mode-switch">
                    <button
                      type="button"
                      className={soloView === 'grid' ? 'active' : ''}
                      onClick={() => setSoloView('grid')}
                    >
                      <LayoutGrid size={16} />
                      <span>{t.viewGrid}</span>
                    </button>
                    <button
                      type="button"
                      className={soloView === 'swipe' ? 'active' : ''}
                      onClick={() => setSoloView('swipe')}
                    >
                      <Layers size={16} />
                      <span>{t.viewSwipe}</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button type="button" className="secondary-btn" onClick={handleGenerateSolo}>
                      <RotateCcw size={15} />
                      <span>{t.refreshDeck}</span>
                    </button>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => setSoloResults(null)}
                    >
                      <span>{t.editMoods}</span>
                    </button>
                  </div>
                </div>

                {soloView === 'swipe' ? (
                  <SwipeDeck
                    items={soloResults.items}
                    mySwipes={soloSwipes}
                    onSwipe={(id, decision) =>
                      setSoloSwipes((prev) => ({ ...prev, [id]: decision }))
                    }
                    onOpenTrailer={(item) =>
                      setTrailerContext({
                        item,
                        mode: 'solo',
                        countryA: soloProfile.country,
                      })
                    }
                    onRefresh={() => setSoloSwipes({})}
                    lang={lang}
                    t={t}
                    mode="solo"
                    countryA={soloProfile.country}
                  />
                ) : (
                  <div className="media-grid">
                    {soloResults.items.map((item) => (
                      <MediaCard
                        key={item.id}
                        item={item}
                        lang={lang}
                        t={t}
                        mode="solo"
                        countryA={soloProfile.country}
                        liked={soloSwipes[item.id] === 'like'}
                        onLike={(id) =>
                          setSoloSwipes((prev) => ({
                            ...prev,
                            [id]: prev[id] === 'like' ? undefined : 'like',
                          }))
                        }
                        onOpenTrailer={(selected) =>
                          setTrailerContext({
                            item: selected,
                            mode: 'solo',
                            countryA: soloProfile.country,
                          })
                        }
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ================= DUO TAB ================= */}
        {activeTab === 'duo' && (
          <>
            {!duoRoom && !pendingInvite && (
              <>
                <section className="hero">
                  <div className="hero-badge">
                    <HeartHandshake size={15} />
                    <span>{t.heroBadge}</span>
                  </div>
                  <h1>{t.heroTitleDuo}</h1>
                  <p>{t.heroDescDuo}</p>
                </section>

                <div className="sub-tabs">
                  <button
                    type="button"
                    className={`sub-tab ${duoSubTab === 'create' ? 'active' : ''}`}
                    onClick={() => {
                      setDuoSubTab('create');
                      setDuoError('');
                    }}
                  >
                    <HeartHandshake size={17} />
                    <span>{t.tabCreateRoom}</span>
                  </button>
                  <button
                    type="button"
                    className={`sub-tab ${duoSubTab === 'join' ? 'active' : ''}`}
                    onClick={() => {
                      setDuoSubTab('join');
                      setDuoError('');
                    }}
                  >
                    <UserPlus size={17} />
                    <span>{t.tabJoinRoom}</span>
                  </button>
                </div>

                {duoError && <div className="error-banner">{duoError}</div>}

                {duoSubTab === 'create' ? (
                  <div className="panel">
                    <MoodPicker
                      lang={lang}
                      t={t}
                      profile={duoProfileA}
                      onChange={setDuoProfileA}
                      showName
                      namePlaceholder={t.namePlaceholderA}
                      contentType={duoContentType}
                      onContentTypeChange={setDuoContentType}
                    />

                    <div className="cta-bar">
                      <button
                        type="button"
                        className="primary-btn"
                        onClick={handleCreateDuoRoom}
                        disabled={duoLoading}
                      >
                        <HeartHandshake size={18} />
                        <span>{t.btnCreateDuo}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="panel" style={{ maxWidth: 520, margin: '0 auto' }}>
                    <form onSubmit={handleLookupRoomCode}>
                      <div className="field" style={{ marginBottom: 16 }}>
                        <label>{t.joinCodeLabel}</label>
                        <input
                          type="text"
                          className="text-input"
                          value={joinCodeInput}
                          onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                          placeholder={t.joinCodePlaceholder}
                          dir="ltr"
                          style={{
                            textAlign: 'center',
                            fontSize: '1.25rem',
                            fontWeight: 800,
                            letterSpacing: '0.1em',
                          }}
                        />
                      </div>
                      <div className="cta-bar">
                        <button type="submit" className="primary-btn" disabled={duoLoading}>
                          <UserPlus size={18} />
                          <span>{t.joinCheckBtn}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </>
            )}

            {/* PERSON 2 INVITE JOIN VIEW */}
            {pendingInvite && !duoRoom && (
              <div className="panel">
                <div
                  style={{
                    background: 'linear-gradient(135deg, rgba(245,184,65,0.14), rgba(240,84,116,0.12))',
                    border: '1px solid rgba(245,184,65,0.35)',
                    borderRadius: 16,
                    padding: '16px 20px',
                    marginBottom: 22,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.85rem', color: '#f5b841', fontWeight: 800 }}>
                      {t.roomCodeLabel}: {pendingInvite.code}
                    </div>
                    <h2 style={{ fontSize: '1.3rem', fontWeight: 900, marginTop: 2 }}>
                      {t.invitedBy} {pendingInvite.personA?.name || 'Friend'} {t.invitedFrom}{' '}
                      {lang === 'ar'
                        ? `${getCountryInfo(pendingInvite.personA?.country).ar} (${getCountryInfo(pendingInvite.personA?.country).code})`
                        : `${getCountryInfo(pendingInvite.personA?.country).en} (${getCountryInfo(pendingInvite.personA?.country).code})`}
                    </h2>
                    <p style={{ color: '#c4cad9', fontSize: '0.88rem', marginTop: 4 }}>
                      {t.partnerMoodsHidden}
                    </p>
                  </div>
                  <button type="button" className="secondary-btn" onClick={resetDuoFlow}>
                    {t.backHome}
                  </button>
                </div>

                {duoError && <div className="error-banner">{duoError}</div>}

                <MoodPicker
                  lang={lang}
                  t={t}
                  profile={duoProfileB}
                  onChange={setDuoProfileB}
                  showName
                  namePlaceholder={t.namePlaceholderB}
                  showContentType={false}
                />

                <div className="cta-bar">
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={handleJoinAndBlend}
                    disabled={duoLoading}
                  >
                    <Sparkles size={18} />
                    <span>{t.btnJoinDuo}</span>
                  </button>
                </div>
              </div>
            )}

            {/* PERSON 1 WAITING ROOM */}
            {duoRoom && duoRoom.status === 'waiting' && (
              <div className="panel waiting-card">
                <div className="pulse-badge">
                  <span className="pulse-dot" />
                  <span>
                    {t.liveConnected} • {t.waitingForPartner}
                  </span>
                </div>

                <h2 style={{ fontSize: '1.55rem', fontWeight: 900, marginBottom: 8 }}>
                  {t.roomWaitingTitle}
                </h2>
                <p style={{ color: '#a8aebf', lineHeight: 1.7 }}>{t.roomWaitingDesc}</p>

                <div className="room-code-display">
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#a8aebf' }}>{t.roomCodeLabel}</div>
                    <div className="room-code-value">{duoRoom.code}</div>
                  </div>
                </div>

                <div className="invite-url-box">{inviteUrl}</div>

                <div className="cta-bar" style={{ marginBottom: 14 }}>
                  <button type="button" className="primary-btn" onClick={copyInviteLink}>
                    {copiedLink ? <Check size={17} /> : <Copy size={17} />}
                    <span>{copiedLink ? t.copied : t.copyLink}</span>
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      lang === 'ar'
                        ? `يلا نختار فيلم أو مسلسل لسهرتنا! ادخل مزاجك من هون: ${inviteUrl}`
                        : `Let's blend our moods and pick something to watch tonight! Join here: ${inviteUrl}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="whatsapp-btn"
                  >
                    <MessageCircle size={17} />
                    <span>{t.shareWhatsapp}</span>
                  </a>
                </div>

                <div className="cta-bar">
                  <a
                    href={inviteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="secondary-btn"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={15} />
                    <span>{t.openPartnerPreview}</span>
                  </a>

                  <button type="button" className="secondary-btn" onClick={resetDuoFlow}>
                    {t.editMoods}
                  </button>
                </div>
              </div>
            )}

            {/* DUO LIVE BLENDED DECK & SWIPE MATCHER */}
            {duoRoom && duoRoom.status === 'ready' && duoRoom.deck && (
              <>
                <div className="fusion-banner">
                  <div style={{ flex: 1, minWidth: 250 }}>
                    <div
                      style={{
                        fontSize: '0.8rem',
                        fontWeight: 800,
                        color: '#f5b841',
                        marginBottom: 4,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <span>✨ {t.fusionTitle}</span>
                      <span>• {duoRoom.code}</span>
                    </div>

                    <h2 style={{ fontSize: '1.45rem', fontWeight: 900, marginBottom: 6 }}>
                      {lang === 'ar' ? duoRoom.deck.fusion?.ar : duoRoom.deck.fusion?.en}
                    </h2>
                    <p style={{ color: '#d0d5e2', fontSize: '0.92rem' }}>
                      {lang === 'ar' ? duoRoom.deck.fusion?.descAr : duoRoom.deck.fusion?.descEn}
                    </p>

                    <div className="partner-chips">
                      <span className="partner-chip">
                        {duoRoom.personA?.name} ({getCountryInfo(duoRoom.personA?.country).code}):{' '}
                        {moodLabelList(duoRoom.personA?.moods).join(' • ')}
                      </span>
                      <span className="partner-chip">
                        {duoRoom.personB?.name} ({getCountryInfo(duoRoom.personB?.country).code}):{' '}
                        {moodLabelList(duoRoom.personB?.moods).join(' • ')}
                      </span>
                    </div>
                  </div>

                  <div className="fusion-score">
                    <div className="fusion-score-num">{duoRoom.deck.compatibility}%</div>
                    <div className="fusion-score-label">{t.compatibility}</div>
                  </div>
                </div>

                {/* MUTUAL MATCHES LIVE STRIP */}
                {duoMatches.length > 0 && (
                  <div className="matches-strip">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontWeight: 800,
                        color: '#ff9cb1',
                        fontSize: '0.92rem',
                      }}
                    >
                      <span>
                        💘 {t.matchesTab} ({duoMatches.length})
                      </span>
                    </div>
                    <div className="matches-strip-list">
                      {duoMatches.map((m) => {
                        const title = lang === 'ar' ? m.titleAr || m.titleEn : m.titleEn || m.titleAr;
                        return (
                          <div
                            key={m.id}
                            className="match-mini-card"
                            onClick={() =>
                              setTrailerContext({
                                item: m,
                                mode: 'duo',
                                countryA: duoRoom.personA?.country,
                                countryB: duoRoom.personB?.country,
                                nameA: duoRoom.personA?.name,
                                nameB: duoRoom.personB?.name,
                              })
                            }
                          >
                            {m.poster && <img src={m.poster} alt={title} />}
                            <div>
                              <div style={{ fontWeight: 800, fontSize: '0.86rem' }}>{title}</div>
                              <div style={{ fontSize: '0.74rem', color: '#f5b841' }}>
                                ▶ {t.watchTrailer}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="results-toolbar">
                  <div className="mode-switch">
                    <button
                      type="button"
                      className={duoView === 'swipe' ? 'active' : ''}
                      onClick={() => setDuoView('swipe')}
                    >
                      <Layers size={16} />
                      <span>{t.viewSwipe}</span>
                    </button>
                    <button
                      type="button"
                      className={duoView === 'grid' ? 'active' : ''}
                      onClick={() => setDuoView('grid')}
                    >
                      <LayoutGrid size={16} />
                      <span>{t.viewGrid}</span>
                    </button>
                    <button
                      type="button"
                      className={duoView === 'matches' ? 'active' : ''}
                      onClick={() => setDuoView('matches')}
                    >
                      <Heart size={16} />
                      <span>
                        {t.matchesTab} ({duoMatches.length})
                      </span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={handleRefreshDuoDeck}
                      disabled={duoLoading}
                    >
                      <RotateCcw size={15} />
                      <span>{t.refreshDeck}</span>
                    </button>
                    <button type="button" className="secondary-btn" onClick={resetDuoFlow}>
                      <span>{t.editMoods}</span>
                    </button>
                  </div>
                </div>

                {duoView === 'swipe' && (
                  <SwipeDeck
                    items={duoRoom.deck.items}
                    mySwipes={myDuoSwipes}
                    partnerSwipes={partnerDuoSwipes}
                    onSwipe={handleDuoSwipe}
                    onOpenTrailer={(item) =>
                      setTrailerContext({
                        item,
                        mode: 'duo',
                        countryA: duoRoom.personA?.country,
                        countryB: duoRoom.personB?.country,
                        nameA: duoRoom.personA?.name,
                        nameB: duoRoom.personB?.name,
                      })
                    }
                    onRefresh={handleRefreshDuoDeck}
                    lang={lang}
                    t={t}
                    mode="duo"
                    countryA={duoRoom.personA?.country}
                    countryB={duoRoom.personB?.country}
                    nameA={duoRoom.personA?.name}
                    nameB={duoRoom.personB?.name}
                  />
                )}

                {duoView === 'grid' && (
                  <div className="media-grid">
                    {duoRoom.deck.items.map((item) => (
                      <MediaCard
                        key={item.id}
                        item={item}
                        lang={lang}
                        t={t}
                        mode="duo"
                        countryA={duoRoom.personA?.country}
                        countryB={duoRoom.personB?.country}
                        nameA={duoRoom.personA?.name}
                        nameB={duoRoom.personB?.name}
                        liked={myDuoSwipes[item.id] === 'like' || myDuoSwipes[item.id] === 'superlike'}
                        isMatch={duoRoom.matches?.includes(item.id)}
                        onLike={(id) => handleDuoSwipe(id, 'like')}
                        onOpenTrailer={(selected) =>
                          setTrailerContext({
                            item: selected,
                            mode: 'duo',
                            countryA: duoRoom.personA?.country,
                            countryB: duoRoom.personB?.country,
                            nameA: duoRoom.personA?.name,
                            nameB: duoRoom.personB?.name,
                          })
                        }
                      />
                    ))}
                  </div>
                )}

                {duoView === 'matches' && (
                  <>
                    {duoMatches.length === 0 ? (
                      <div className="panel" style={{ textAlign: 'center', padding: 48 }}>
                        <Heart size={42} color="#f05474" style={{ marginBottom: 12 }} />
                        <p style={{ color: '#a8aebf', fontSize: '1rem' }}>{t.noMatchesYet}</p>
                      </div>
                    ) : (
                      <div className="media-grid">
                        {duoMatches.map((item) => (
                          <MediaCard
                            key={item.id}
                            item={item}
                            lang={lang}
                            t={t}
                            mode="duo"
                            countryA={duoRoom.personA?.country}
                            countryB={duoRoom.personB?.country}
                            nameA={duoRoom.personA?.name}
                            nameB={duoRoom.personB?.name}
                            liked
                            isMatch
                            onOpenTrailer={(selected) =>
                              setTrailerContext({
                                item: selected,
                                mode: 'duo',
                                countryA: duoRoom.personA?.country,
                                countryB: duoRoom.personB?.country,
                                nameA: duoRoom.personA?.name,
                                nameB: duoRoom.personB?.name,
                              })
                            }
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}

        {/* ================= EXPLORE ALL TAB ================= */}
        {activeTab === 'explore' && (
          <>
            <section className="hero">
              <div className="hero-badge">
                <Search size={15} />
                <span>{tmdbActive ? t.tmdbActiveBadge : t.zeroKeyBadge}</span>
              </div>
              <h1>{t.exploreTitle}</h1>
              <p>{t.exploreEmpty}</p>
            </section>

            <div className="panel" style={{ marginBottom: 24 }}>
              <form className="explore-search-form" onSubmit={handleExploreSearch}>
                <input
                  type="text"
                  className="text-input"
                  value={exploreQuery}
                  onChange={(e) => setExploreQuery(e.target.value)}
                  placeholder={t.explorePlaceholder}
                />

                <select
                  className="select-input"
                  style={{ maxWidth: 210 }}
                  value={exploreCountry}
                  onChange={(e) => setExploreCountry(e.target.value)}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {lang === 'ar' ? `${c.ar} (${c.code})` : `${c.en} (${c.code})`}
                    </option>
                  ))}
                </select>

                <button type="submit" className="primary-btn" disabled={exploreLoading}>
                  <Search size={17} />
                  <span>{t.exploreBtn}</span>
                </button>
              </form>

              {/* Quick discovery pills */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {['Inception', 'Breaking Bad', 'Attack on Titan', 'Dune', 'Sherlock', 'La La Land', 'Dark', 'Spider-Man'].map(
                  (quick) => (
                    <button
                      key={quick}
                      type="button"
                      className="secondary-btn"
                      style={{ padding: '6px 13px', fontSize: '0.8rem' }}
                      onClick={() => {
                        setExploreQuery(quick);
                        setExploreLoading(true);
                        setExploreSearched(true);
                        searchCatalog({ query: quick, country: exploreCountry, lang })
                          .then((d) => setExploreItems(d.items || []))
                          .finally(() => setExploreLoading(false));
                      }}
                    >
                      {quick}
                    </button>
                  )
                )}
              </div>
            </div>

            {exploreLoading && (
              <div className="loader-box">
                <div className="spinner" />
                <p>{t.loadingRecs}</p>
              </div>
            )}

            {!exploreLoading && exploreItems.length > 0 && (
              <div className="media-grid">
                {exploreItems.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    lang={lang}
                    t={t}
                    mode="solo"
                    countryA={exploreCountry}
                    onOpenTrailer={(selected) =>
                      setTrailerContext({
                        item: selected,
                        mode: 'solo',
                        countryA: exploreCountry,
                      })
                    }
                  />
                ))}
              </div>
            )}

            {!exploreLoading && exploreSearched && exploreItems.length === 0 && (
              <div className="panel" style={{ textAlign: 'center', padding: 40, color: '#a8aebf' }}>
                {lang === 'ar'
                  ? 'ما لقينا نتائج لهذا البحث — جرب كلمة ثانية بالإنجليزي أو فعّل TMDB من الإعدادات.'
                  : 'No results found — try another title or enable TMDB in Settings.'}
              </div>
            )}
          </>
        )}
      </main>

      {/* TRAILER & DETAILS MODAL */}
      {trailerContext && (
        <TrailerModal
          item={trailerContext.item}
          mode={trailerContext.mode}
          countryA={trailerContext.countryA}
          countryB={trailerContext.countryB}
          nameA={trailerContext.nameA}
          nameB={trailerContext.nameB}
          lang={lang}
          t={t}
          onClose={() => setTrailerContext(null)}
        />
      )}

      {/* IT'S A MATCH CELEBRATION MODAL */}
      {matchPopupItem && duoRoom && (
        <MatchModal
          item={matchPopupItem}
          lang={lang}
          t={t}
          countryA={duoRoom.personA?.country}
          countryB={duoRoom.personB?.country}
          nameA={duoRoom.personA?.name}
          nameB={duoRoom.personB?.name}
          onClose={() => setMatchPopupItem(null)}
          onWatchTrailer={(selected) =>
            setTrailerContext({
              item: selected,
              mode: 'duo',
              countryA: duoRoom.personA?.country,
              countryB: duoRoom.personB?.country,
              nameA: duoRoom.personA?.name,
              nameB: duoRoom.personB?.name,
            })
          }
        />
      )}

      {/* SETTINGS / TMDB MODAL */}
      {settingsOpen && (
        <SettingsModal
          lang={lang}
          t={t}
          onClose={() => setSettingsOpen(false)}
          onKeyChanged={(active) => setTmdbActive(active)}
        />
      )}
    </>
  );
}
