import React, { useState } from 'react';
import { CheckCircle2, Database, ExternalLink, KeyRound, Trash2, X } from 'lucide-react';
import { getStoredTmdbKey, saveStoredTmdbKey } from '../utils/api.js';

export default function SettingsModal({ lang, t, onClose, onKeyChanged }) {
  const [keyValue, setKeyValue] = useState(() => getStoredTmdbKey());
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = (e) => {
    e.preventDefault();
    saveStoredTmdbKey(keyValue);
    setSavedNotice(true);
    onKeyChanged?.(Boolean(keyValue.trim()));
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleClear = () => {
    setKeyValue('');
    saveStoredTmdbKey('');
    onKeyChanged?.(false);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ fontSize: '1.2rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Database size={20} color="#f5b841" />
            <span>{t.settingsTitle}</span>
          </h2>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            background: 'rgba(45, 212, 191, 0.1)',
            border: '1px solid rgba(45, 212, 191, 0.3)',
            borderRadius: 14,
            padding: '12px 14px',
            fontSize: '0.88rem',
            lineHeight: 1.65,
            color: '#c9f7ef',
            marginBottom: 18,
          }}
        >
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <CheckCircle2 size={16} />
            <span>{t.zeroKeyBadge}</span>
          </strong>
          {t.settingsZeroKey}
        </div>

        <form onSubmit={handleSave}>
          <div className="field" style={{ marginBottom: 14 }}>
            <label>
              <KeyRound size={15} />
              <span>TMDB API Key / Read Access Token ({lang === 'ar' ? 'اختياري' : 'Optional'})</span>
            </label>
            <p style={{ fontSize: '0.83rem', color: '#a8aebf', lineHeight: 1.6, marginBottom: 4 }}>
              {t.settingsTmdbHint}
            </p>
            <input
              type="password"
              className="text-input"
              value={keyValue}
              onChange={(e) => setKeyValue(e.target.value)}
              placeholder={t.tmdbPlaceholder}
              dir="ltr"
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="submit" className="primary-btn" style={{ padding: '11px 18px', fontSize: '0.9rem' }}>
              {savedNotice ? '✓ ' : ''}
              {t.saveKey}
            </button>

            {keyValue && (
              <button type="button" className="secondary-btn" onClick={handleClear}>
                <Trash2 size={15} />
                <span>{t.clearKey}</span>
              </button>
            )}

            <a
              href="https://www.themoviedb.org/settings/api"
              target="_blank"
              rel="noreferrer"
              className="secondary-btn"
              style={{ textDecoration: 'none', marginInlineStart: 'auto' }}
            >
              <ExternalLink size={14} />
              <span>{lang === 'ar' ? 'احصل على مفتاح TMDB مجاني' : 'Get Free TMDB Key'}</span>
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
