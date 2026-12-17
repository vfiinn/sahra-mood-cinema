import React, { useEffect, useState } from 'react';
import { ExternalLink, Film, Play, Star, X } from 'lucide-react';
import { fetchTmdbTrailerKey } from '../utils/api.js';
import PlatformBadges from './PlatformBadges.jsx';

export default function TrailerModal({
  item,
  lang,
  t,
  mode = 'solo',
  countryA = 'JO',
  countryB = null,
  nameA = '',
  nameB = '',
  onClose,
}) {
  const [resolvedYoutubeId, setResolvedYoutubeId] = useState(item?.youtubeId || null);
  const [loadingVideo, setLoadingVideo] = useState(false);

  useEffect(() => {
    if (!item) return;
    setResolvedYoutubeId(item.youtubeId || null);
    if (!item.youtubeId && item.tmdbId) {
      setLoadingVideo(true);
      fetchTmdbTrailerKey(item.type, item.tmdbId)
        .then((res) => {
          if (res?.youtubeId) setResolvedYoutubeId(res.youtubeId);
        })
        .finally(() => setLoadingVideo(false));
    }
  }, [item]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!item) return null;

  const title = lang === 'ar' ? item.titleAr || item.titleEn : item.titleEn || item.titleAr;
  const overview = lang === 'ar' ? item.overviewAr || item.overviewEn : item.overviewEn || item.overviewAr;
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${item.titleEn || item.titleAr} ${item.year || ''} official trailer`
  )}`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 900 }}>
              <bdi>{title}</bdi>
            </h2>
            <div className="meta-line" style={{ marginBottom: 0, marginTop: 4 }}>
              <span>{item.type === 'series' ? t.seriesBadge : t.movieBadge}</span>
              {item.year && <span>• {item.year}</span>}
              {item.runtime && (
                <span>
                  • <bdi dir="ltr">{item.runtime}</bdi>
                </span>
              )}
              {item.rating && (
                <span className="rating-pill">
                  <Star size={14} fill="#f5b841" /> {item.rating}
                </span>
              )}
            </div>
          </div>

          <button type="button" className="close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="trailer-frame-wrap">
          {resolvedYoutubeId ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${resolvedYoutubeId}?autoplay=1&rel=0`}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : item.previewVideoUrl ? (
            <video src={item.previewVideoUrl} controls autoPlay playsInline />
          ) : (
            <div
              style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 14,
                padding: 24,
                textAlign: 'center',
                background: 'radial-gradient(circle at center, #1d2134, #090a0f)',
              }}
            >
              {loadingVideo ? (
                <div className="spinner" />
              ) : (
                <>
                  <Film size={44} color="#f5b841" />
                  <p style={{ color: '#a8aebf', maxWidth: 420 }}>
                    {lang === 'ar'
                      ? 'التريلر المباشر غير مدمج لهذا العنوان الخارجي — يمكنك تشغيله فوراً على يوتيوب:'
                      : 'Direct embed is unavailable for this external catalog title — open the official trailer on YouTube:'}
                  </p>
                  <a
                    href={ytSearchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="primary-btn"
                    style={{ textDecoration: 'none', padding: '11px 20px', fontSize: '0.92rem' }}
                  >
                    <Play size={16} />
                    <span>{t.openYoutubeSearch}</span>
                    <ExternalLink size={14} />
                  </a>
                </>
              )}
            </div>
          )}
        </div>

        {(item.matchReasonAr || item.matchReasonEn) && (
          <div className="match-reason">
            ✨ {lang === 'ar' ? item.matchReasonAr : item.matchReasonEn}
          </div>
        )}

        <p style={{ color: '#c4cad9', lineHeight: 1.75, fontSize: '0.94rem', marginBottom: 14 }}>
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
        />

        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <a
            href={ytSearchUrl}
            target="_blank"
            rel="noreferrer"
            className="secondary-btn"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={15} />
            <span>{t.openYoutubeSearch}</span>
          </a>
        </div>
      </div>
    </div>
  );
}
