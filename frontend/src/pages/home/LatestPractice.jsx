import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// 홈 "현장에서 바로 쓰는 실무": 새 실무 절차서 4개 + 명령 연습 2개. 데이터는 첫 화면 파일에 넣지 않고 따로 받는다
const PB_COUNT = 4;
const DR_COUNT = 2;
const byDate = (a, b) => (b.date || '').localeCompare(a.date || '');
// 최신순으로 보되 분야가 겹치지 않게 골라 여러 분야가 보이게 한다
const pickVaried = (list, n) => {
  const seen = new Set();
  const out = [];
  for (const x of [...list].sort(byDate)) {
    if (out.length >= n) break;
    if (!seen.has(x.area)) { seen.add(x.area); out.push(x); }
  }
  return out;
};

const LatestPractice = () => {
  const { t } = useTranslation();
  const [list, setList] = useState(null);
  const [today, setToday] = useState(null); // 오늘의 장애: 날짜로 고르므로 하루 동안 같은 상황

  useEffect(() => {
    let alive = true;
    Promise.all([import('../../content/playbooks'), import('../../content/drills'), import('../../lib/rocky/incidentData')]).then(([{ PLAYBOOKS }, { DRILLS }, { INCIDENT_TITLES }]) => {
      if (!alive) return;
      const keys = Object.keys(INCIDENT_TITLES); const d = new Date();
      const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
      const key = keys[(day * 7) % keys.length];
      setToday({ key, title: INCIDENT_TITLES[key] });
      const pb = pickVaried(PLAYBOOKS, PB_COUNT).map((p) => ({ key: `pb-${p.slug}`, to: `/playbook/${p.slug}`, kind: 'pb', title: p.title, desc: p.desc, area: `playbook.areas.${p.area}` }));
      const dr = pickVaried(DRILLS.filter((d) => d.area !== 'basic'), DR_COUNT).map((d) => ({ key: `dr-${d.slug}`, to: `/drill/${d.slug}`, kind: 'dr', title: d.title, desc: d.desc, area: `drill.areas.${d.area}` }));
      setList([...pb, ...dr]);
    }).catch(() => { if (alive) setList([]); });
    return () => { alive = false; };
  }, []);

  if (list && !list.length) return null;
  return (
    <section className="hm-guides hm-practice" aria-labelledby="hm-practice-title">
      <div className="hm-wrap">
        <header className="hm-sec-head">
          <h2 id="hm-practice-title">{t('home.practice_title')}</h2>
          <span className="hm-practice-links">
            <Link to="/playbook" className="panel-more">{t('home.practice_pb')} →</Link>
            <Link to="/drill" className="panel-more">{t('home.practice_dr')} →</Link>
          </span>
        </header>
        <ul className="hm-guides-grid" aria-busy={!list}>
          {(list || Array.from({ length: PB_COUNT + DR_COUNT }, (_, i) => ({ key: `s${i}` }))).map((a) => (
            <li key={a.key}>
              {a.title ? (
                <Link to={a.to} className="hm-guide">
                  <span className={`hm-guide-tag ${a.kind === 'dr' ? 'ops' : ''}`}>{t(a.kind === 'dr' ? 'home.practice_dr_tag' : 'home.practice_pb_tag')} · {t(a.area)}</span>
                  <strong>{a.title}</strong>
                  <span className="hm-guide-desc">{a.desc}</span>
                </Link>
              ) : <span className="hm-guide is-skeleton" aria-hidden="true" />}
            </li>
          ))}
        </ul>
        <div className="hm-incident">
          <div>
            <b>{t('drill.incident_title')}</b>
            <span>{t('home.incident_desc')}</span>
            {today && <span className="hm-incident-today">{t('home.incident_today')} <b>{today.title}</b></span>}
          </div>
          <span className="hm-incident-btns">
            {today && <Link className="tn-btn tn-btn-primary" to={`/play/linux?cmd=${encodeURIComponent(`sudo -i; incident start ${today.key}`)}`}>{t('home.incident_today_go')}</Link>}
            <Link className={`tn-btn ${today ? 'tn-btn-ghost' : 'tn-btn-primary'}`} to={`/play/linux?cmd=${encodeURIComponent('sudo -i; incident start')}`}>{t('home.incident_random')}</Link>
            <Link className="hm-incident-all" to="/incident">{t('drill.incident_all')} →</Link>
          </span>
        </div>
      </div>
    </section>
  );
};

export default LatestPractice;
