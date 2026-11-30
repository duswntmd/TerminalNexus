import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithAccessRaw } from '../../util/fetchUtil';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const num = (n) => (n ?? 0).toLocaleString('ko-KR');
const gb = (b) => `${(b / 1024 ** 3).toFixed(1)}GB`;
const mb = (b) => `${Math.round(b / 1024 ** 2).toLocaleString('ko-KR')}MB`;
const when = (v) => (v ? new Date(v).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const uptime = (s) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d}일 ${h}시간` : h ? `${h}시간 ${m}분` : `${m}분`;
};

/** 사용률 막대 (70% 넘으면 노랑, 90% 넘으면 빨강) */
const Meter = ({ label, ratio, text }) => {
  const pctv = Math.max(0, Math.min(1, ratio ?? 0)) * 100;
  const level = pctv >= 90 ? 'bad' : pctv >= 70 ? 'warn' : 'ok';
  return (
    <div className="ad-meter">
      <div className="ad-meter-head"><span>{label}</span><b>{text}</b></div>
      <div className="ad-meter-bar"><i className={level} style={{ width: `${pctv}%` }} /></div>
    </div>
  );
};

/* ── 서버 상태 ── */
export const ServerPanel = () => {
  const [s, setS] = useState(null);
  const [err, setErr] = useState(false);
  const load = useCallback(async () => {
    const res = await fetchWithAccessRaw(`${API}/admin/system`);
    if (res.ok) { setS(await res.json()); setErr(false); } else setErr(true);
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  if (err) return <p className="ad-error">서버 상태를 불러오지 못했어요.</p>;
  if (!s) return <p className="ad-empty">불러오는 중…</p>;
  const memUsed = s.memTotal ? s.memTotal - s.memFree : null;
  const diskUsed = s.diskTotal - s.diskFree;
  const hot = s.tempC != null && s.tempC >= 70;
  return (
    <>
      <div className="ad-cards">
        <div className="ad-card"><span>가동 시간</span><strong>{uptime(s.uptimeSec)}</strong><small>Java {s.java} · CPU {s.processors}개</small></div>
        <div className={`ad-card${s.dbOk ? '' : ' bad'}`}><span>데이터베이스</span><strong>{s.dbOk ? '정상' : '연결 안 됨'}</strong><small>10초마다 확인</small></div>
        <div className="ad-card"><span>실시간 접속</span><strong>{num(s.wsUsers)}</strong><small>채팅·게임에 연결된 로그인 사용자</small></div>
        <div className={`ad-card${hot ? ' warn' : ''}`}>
          <span>CPU 온도</span>
          <strong>{s.tempC != null ? `${s.tempC.toFixed(1)}℃` : '—'}</strong>
          <small>{s.tempC == null ? '이 서버에서는 읽을 수 없음' : hot ? '뜨거워요. 팬·환기를 확인하세요' : '정상 범위'}</small>
        </div>
      </div>
      <section className="ad-panel">
        <h2>자원 사용</h2>
        <div className="ad-meters">
          {s.cpu != null && s.cpu >= 0 && <Meter label="CPU (서버 전체)" ratio={s.cpu} text={`${Math.round(s.cpu * 100)}%${s.loadAvg >= 0 ? ` · 부하 ${s.loadAvg.toFixed(2)}` : ''}`} />}
          {memUsed != null && <Meter label="메모리 (서버 전체)" ratio={memUsed / s.memTotal} text={`${mb(memUsed)} / ${mb(s.memTotal)}`} />}
          <Meter label="자바 힙 (이 앱)" ratio={s.heapUsed / s.heapMax} text={`${mb(s.heapUsed)} / ${mb(s.heapMax)}`} />
          <Meter label="디스크 (/)" ratio={diskUsed / s.diskTotal} text={`${gb(diskUsed)} / ${gb(s.diskTotal)} (남은 ${gb(s.diskFree)})`} />
        </div>
      </section>
      <section className="ad-panel" style={{ marginTop: 16 }}>
        <h2>온라인 게임방</h2>
        <table className="ad-table">
          <thead><tr><th>게임</th><th>방</th><th>대국 중</th></tr></thead>
          <tbody>
            {s.rooms.map((r) => (
              <tr key={r.game}><td>{r.game}</td><td>{num(r.rooms)}</td><td>{num(r.playing)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
};

/* ── 게시판 관리: 최근 글·댓글 바로 삭제 ── */
export const BoardPanel = () => {
  const [posts, setPosts] = useState(null);
  const [comments, setComments] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(async () => {
    const [p, c] = await Promise.all([
      fetchWithAccessRaw(`${API}/freeboard?page=1&size=20`),
      fetchWithAccessRaw(`${API}/admin/comments/recent?size=30`),
    ]);
    setPosts(p.ok ? (await p.json()).dtoList || [] : []);
    setComments(c.ok ? await c.json() : []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const remove = async (url, what) => {
    if (!window.confirm(`${what}을(를) 지울까요? 되돌릴 수 없어요.`)) return;
    const res = await fetchWithAccessRaw(url, { method: 'DELETE' });
    setMsg(res.ok ? `${what}을(를) 지웠어요.` : '지우지 못했어요.');
    load();
  };

  return (
    <>
      {msg && <p className="ad-flash">{msg}</p>}
      <div className="ad-two">
        <section className="ad-panel">
          <h2>최근 글</h2>
          {!posts ? <p className="ad-empty">불러오는 중…</p> : posts.length === 0 ? <p className="ad-empty">글이 없어요.</p> : (
            <ul className="ad-items">
              {posts.map((p) => (
                <li key={p.id}>
                  <div className="ad-item-text">
                    <Link to={`/freeboard/${p.id}`} target="_blank">{p.title}</Link>
                    <small>{p.writerNickname} · {when(p.regDate)} · 조회 {num(p.viewCount)} · 댓글 {num(p.commentCount)}</small>
                  </div>
                  <button type="button" className="ad-del" onClick={() => remove(`${API}/freeboard/${p.id}`, `글 "${p.title}"`)}>삭제</button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="ad-panel">
          <h2>최근 댓글</h2>
          {!comments ? <p className="ad-empty">불러오는 중…</p> : comments.length === 0 ? <p className="ad-empty">댓글이 없어요.</p> : (
            <ul className="ad-items">
              {comments.map((c) => (
                <li key={c.id} className={c.deleted ? 'is-deleted' : ''}>
                  <div className="ad-item-text">
                    <span className="ad-comment">{c.deleted ? '(삭제된 댓글)' : `${c.reply ? '↳ ' : ''}${c.comment}`}</span>
                    <small>{c.writer} · {when(c.regDate)} · <Link to={`/freeboard/${c.boardId}`} target="_blank">{c.boardTitle}</Link></small>
                  </div>
                  {!c.deleted && <button type="button" className="ad-del" onClick={() => remove(`${API}/freeboard/${c.boardId}/comments/${c.id}`, '댓글')}>삭제</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
};

/* ── 사이트 공지 띠 ── */
export const NoticePanel = () => {
  const [form, setForm] = useState({ message: '', level: 'info', active: false });
  const [saved, setSaved] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    (async () => {
      const res = await fetchWithAccessRaw(`${API}/admin/notice`);
      if (res.ok) {
        const n = await res.json();
        setForm({ message: n.message || '', level: n.level || 'info', active: !!n.active });
        setSaved(n);
      }
    })();
  }, []);

  const save = async (active) => {
    const res = await fetchWithAccessRaw(`${API}/admin/notice`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, active }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setSaved(body);
      setForm((f) => ({ ...f, active }));
      setMsg(active ? '공지를 띄웠어요. 모든 방문자 화면 맨 위에 보여요.' : '공지를 내렸어요.');
    } else setMsg(body.message || '저장하지 못했어요.');
  };

  return (
    <section className="ad-panel">
      <h2>사이트 공지 띠</h2>
      <p className="ad-note" style={{ marginTop: 0 }}>점검 예정, 새 기능 안내처럼 모든 방문자에게 알릴 말을 사이트 맨 위에 띄웁니다. 방문자는 ✕로 닫을 수 있고, 내용을 바꾸면 다시 보여요.</p>
      <textarea className="ad-textarea" maxLength={300} rows={3} value={form.message} placeholder="예: 12월 5일(금) 새벽 2시~3시 서버 점검이 있어요."
        onChange={(e) => setForm({ ...form, message: e.target.value })} />
      <div className="ad-row">
        <label><input type="radio" name="level" checked={form.level === 'info'} onChange={() => setForm({ ...form, level: 'info' })} /> 안내 (노랑)</label>
        <label><input type="radio" name="level" checked={form.level === 'warn'} onChange={() => setForm({ ...form, level: 'warn' })} /> 점검·주의 (빨강)</label>
        <span className="ad-count">{form.message.length} / 300</span>
      </div>
      {form.message.trim() && (
        <div className={`tn-notice is-${form.level} ad-preview`}><span>{form.message.trim()}</span></div>
      )}
      <div className="ad-row">
        <button type="button" className="ad-btn primary" onClick={() => save(true)}>{saved?.active ? '공지 고치기' : '공지 띄우기'}</button>
        {saved?.active && <button type="button" className="ad-btn" onClick={() => save(false)}>공지 내리기</button>}
        <span className="ad-count">{saved?.active ? `지금 표시 중 · ${when(saved.updatedAt)}` : '지금 표시하는 공지 없음'}</span>
      </div>
      {msg && <p className="ad-flash">{msg}</p>}
    </section>
  );
};
