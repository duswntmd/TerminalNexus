import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ARTICLES } from '../../content/articles';
import { PLAYBOOKS } from '../../content/playbooks';
import { DRILLS } from '../../content/drills';
import { TOOL_IDS } from '../../content/searchIndex';
import { HIDDEN_PATHS } from '../../nav';
import { STALE_DAYS, auditContent } from './contentAudit';
import { fetchWithAccessRaw } from '../../util/fetchUtil';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const HOWTO = [
  ['학습 글', 'frontend/src/content/articles.js · linuxArticles.js · opsArticles.js', 'npm test (content-test: 1500자 이상, 링크 확인)'],
  ['실무 절차서', 'frontend/src/content/playbooks.js · playbooks-field.js', 'npm test (playbook-test: 사설 IP·위험 명령 검사)'],
  ['명령 연습', 'frontend/src/content/drills.js', 'npm test (rocky-test: 셸에서 실제 실행)'],
  ['메뉴·숨김', 'frontend/src/nav.js (hidden: true, HIDDEN_PATHS)', 'npm run build 후 sitemap 확인'],
];

export const ContentPanel = () => {
  const { issues, stale, recent } = useMemo(auditContent, []);
  const [sync, setSync] = useState(null);
  useEffect(() => {
    fetchWithAccessRaw(`${API}/admin/learn-stats`).then((r) => (r.ok ? r.json() : null)).then(setSync).catch(() => setSync(null));
  }, []);
  const stat = (n, label) => <div className="ad-stat"><b>{n}</b><span>{label}</span></div>;
  return (
    <>
      <div className="ad-stats">
        {stat(ARTICLES.length, '학습 글')}
        {stat(PLAYBOOKS.length, '실무 절차서')}
        {stat(DRILLS.length, '명령 연습')}
        {stat(TOOL_IDS.length, '도구')}
        {stat(sync ? sync.users : '-', '계정 저장 회원')}
        {stat(sync ? sync.activeWeek : '-', '7일 안에 저장')}
      </div>

      <section className="ad-panel">
        <h2>점검 필요 <small>{issues.length}건</small></h2>
        {issues.length === 0 ? <p className="ad-empty">연결이 끊긴 곳이 없습니다.</p> : (
          <ul className="ad-list">
            {issues.map((x, i) => <li key={i}><Link to={x.path}>{x.title}</Link><span>{x.what}</span></li>)}
          </ul>
        )}
      </section>

      <div className="ad-two">
        <section className="ad-panel">
          <h2>최근 추가</h2>
          <ul className="ad-list">
            {recent.map((x) => <li key={x.path}><Link to={x.path}>{x.title}</Link><span>{x.kind} · {x.date}</span></li>)}
          </ul>
        </section>
        <section className="ad-panel">
          <h2>다시 볼 때 된 것 <small>{STALE_DAYS}일 넘게 안 고침 · {stale.length}건</small></h2>
          {stale.length === 0 ? <p className="ad-empty">없습니다. 고치면 콘텐츠에 updated: 'YYYY-MM-DD' 를 넣어 주세요.</p> : (
            <ul className="ad-list">
              {stale.slice(0, 20).map((x) => <li key={x.path}><Link to={x.path}>{x.title}</Link><span>{x.kind} · {x.updated || x.date}</span></li>)}
            </ul>
          )}
        </section>
      </div>

      <section className="ad-panel">
        <h2>콘텐츠 고치는 곳</h2>
        <table className="ad-table ad-table-left">
          <thead><tr><th>종류</th><th>파일</th><th>고친 뒤</th></tr></thead>
          <tbody>{HOWTO.map(([a, b, c]) => <tr key={a}><td>{a}</td><td><code>{b}</code></td><td>{c}</td></tr>)}</tbody>
        </table>
        <p className="ad-note">dev 에 올리고 확인한 뒤 main 에 합치면 Jenkins 가 배포하고 검색엔진에 알립니다(IndexNow). 숨긴 주소: {HIDDEN_PATHS.join(', ')}</p>
      </section>
    </>
  );
};
