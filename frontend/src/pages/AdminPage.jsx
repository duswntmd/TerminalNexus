import React, { useCallback, useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchWithAccessRaw } from '../util/fetchUtil';
import { ServerPanel, BoardPanel, NoticePanel } from './admin/AdminPanels';
import { LyricQuizPanel } from './admin/LyricQuizPanel';
import { ContentPanel } from './admin/ContentPanel';
import { DonationPanel } from './admin/DonationPanel';
import './AdminPage.css';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const num = (n) => (n ?? 0).toLocaleString('ko-KR');

/** 지난 30일 막대: 방문자(진한 막대)와 조회 수(옅은 막대) */
const DailyChart = ({ daily }) => {
  const max = Math.max(1, ...daily.map((d) => d.views), ...daily.map((d) => d.visitors));
  return (
    <div className="ad-chart" role="img" aria-label="최근 30일 방문자와 조회 수">
      {daily.map((d, i) => {
        const date = new Date(`${d.day}T00:00:00`);
        const label = `${date.getMonth() + 1}/${date.getDate()}`;
        const weekend = date.getDay() === 0 || date.getDay() === 6;
        return (
          <div key={d.day} className={`ad-col${i === daily.length - 1 ? ' is-today' : ''}`} title={`${d.day} 방문자 ${d.visitors}명 · 조회 ${d.views}회`}>
            <div className="ad-bars">
              <i className="views" style={{ height: `${(d.views / max) * 100}%` }} />
              <i className="visitors" style={{ height: `${(d.visitors / max) * 100}%` }} />
            </div>
            <span className={`ad-day${weekend ? ' weekend' : ''}`}>{i % 5 === 4 || i === daily.length - 1 ? label : ''}</span>
          </div>
        );
      })}
    </div>
  );
};

const PageList = ({ title, pages }) => (
  <section className="ad-panel">
    <h2>{title}</h2>
    {pages.length === 0 ? <p className="ad-empty">아직 기록이 없어요.</p> : (
      <ol className="ad-pages">
        {pages.map((p) => (
          <li key={p.path}>
            {p.path === '/_other'
              ? <span title="하루 새 경로 기록 한도(3000개)를 넘은 조회를 모은 줄입니다. 많으면 누군가 아무 경로나 보내고 있을 수 있어요.">그 밖의 경로 (한도 초과)</span>
              : <a href={p.path} target="_blank" rel="noreferrer">{p.path}</a>}
            <b>{num(p.views)}</b>
          </li>
        ))}
      </ol>
    )}
  </section>
);

const TABS = [['visits', '방문 통계'], ['content', '콘텐츠'], ['server', '서버 상태'], ['board', '게시판 관리'], ['notice', '공지'], ['donation', '후원'], ['lyrics', '가사 퀴즈']];

const AdminPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  // 탭은 주소의 #값을 따른다 (관리자 바의 바로가기로도 바뀜)
  const { hash } = useLocation();
  const tab = TABS.some(([k]) => k === hash.slice(1)) ? hash.slice(1) : 'visits';
  const pick = (k) => navigate(`#${k}`, { replace: true });
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    const res = await fetchWithAccessRaw(`${API}/admin/stats`);
    if (res.ok) { setData(await res.json()); setError(false); } else setError(true);
  }, []);

  useEffect(() => {
    if (user === null) return; // 사용자 정보 불러오는 중
    if (user.role !== 'ROLE_ADMIN') {
      navigate('/');
      return undefined;
    }
    load();
    const timer = setInterval(load, 60000); // 1분마다 새로고침
    return () => clearInterval(timer);
  }, [user, navigate, load]);

  if (user === null || user.role !== 'ROLE_ADMIN') {
    return <div className="ad-page"><p className="ad-empty">확인하는 중…</p></div>;
  }

  const v = data?.visits;
  const t = data?.totals;
  const diff = v ? v.today - v.yesterday : 0;

  return (
    <div className="ad-page">
      <Helmet>
        <title>관리자 - TerminalNexus</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div className="ad-head">
        <h1>관리자 대시보드</h1>
        <div className="ad-head-actions">
          <button type="button" className="ad-btn" onClick={load}>새로고침</button>
          <Link className="ad-btn primary" to="/admin/users">회원 관리</Link>
        </div>
      </div>

      <div className="ad-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-active' : ''} onClick={() => pick(k)}>{label}</button>
        ))}
      </div>

      {tab === 'content' && <ContentPanel />}
      {tab === 'server' && <ServerPanel />}
      {tab === 'board' && <BoardPanel />}
      {tab === 'notice' && <NoticePanel />}
      {tab === 'donation' && <DonationPanel />}
      {tab === 'lyrics' && <LyricQuizPanel />}

      {tab === 'visits' && error && <p className="ad-error">통계를 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.</p>}
      {tab === 'visits' && !data && !error && <p className="ad-empty">불러오는 중…</p>}

      {tab === 'visits' && v && (
        <>
          <div className="ad-cards">
            <div className="ad-card accent">
              <span>오늘 방문자</span>
              <strong>{num(v.today)}</strong>
              <small>어제 {num(v.yesterday)}명 · {diff >= 0 ? `+${num(diff)}` : `−${num(-diff)}`}</small>
            </div>
            <div className="ad-card">
              <span>오늘 페이지 조회</span>
              <strong>{num(v.todayViews)}</strong>
              <small>사람당 {v.today ? (v.todayViews / v.today).toFixed(1) : 0}쪽</small>
            </div>
            <div className="ad-card">
              <span>이번 달 방문</span>
              <strong>{num(v.thisMonth)}</strong>
              <small>지난달 {num(v.lastMonth)}</small>
            </div>
            <div className="ad-card">
              <span>최근 30일 조회</span>
              <strong>{num(v.last30Views)}</strong>
              <small>하루 평균 {num(Math.round(v.last30Views / 30))}</small>
            </div>
          </div>

          <section className="ad-panel">
            <div className="ad-panel-head">
              <h2>최근 30일</h2>
              <div className="ad-legend"><i className="visitors" />방문자 <i className="views" />조회</div>
            </div>
            <DailyChart daily={v.daily} />
          </section>

          <div className="ad-two">
            <PageList title="오늘 많이 본 페이지" pages={v.topToday} />
            <PageList title="최근 30일 많이 본 페이지" pages={v.top30} />
          </div>

          <div className="ad-cards small">
            <div className="ad-card"><span>회원</span><strong>{num(t.users)}</strong></div>
            <div className="ad-card"><span>게시글</span><strong>{num(t.posts)}</strong></div>
            <div className="ad-card"><span>댓글</span><strong>{num(t.comments)}</strong></div>
          </div>

          <p className="ad-note">
            방문자는 같은 날 같은 사람을 한 번만 셉니다(IP 원본은 저장하지 않음). 이번 달 방문은 날마다 센 방문자를 더한 값이라
            여러 날 온 사람은 여러 번 들어갑니다. 검색엔진 로봇과 관리자 화면은 세지 않고, 서버를 다시 켠 날은 조금 더 많게 나올 수 있어요.
          </p>
        </>
      )}
    </div>
  );
};

export default AdminPage;
