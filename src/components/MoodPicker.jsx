import React from 'react';
import { Check, MapPin, Sliders, User } from 'lucide-react';
import { COUNTRIES, MOODS } from '../../shared/constants.js';

export default function MoodPicker({
  lang,
  t,
  profile,
  onChange,
  showName = false,
  namePlaceholder = '',
  showContentType = true,
  contentType = 'all',
  onContentTypeChange,
}) {
  const selectedMoods = profile.moods || [];
  const vibe = profile.vibe || { pace: 60, depth: 55, tone: 65 };

  const toggleMood = (id) => {
    if (selectedMoods.includes(id)) {
      if (selectedMoods.length === 1) return; // keep at least 1 selected
      onChange({ ...profile, moods: selectedMoods.filter((m) => m !== id) });
    } else if (selectedMoods.length < 3) {
      onChange({ ...profile, moods: [...selectedMoods, id] });
    } else {
      // Replace oldest selection
      onChange({ ...profile, moods: [...selectedMoods.slice(1), id] });
    }
  };

  const updateVibe = (field, val) => {
    onChange({
      ...profile,
      vibe: { ...vibe, [field]: Number(val) },
    });
  };

  return (
    <div>
      <div className="form-row">
        {showName && (
          <div className="field">
            <label>
              <User size={15} />
              <span>{t.yourName}</span>
            </label>
            <input
              className="text-input"
              type="text"
              value={profile.name || ''}
              onChange={(e) => onChange({ ...profile, name: e.target.value })}
              placeholder={namePlaceholder}
            />
          </div>
        )}

        <div className="field">
          <label>
            <MapPin size={15} />
            <span>{t.yourCountry}</span>
          </label>
          <select
            className="select-input"
            value={profile.country || 'JO'}
            onChange={(e) => onChange({ ...profile, country: e.target.value })}
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {lang === 'ar' ? `${c.ar} (${c.code})` : `${c.en} (${c.code})`}
              </option>
            ))}
          </select>
        </div>

        {showContentType && (
          <div className="field">
            <label>{t.contentTypeLabel}</label>
            <div className="content-type-pills">
              {[
                { id: 'all', label: t.typeAll },
                { id: 'movie', label: t.typeMovie },
                { id: 'series', label: t.typeSeries },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`pill-choice ${contentType === opt.id ? 'active' : ''}`}
                  onClick={() => onContentTypeChange?.(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="section-head">
        <h2>{t.pickMoodsTitle}</h2>
        <span className="section-hint">
          {t.pickMoodsHint} ({selectedMoods.length}/3)
        </span>
      </div>

      <div className="mood-grid">
        {MOODS.map((m) => {
          const isSelected = selectedMoods.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              className={`mood-card ${isSelected ? 'selected' : ''}`}
              style={{ '--mood-color': m.color }}
              onClick={() => toggleMood(m.id)}
            >
              {isSelected && (
                <span className="mood-check">
                  <Check size={13} strokeWidth={3} />
                </span>
              )}
              <span className="mood-emoji">{m.emoji}</span>
              <span className="mood-title">{lang === 'ar' ? m.ar : m.en}</span>
              <span className="mood-sub">{lang === 'ar' ? m.subAr : m.subEn}</span>
            </button>
          );
        })}
      </div>

      <div className="vibe-box">
        <div className="section-head" style={{ marginBottom: 4 }}>
          <h2 style={{ fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sliders size={16} color="#f5b841" />
            <span>{t.vibeTuneTitle}</span>
          </h2>
        </div>

        <div className="vibe-grid">
          <div>
            <div className="vibe-slider-head">
              <span>{t.paceLabel}</span>
              <strong>{vibe.pace}%</strong>
            </div>
            <input
              type="range"
              min="10"
              max="100"
              value={vibe.pace}
              onChange={(e) => updateVibe('pace', e.target.value)}
              className="cinema-range"
            />
            <div className="vibe-ends">
              <span>{t.paceLow}</span>
              <span>{t.paceHigh}</span>
            </div>
          </div>

          <div>
            <div className="vibe-slider-head">
              <span>{t.depthLabel}</span>
              <strong>{vibe.depth}%</strong>
            </div>
            <input
              type="range"
              min="10"
              max="100"
              value={vibe.depth}
              onChange={(e) => updateVibe('depth', e.target.value)}
              className="cinema-range"
            />
            <div className="vibe-ends">
              <span>{t.depthLow}</span>
              <span>{t.depthHigh}</span>
            </div>
          </div>

          <div>
            <div className="vibe-slider-head">
              <span>{t.toneLabel}</span>
              <strong>{vibe.tone}%</strong>
            </div>
            <input
              type="range"
              min="10"
              max="100"
              value={vibe.tone}
              onChange={(e) => updateVibe('tone', e.target.value)}
              className="cinema-range"
            />
            <div className="vibe-ends">
              <span>{t.toneLow}</span>
              <span>{t.toneHigh}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
