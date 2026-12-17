import React from 'react';
import { CheckCircle2, Tv } from 'lucide-react';
import { COUNTRIES, PLATFORMS } from '../../shared/constants.js';

function getCountryLabel(code, lang) {
  const c = COUNTRIES.find((x) => x.code === code);
  if (!c) return code;
  return lang === 'ar' ? `${c.ar} (${c.code})` : `${c.en} (${c.code})`;
}

function PlatformPill({ id, lang }) {
  const p = PLATFORMS[id];
  if (!p) return null;
  return (
    <span
      className="platform-pill"
      style={{
        backgroundColor: p.color,
        color: p.text,
      }}
    >
      {lang === 'ar' ? p.ar : p.name}
    </span>
  );
}

export default function PlatformBadges({
  item,
  lang,
  t,
  mode = 'solo',
  countryA = 'JO',
  countryB = null,
  nameA = '',
  nameB = '',
  compact = false,
}) {
  const platformsA = item.platformsA || [];
  const platformsB = item.platformsB || [];
  const shared = item.sharedPlatforms || [];

  if (mode !== 'duo' || !countryB) {
    return (
      <div className="platforms-block">
        <div className="platforms-label">
          <Tv size={13} />
          <span>
            {t.availableIn} {getCountryLabel(countryA, lang)}:
          </span>
        </div>
        <div className="platform-pills">
          {platformsA.map((pid) => (
            <PlatformPill key={pid} id={pid} lang={lang} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="platforms-block">
      {shared.length > 0 ? (
        <>
          <div className="platforms-label shared">
            <CheckCircle2 size={14} />
            <span>{t.sharedPlatforms}</span>
          </div>
          <div className="platform-pills">
            {shared.map((pid) => (
              <PlatformPill key={pid} id={pid} lang={lang} />
            ))}
          </div>
        </>
      ) : (
        <div className="platforms-label">{t.noSharedPlatforms}</div>
      )}

      {!compact && (
        <div className="country-platform-split">
          <div className="country-plat-box">
            <div className="country-plat-title">
              {nameA ? `${nameA} • ` : ''}
              {getCountryLabel(countryA, lang)}
            </div>
            <div className="platform-pills">
              {platformsA.map((pid) => (
                <PlatformPill key={`a-${pid}`} id={pid} lang={lang} />
              ))}
            </div>
          </div>
          <div className="country-plat-box">
            <div className="country-plat-title">
              {nameB ? `${nameB} • ` : ''}
              {getCountryLabel(countryB, lang)}
            </div>
            <div className="platform-pills">
              {platformsB.map((pid) => (
                <PlatformPill key={`b-${pid}`} id={pid} lang={lang} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
