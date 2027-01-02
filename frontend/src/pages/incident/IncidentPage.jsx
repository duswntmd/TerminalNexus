import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { INCIDENT_LIST } from '../../lib/rocky/incidentData';
import { readIncidentRecords } from '../../lib/incidentRecord';
import { CHANGE_EVENT } from '../../lib/learnSync';
import './Incident.css';

// 장애 대응 실전 모드 안내: 상황 목록, 접수 내용, 내 기록, 바로 시작 버튼. 풀이(힌트)는 접어 둔다.
const SITE = 'https://tnhub.kr';
const shellLink = (cmd) => `/play/linux?cmd=${encodeURIComponent(`sudo -i; ${cmd}`)}`;
const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}`;
const quote = (ticket) => (ticket.find((l) => l.startsWith('"')) || '').replace(/^"|"$/g, '');

const IncidentPage = () => {
  const { t } = useTranslation();
  const [rec, setRec] = useState(() => readIncidentRecords());
  useEffect(() => {
    const re = () => setRec(readIncidentRecords());
    window.addEventListener(CHANGE_EVENT, re); window.addEventListener('tn-learn-merged', re);
    return () => { window.removeEventListener(CHANGE_EVENT, re); window.removeEventListener('tn-learn-merged', re); };
  }, []);
  const [filter, setFilter] = useState('all');
  const solved = INCIDENT_LIST.filter((x) => rec[x.key]).length;
  // 쉬운 것부터. 필터: all | 1 | 2 | 3 | todo(안 푼 것)
  const shown = [...INCIDENT_LIST].sort((a, b) => a.level - b.level)
    .filter((x) => filter === 'all' || (filter === 'todo' ? !rec[x.key] : x.level === +filter));
  const FILTERS = [['all', t('incident.filter_all')], ['1', t('incident.level_1')], ['2', t('incident.level_2')], ['3', t('incident.level_3')], ['todo', t('incident.filter_todo')]];
  return (
    <div className="ic-page">
      <Helmet>
        <title>{t('incident.meta_title')}</title>
        <meta name="description" content={t('incident.meta_desc')} />
        <link rel="canonical" href={`${SITE}/incident`} />
      </Helmet>
      <header className="ic-head">
        <p className="ic-crumb"><Link to="/drill">{t('nav.drill.name')}</Link></p>
        <h1>{t('incident.title')}</h1>
        <p>{t('incident.subtitle')}</p>
        <ol className="ic-how">
          <li>{t('incident.how_1')}</li>
          <li>{t('incident.how_2')}</li>
          <li>{t('incident.how_3')}</li>
        </ol>
        <div className="ic-actions">
          <Link className="tn-btn tn-btn-primary" to={shellLink('incident start')}>{t('incident.random')}</Link>
          <Link className="tn-btn tn-btn-ghost" to={shellLink('incident exam')}>{t('incident.exam')}</Link>
          <Link className="ic-guide" to="/learn/incident-response-report">{t('incident.guide')} →</Link>
          <Link className="ic-guide" to="/paths#incident-ready">{t('incident.path')} →</Link>
          <span className="ic-progress">{t('incident.progress', { n: solved, total: INCIDENT_LIST.length })}</span>
        </div>
        {rec.exam && <p className="ic-exam-rec">{t('incident.exam_rec', { time: fmt(rec.exam.ms), hints: rec.exam.hints, n: rec.exam.n })}</p>}
      </header>
      <div className="ic-filter" role="group" aria-label={t('incident.filter_label')}>
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {label} <span className="ic-filter-n">{k === 'all' ? INCIDENT_LIST.length : k === 'todo' ? INCIDENT_LIST.length - solved : INCIDENT_LIST.filter((x) => x.level === +k).length}</span>
          </button>
        ))}
      </div>
      {!shown.length && <p className="ic-empty">{t('incident.filter_empty')}</p>}
      <ul className="ic-list">
        {shown.map((x) => {
          const r = rec[x.key];
          return (
            <li key={x.key} className={r ? 'ic-card done' : 'ic-card'}>
              <div className="ic-card-head">
                <h2>{r && <span className="ic-done" aria-label={t('incident.solved')}>✓ </span>}{x.title}</h2>
                <span className={`ic-level l${x.level}`}>{t(`incident.level_${x.level}`)}</span>
              </div>
              <p className="ic-quote">{quote(x.ticket)}</p>
              <code className="ic-cmd">incident start {x.key}</code>
              {r && <p className="ic-rec">{t('incident.rec', { n: r.n, time: fmt(r.ms), hints: r.hints, date: r.at })}</p>}
              <details className="ic-hints">
                <summary>{t('incident.hints')}</summary>
                <ol>{x.hints.map((h) => <li key={h}>{h}</li>)}</ol>
              </details>
              <div className="ic-card-actions">
                <Link className="tn-btn tn-btn-primary" to={shellLink(`incident start ${x.key}`)}>{t('incident.start')}</Link>
                <Link className="ic-drill" to={`/drill/${x.drill}`}>{t('incident.drill')} →</Link>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default IncidentPage;
