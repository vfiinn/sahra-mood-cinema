import React from 'react';
import { Clapperboard, Globe, HeartHandshake, Search, Settings, Sparkles } from 'lucide-react';

export default function Navbar({
  lang,
  setLang,
  t,
  activeTab,
  setActiveTab,
  onOpenSettings,
  tmdbActive,
}) {
  return (
    <header className="navbar">
      <div className="navbar-inner">
        <button className="brand" onClick={() => setActiveTab('duo')} type="button">
          <div className="brand-mark">
            <Clapperboard size={22} />
          </div>
          <div>
            <div className="brand-name">{t.brand}</div>
            <div className="brand-sub">{t.brandSub}</div>
          </div>
        </button>

        <nav className="nav-tabs" aria-label="Main navigation">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'solo' ? 'active' : ''}`}
            onClick={() => setActiveTab('solo')}
          >
            <Sparkles size={16} />
            <span>{t.navSolo}</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'duo' ? 'active' : ''}`}
            onClick={() => setActiveTab('duo')}
          >
            <HeartHandshake size={16} />
            <span>{t.navDuo}</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'explore' ? 'active' : ''}`}
            onClick={() => setActiveTab('explore')}
          >
            <Search size={16} />
            <span>{t.navExplore}</span>
          </button>
        </nav>

        <div className="nav-actions">
          <button
            type="button"
            className="icon-pill-btn"
            onClick={onOpenSettings}
            title={t.settings}
          >
            <span className={`status-dot ${tmdbActive ? 'green' : ''}`} />
            <Settings size={15} />
            <span>{tmdbActive ? t.tmdbActiveBadge : t.zeroKeyBadge}</span>
          </button>

          <button
            type="button"
            className="icon-pill-btn"
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
          >
            <Globe size={15} />
            <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
