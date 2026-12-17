import React from 'react';
import { Clapperboard, Heart, Play, Star } from 'lucide-react';
import PlatformBadges from './PlatformBadges.jsx';

export default function MediaCard({
  item,
  lang,
  t,
  mode = 'solo',
  countryA = 'JO',
  countryB = null,
  nameA = '',
  nameB = '',
  liked = false,
  isMatch = false,
  onLike,
  onOpenTrailer,
}) {
  const title = lang === 'ar' ? item.titleAr || item.titleEn : item.titleEn || item.titleAr;
  const overview = lang === 'ar' ? item.overviewAr || item.overviewEn : item.overviewEn || item.overviewAr;

  return (
    <article className="media-card">
      <div className="poster-stage">
        <div className="poster-top-badges">
          <span className="badge-glass">
            {item.type === 'series' ? t.seriesBadge : t.movieBadge}
            {item.year ? ` • ${item.year}` : ''}
          </span>

          {isMatch ? (
            <span
              className="badge-glass"
              style={{ background: '#f05474', color: '#fff', borderColor: 'transparent' }}
            >
              💘 MATCH
            </span>
          ) : item.matchPercent ? (
            <span className="badge-glass badge-match">✨ {item.matchPercent}%</span>
          ) : null}
        </div>

        {item.poster ? (
          <img src={item.poster} alt={title} loading="lazy" />
        ) : (
          <div className="poster-fallback" style={{ '--accent': item.accent || '#f5b841' }}>
            <Clapperboard size={38} color="#f5b841" />
            <div className="poster-fallback-title" style={{ fontSize: '1.05rem' }}>
              {title}
            </div>
          </div>
        )}
        <div className="poster-gradient" />
      </div>

      <div className="media-card-body">
        <h3 className="media-title" style={{ fontSize: '1.05rem', marginBottom: 4 }}>
          <bdi>{title}</bdi>
        </h3>

        <div className="meta-line">
          {item.rating && (
            <span className="rating-pill">
              <Star size={13} fill="#f5b841" /> {item.rating}
            </span>
          )}
          {item.runtime && (
            <span>
              • <bdi dir="ltr">{item.runtime}</bdi>
            </span>
          )}
        </div>

        {(item.matchReasonAr || item.matchReasonEn) && (
          <div className="match-reason" style={{ fontSize: '0.77rem' }}>
            ✨ {lang === 'ar' ? item.matchReasonAr : item.matchReasonEn}
          </div>
        )}

        <p className="overview-text" style={{ fontSize: '0.83rem' }}>
          {overview}
        </p>

        <PlatformBadges
          item={item}
          lang={lang}
          t={t}
          mode={mode}
          countryA={countryA}
          countryB={countryB}
          nameA={nameA}
          nameB={nameB}
          compact={mode === 'duo'}
        />

        <div className="media-card-actions">
          <button type="button" className="trailer-btn" onClick={() => onOpenTrailer?.(item)}>
            <Play size={14} />
            <span>{t.watchTrailer}</span>
          </button>

          {onLike && (
            <button
              type="button"
              className="secondary-btn"
              style={{
                padding: '9px 12px',
                borderColor: liked ? '#22c55e' : undefined,
                color: liked ? '#22c55e' : undefined,
              }}
              onClick={() => onLike(item.id)}
              title={t.swipeLike}
            >
              <Heart size={16} fill={liked ? '#22c55e' : 'none'} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
