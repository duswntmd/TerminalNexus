import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { PLAYBOOKS } from '../../content/playbooks';
import { DRILLS } from '../../content/drills';
import { PATHS } from '../../content/paths';
import { pathDoneMap } from '../../lib/pathProgress';
import { readIncidentRecords } from '../../lib/incidentRecord';
import { INCIDENT_TITLES } from '../../lib/rocky/incidentData';
import { readBookmarks, toggleBookmark } from '../../lib/bookmarks';
import { lastSynced, pullAndMerge } from '../../lib/learnSync';
import { useAuth } from '../../context/AuthContext';
import OfflineBox from '../../components/OfflineBox';
import './MyLearn.css';

const read = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };

const snapshot = () => ({
  bookmarks: readBookmarks(),
  playbooks: PLAYBOOKS.map((p) => ({ p, done: read(`tn.playbook.${p.slug}`, []).length, plan: !!localStorage.getItem(`tn.playbook.plan.${p.slug}`) }))
    .filter((x) => x.done > 0 || x.plan),
  incidents: Object.entries(readIncidentRecords()).filter(([k]) => INCIDENT_TITLES[k]).map(([k, r]) => ({ k, r })),
  exam: readIncidentRecords().exam || null,
  paths: PATHS.filter((p) => pathDoneMap()[p.slug]).map((p) => ({ p, at: pathDoneMap()[p.slug] })),
  drills: DRILLS.map((d) => ({ d, prog: read(`tn.drill.${d.slug}`, {}) })).filter((x) => Object.keys(x.prog).length > 0),
});

const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}`;

/** 내 학습: 저장한 글, 진행 중인 절차서, 명령 연습 기록. 로그인하면 계정에 함께 저장된다 */
const MyLearnPage = () => {
  const { t } = useTranslation();
  const { isLoggedIn, user } = useAuth();
  const [snap, setSnap] = useState(snapshot);
  const [syncState, setSyncState] = useState('');
  useEffect(() => {
    const re = () => setSnap(snapshot());
    window.addEventListener('tn-learn-merged', re);
    window.addEventListener('tn-learn-change', re);
    return () => { window.removeEventListener('tn-learn-merged', re); window.removeEventListener('tn-learn-change', re); };
  }, []);
  const syncNow = async () => {
    setSyncState('busy');
    try { setSyncState((await pullAndMerge(user?.username)) ? 'ok' : 'fail'); } catch { setSyncState('fail'); }
  };
  const synced = lastSynced();
  const empty = !snap.bookmarks.length && !snap.playbooks.length && !snap.drills.length && !snap.paths.length && !snap.incidents.length && !snap.exam;

  return (
    <div className="my-page">
      <Helmet>
        <title>{`${t('my.title')} | TerminalNexus`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <header className="my-head">
        <h1>{t('my.title')}</h1>
        <p>{t('my.desc')}</p>
        {isLoggedIn ? (
          <div className="my-sync">
            <span className="tn-led" aria-hidden="true" />
            <span>{synced ? t('my.synced_at', { at: new Date(synced).toLocaleString() }) : t('my.synced_never')}</span>
            <button type="button" className="tn-btn tn-btn-ghost" onClick={syncNow} disabled={syncState === 'busy'}>{t('my.sync_now')}</button>
            {syncState === 'ok' && <span className="my-ok">{t('my.sync_ok')}</span>}
            {syncState === 'fail' && <span className="my-fail">{t('my.sync_fail')}</span>}
          </div>
        ) : (
          <div className="my-sync guest">
            <span>{t('my.guest')}</span>
            <Link to="/login" state={{ from: { pathname: '/my' } }} className="tn-btn tn-btn-primary">{t('header.login')}</Link>
          </div>
        )}
      </header>

      <OfflineBox />

      {empty && (
        <div className="my-empty">
          <p>{t('my.empty')}</p>
          <div><Link to="/playbook">{t('nav.playbook.name')}</Link><Link to="/drill">{t('nav.drill.name')}</Link><Link to="/learn">{t('nav.learn.name')}</Link></div>
        </div>
      )}

      {(snap.incidents.length > 0 || snap.exam) && (
        <section className="my-sec">
          <h2>{t('my.incidents')} <span>{snap.incidents.length}/{Object.keys(INCIDENT_TITLES).length}</span></h2>
          <ul className="my-paths">
            {snap.exam && <li key="exam"><b>{t('my.incident_exam')}</b><span>{t('my.incident_rec', { n: snap.exam.n, time: fmt(snap.exam.ms), hints: snap.exam.hints, date: snap.exam.at })}</span></li>}
            {snap.incidents.map(({ k, r }) => <li key={k}><b>{INCIDENT_TITLES[k]}</b><span>{t('my.incident_rec', { n: r.n, time: fmt(r.ms), hints: r.hints, date: r.at })}</span></li>)}
          </ul>
          <p className="my-more"><Link to={`/play/linux?cmd=${encodeURIComponent('sudo -i; incident start')}`}>{t('drill.incident_go')} →</Link> · <Link to="/incident">{t('drill.incident_all')} →</Link></p>
        </section>
      )}

      {snap.paths.length > 0 && (
        <section className="my-sec">
          <h2>{t('my.paths_done')} <span>{snap.paths.length}</span></h2>
          <ul className="my-paths">
            {snap.paths.map(({ p, at }) => <li key={p.slug}><Link to={`/paths#${p.slug}`}>{p.title}</Link><span>{t('paths.done_at', { date: at })}</span></li>)}
          </ul>
        </section>
      )}

      {snap.bookmarks.length > 0 && (
        <section className="my-sec">
          <h2>{t('my.bookmarks')} <span>{snap.bookmarks.length}</span></h2>
          <ul className="my-list">
            {snap.bookmarks.map((b) => (
              <li key={b.path}>
                <Link to={b.path}><em>{t(`my.kind_${b.kind || 'learn'}`)}</em>{b.title}</Link>
                <button type="button" aria-label={t('my.remove')} onClick={() => { toggleBookmark(b); setSnap(snapshot()); }}>×</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {snap.playbooks.length > 0 && (
        <section className="my-sec">
          <h2>{t('my.playbooks')} <span>{snap.playbooks.length}</span></h2>
          <ul className="my-list">
            {snap.playbooks.map(({ p, done, plan }) => (
              <li key={p.slug}>
                <Link to={`/playbook/${p.slug}`}>
                  {p.title}
                  <span className="my-bar" aria-label={t('playbook.progress', { done, total: p.steps.length })}>
                    <i style={{ width: `${Math.round((done / p.steps.length) * 100)}%` }} />
                  </span>
                  <small>{t('playbook.progress', { done, total: p.steps.length })}{plan ? ` · ${t('my.has_plan')}` : ''}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {snap.drills.length > 0 && (
        <section className="my-sec">
          <h2>{t('my.drills')} <span>{snap.drills.length}</span></h2>
          <ul className="my-list">
            {snap.drills.map(({ d, prog }) => (
              <li key={d.slug}>
                <Link to={`/drill/${d.slug}`}>
                  {d.title}
                  <small>
                    {[1, 2, 3].map((l) => <span key={l} className={prog[`l${l}`] ? 'my-star on' : 'my-star'}>★</span>)}
                    {[1, 2, 3].filter((l) => prog[`l${l}`]).map((l) => ` ${t('my.level', { n: l })} ${fmt(prog[`l${l}`].ms)}`).join(' ·')}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default MyLearnPage;
