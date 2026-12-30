import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import TerminalHero from '../components/TerminalHero';
import HomeRack from './home/HomeRack';
import LatestGuides from './home/LatestGuides';
import LatestPractice from './home/LatestPractice';
import HomePaths from './home/HomePaths';
import TodayCommand from './home/TodayCommand';
import { LottoPanel, PostsPanel, StockPanel } from './home/LivePanels';
import WeatherPanel from './home/WeatherPanel';
import PartnerCard from '../components/PartnerCard';
import './home/MainPage.css';

const CHIPS = ['ls', 'rocky', '/learn', '/tools'];

const MainPage = () => {
  const { t } = useTranslation();
  const { isLoggedIn } = useAuth();
  const termRef = useRef(null);

  return (
    <div className="hm">
      <Helmet>
        <title>{t('main.meta_title')}</title>
        <meta name="description" content={t('main.meta_desc')} />
      </Helmet>

      <section className="hm-hero">
        <div className="hm-wrap hm-hero-grid">
          <div className="hm-copy">
            <h1>
              <span>{t('home.title_1')}</span>
              <span>{t('home.title_2')}</span>
            </h1>
            <p className="hm-lead">
              {t('home.lead')} <span className="hm-try hm-try-d">{t('home.lead_try')}</span>
              <span className="hm-try hm-try-m">{t('home.lead_try_m')}</span>
            </p>
            <div className="hm-actions">
              <Link to="/paths" className="tn-btn tn-btn-primary hm-cta">{t('home.cta_learn')}</Link>
              <Link to="/playbook" className="tn-btn tn-btn-ghost hm-cta">{t('home.cta_tools')}</Link>
            </div>
            <p className="hm-note">
              {t('home.note')} {!isLoggedIn && <Link to="/join">{t('home.cta_join')}</Link>}
            </p>
          </div>

          <div className="hm-console">
            <TerminalHero ref={termRef} className="hm-term" />
            <div className="hm-chips" aria-label={t('home.chips')}>
              <span>{t('home.chips')}</span>
              {CHIPS.map((c) => (
                <button key={c} type="button" onClick={() => termRef.current?.run(c)}><code>{c}</code></button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <HomePaths />
      <LatestPractice />
      <TodayCommand />
      <LatestGuides />

      <HomeRack />

      <section className="hm-live" aria-labelledby="hm-live-title">
        <div className="hm-wrap">
          <header className="hm-sec-head">
            <h2 id="hm-live-title">{t('home.live_title')}</h2>
          </header>
          <div className="hm-live-grid">
            <PostsPanel />
            <StockPanel />
            <LottoPanel />
          </div>
          <WeatherPanel />
          <PartnerCard slot="home" />
        </div>
      </section>
    </div>
  );
};

export default MainPage;
