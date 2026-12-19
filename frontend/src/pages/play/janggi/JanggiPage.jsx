import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LocalGame from './LocalGame.jsx';
import OnlineJanggi from './OnlineJanggi.jsx';
import './Janggi.css';

const MODES = ['ai', 'local', 'online'];

const JanggiPage = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const mode = MODES.includes(params.get('mode')) ? params.get('mode') : 'ai';
  const rules = t('janggi.rules', { returnObjects: true });

  return (
    <div className="jg-page">
      <Helmet>
        <title>{t('janggi.meta_title')}</title>
        <meta name="description" content={t('janggi.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/play/janggi" />
      </Helmet>

      <div className="jg-container">
        <div className="jg-header">
          <h1 className="jg-title">♟️ {t('janggi.title')}</h1>
          <div className="jg-tabs" role="tablist">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={`jg-tab${mode === m ? ' is-active' : ''}`}
                onClick={() => setParams({ mode: m })}
              >
                {t(`janggi.modes.${m}`)}
              </button>
            ))}
          </div>
        </div>

        {mode === 'online' ? <OnlineJanggi /> : <LocalGame mode={mode} />}

        <details className="jg-panel" style={{ marginTop: 24 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('janggi.rules_title')}</summary>
          <ul style={{ margin: '12px 0 0', paddingLeft: 20, lineHeight: 1.8, color: '#d4d4d8', fontSize: '0.9rem' }}>
            {Array.isArray(rules) && rules.map(([name, desc]) => <li key={name}><b>{name}</b>: {desc}</li>)}
            {['check', 'bikjang', 'score'].map((k) => (
              <li key={k}><b>{t(`janggi.term_${k}`)}</b>: <span dangerouslySetInnerHTML={{ __html: t(`janggi.rule_${k}`) }} /></li>
            ))}
          </ul>
        </details>
        <Link className="tn-guide-link" to="/rules/janggi-guide">{t('janggi.guide_link')} →</Link>
      </div>
    </div>
  );
};

export default JanggiPage;
