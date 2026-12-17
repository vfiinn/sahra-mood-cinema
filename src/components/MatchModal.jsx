import React from 'react';
import { Clapperboard, Play, Sparkles, X } from 'lucide-react';
import PlatformBadges from './PlatformBadges.jsx';

export default function MatchModal({
  item,
  lang,
  t,
  countryA,
  countryB,
  nameA,
  nameB,
  onWatchTrailer,
  onClose,
}) {
  if (!item) return null;
  const title = lang === 'ar' ? item.titleAr || item.titleEn : item.titleEn || item.titleAr;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box match-celebration" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div
          className="hero-badge"
          style={{ background: 'rgba(240,84,116,0.2)', borderColor: '#f05474', color: '#ff8da5' }}
        >
          <Sparkles size={15} />
          <span>{t.matchPopupBadge}</span>
        </div>

        <h2 style={{ fontSize: '1.5rem', fontWeight: 900, marginBottom: 6 }}>{title}</h2>
        <p style={{ color: '#c4cad9', fontSize: '0.92rem' }}>{t.matchPopupSub}</p>

        {item.poster ? (
          <img src={item.poster} alt={title} className="match-celebration-poster" />
        ) : (
          <div
            className="match-celebration-poster"
            style={{ display: 'grid', placeItems: 'center', background: '#1b1f2e' }}
          >
            <Clapperboard size={44} color="#f5b841" />
          </div>
        )}

        <div style={{ textAlign: 'start', marginBottom: 18 }}>
          <PlatformBadges
            item={item}
            lang={lang}
            t={t}
            mode="duo"
            countryA={countryA}
            countryB={countryB}
            nameA={nameA}
            nameB={nameB}
          />
        </div>

        <div className="cta-bar">
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              onClose?.();
              onWatchTrailer?.(item);
            }}
          >
            <Play size={17} />
            <span>{t.watchTrailer}</span>
          </button>

          <button type="button" className="secondary-btn" onClick={onClose}>
            <span>{t.continueSwiping}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
