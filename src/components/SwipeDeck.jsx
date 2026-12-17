import React, { useEffect, useRef, useState } from 'react';
import { Clapperboard, Heart, Play, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import PlatformBadges from './PlatformBadges.jsx';

export default function SwipeDeck({
  items = [],
  mySwipes = {},
  partnerSwipes = {},
  onSwipe,
  onOpenTrailer,
  onRefresh,
  lang,
  t,
  mode = 'duo',
  countryA = 'JO',
  countryB = null,
  nameA = '',
  nameB = '',
}) {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [flyDir, setFlyDir] = useState(null);
  const startXRef = useRef(0);

  const remaining = items.filter((item) => !mySwipes[item.id]);
  const current = remaining[0] || null;
  const partnerCount = Object.keys(partnerSwipes || {}).length;

  const triggerSwipe = (decision) => {
    if (!current || flyDir) return;
    setFlyDir(decision === 'pass' ? 'left' : 'right');
    setTimeout(() => {
      onSwipe?.(current.id, decision);
      setFlyDir(null);
      setDragX(0);
    }, 220);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!current) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') triggerSwipe('like');
      if (e.key === 'ArrowLeft') triggerSwipe('pass');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    setIsDragging(true);
    startXRef.current = e.clientX;
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    setDragX(e.clientX - startXRef.current);
  };

  const handlePointerUp = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (dragX > 95) {
      triggerSwipe('like');
    } else if (dragX < -95) {
      triggerSwipe('pass');
    } else {
      setDragX(0);
    }
  };

  if (!current) {
    return (
      <div className="panel" style={{ textAlign: 'center', maxWidth: 520, margin: '0 auto' }}>
        <Sparkles size={40} color="#f5b841" style={{ marginBottom: 10 }} />
        <h2 style={{ fontSize: '1.35rem', fontWeight: 900, marginBottom: 8 }}>{t.deckDoneTitle}</h2>
        <p style={{ color: '#a8aebf', marginBottom: 20 }}>{t.deckDoneDesc}</p>
        {onRefresh && (
          <button type="button" className="primary-btn" onClick={onRefresh}>
            <RotateCcw size={17} />
            <span>{t.refreshDeck}</span>
          </button>
        )}
      </div>
    );
  }

  const title = lang === 'ar' ? current.titleAr || current.titleEn : current.titleEn || current.titleAr;
  const overview =
    lang === 'ar' ? current.overviewAr || current.overviewEn : current.overviewEn || current.overviewAr;
  const partnerLikedThis =
    partnerSwipes?.[current.id] === 'like' || partnerSwipes?.[current.id] === 'superlike';

  const translateX = flyDir === 'right' ? 420 : flyDir === 'left' ? -420 : dragX;
  const rotateDeg = flyDir === 'right' ? 16 : flyDir === 'left' ? -16 : dragX * 0.04;

  return (
    <div className="swipe-stage">
      <div
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          fontSize: '0.84rem',
          color: '#a8aebf',
        }}
      >
        <span>
          {items.length - remaining.length + 1} / {items.length}
        </span>
        {mode === 'duo' && (
          <span className="partner-chip" style={{ color: '#2dd4bf', borderColor: 'rgba(45,212,191,0.3)' }}>
            {t.partnerSwipedCount}: {partnerCount} {t.itemsUnit}
          </span>
        )}
      </div>

      <div className="swipe-card-wrapper">
        <div
          className={`swipe-card ${isDragging ? 'dragging' : ''}`}
          style={{
            transform: `translateX(${translateX}px) rotate(${rotateDeg}deg)`,
            opacity: flyDir ? 0 : 1,
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {dragX > 45 && <div className="swipe-stamp like">{t.swipeLike} ❤️</div>}
          {dragX < -45 && <div className="swipe-stamp pass">{t.swipePass} ✕</div>}

          <div className="poster-stage">
            <div className="poster-top-badges">
              <span className="badge-glass">
                {current.type === 'series' ? t.seriesBadge : t.movieBadge}
                {current.year ? ` • ${current.year}` : ''}
              </span>

              {current.matchPercent && (
                <span className="badge-glass badge-match">
                  ✨ {current.matchPercent}%
                </span>
              )}
            </div>

            {current.poster ? (
              <img src={current.poster} alt={title} draggable={false} />
            ) : (
              <div className="poster-fallback" style={{ '--accent': current.accent || '#f5b841' }}>
                <Clapperboard size={46} color="#f5b841" />
                <div className="poster-fallback-title">{title}</div>
              </div>
            )}
            <div className="poster-gradient" />
          </div>

          <div className="swipe-body">
            <div className="title-row">
              <h3 className="media-title">
                <bdi>{title}</bdi>
              </h3>
              <button
                type="button"
                className="trailer-btn"
                style={{ flex: '0 0 auto', padding: '7px 12px' }}
                onClick={() => onOpenTrailer?.(current)}
              >
                <Play size={14} />
                <span>{t.watchTrailer}</span>
              </button>
            </div>

            <div className="meta-line">
              {current.rating && (
                <span className="rating-pill">
                  <Star size={14} fill="#f5b841" /> {current.rating}
                </span>
              )}
              {current.runtime && (
                <span>
                  • <bdi dir="ltr">{current.runtime}</bdi>
                </span>
              )}
              {current.genres?.length > 0 && (
                <span>
                  • <bdi dir="ltr">{current.genres.slice(0, 3).join(' · ')}</bdi>
                </span>
              )}
            </div>

            {partnerLikedThis && mode === 'duo' && (
              <div
                style={{
                  background: 'rgba(240, 84, 116, 0.16)',
                  border: '1px solid rgba(240, 84, 116, 0.45)',
                  color: '#ff9cb1',
                  padding: '6px 11px',
                  borderRadius: 10,
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  marginBottom: 8,
                }}
              >
                💘 {lang === 'ar' ? 'الطرف الثاني حط إعجاب على هذا العمل!' : 'Your watch partner already liked this one!'}
              </div>
            )}

            {(current.matchReasonAr || current.matchReasonEn) && (
              <div className="match-reason">
                ✨ {lang === 'ar' ? current.matchReasonAr : current.matchReasonEn}
              </div>
            )}

            <p className="overview-text">{overview}</p>

            <PlatformBadges
              item={current}
              lang={lang}
              t={t}
              mode={mode}
              countryA={countryA}
              countryB={countryB}
              nameA={nameA}
              nameB={nameB}
            />
          </div>
        </div>
      </div>

      <div className="swipe-controls">
        <button
          type="button"
          className="swipe-action-btn pass"
          onClick={() => triggerSwipe('pass')}
          title={t.swipePass}
        >
          <X size={28} strokeWidth={2.7} />
        </button>

        <button
          type="button"
          className="swipe-action-btn super"
          onClick={() => triggerSwipe('superlike')}
          title={t.swipeSuper}
        >
          <Star size={24} fill="#f5b841" />
        </button>

        <button
          type="button"
          className="swipe-action-btn like"
          onClick={() => triggerSwipe('like')}
          title={t.swipeLike}
        >
          <Heart size={28} fill="#22c55e" />
        </button>
      </div>
    </div>
  );
}
