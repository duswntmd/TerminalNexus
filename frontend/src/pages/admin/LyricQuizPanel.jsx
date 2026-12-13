import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithAccessRaw } from '../../util/fetchUtil';
import { createClipPlayer } from '../../util/youtubePlayer';
import { pickWrong, wrongCandidates } from '../play/lyrics/choiceMaker';
import LyricBulkImport from './LyricBulkImport';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const EMPTY = { youtube: '', startSec: '', endSec: '', title: '', artist: '', lyric: '', wrong: ['', '', '', ''], enabled: true, channel: '' };
const KIND_LABEL = { sound: '소리 비슷한 말', meaning: '뜻 비슷한 말', grammar: '조사·어미 바꾸기', soundOnly: '소리만 비슷 (말이 안 될 수 있음)' };
const VERDICT = { ok: 'is-ok', check: 'is-check', warn: 'is-warn', blocked: 'is-warn', missing: 'is-warn' };

/** "1:23" 또는 "83" → 초 */
const toSec = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);
  const m = s.match(/^(\d+):([0-5]?\d)$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const answerOf = (lyric) => (lyric.match(/\[([^\]]+)\]/) || [])[1]?.trim() || '';

/* ── 노래 가사 맞히기 문제 관리 ── */
export const LyricQuizPanel = () => {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState(null);
  const [msg, setMsg] = useState(null);
  const [video, setVideo] = useState(null);     // 영상 채널 확인 결과
  const [checking, setChecking] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [previewing, setPreviewing] = useState(null);
  const formRef = useRef(null);
  const previewEl = useRef(null);
  const preview = useRef(null);

  const load = useCallback(async () => {
    const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz`);
    if (res.ok) setItems(await res.json());
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => preview.current?.destroy(), []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setWrong = (i, v) => setForm((f) => ({ ...f, wrong: f.wrong.map((w, k) => (k === i ? v : w)) }));
  const answer = answerOf(form.lyric);

  const cands = answer ? wrongCandidates(answer) : null;

  const suggest = () => {
    if (!answer) { setMsg('가사에서 정답을 [대괄호]로 먼저 감싸 주세요.'); return; }
    const used = new Set(form.wrong.map((w) => w.trim()).filter(Boolean));
    const picks = pickWrong(answer, 12).filter((p) => !used.has(p));
    if (!picks.length) { setMsg('자동으로 만들 오답이 없어요. 직접 적어 주세요.'); return; }
    // 이미 적어 둔 칸은 두고 빈칸만 채운다
    let k = 0;
    setForm((f) => ({ ...f, wrong: f.wrong.map((w) => (w.trim() ? w : picks[k++] || '')) }));
    setMsg(null);
  };

  // 후보를 누르면 빈 오답 칸(없으면 마지막 칸)에 넣는다
  const takeCand = (v) => setForm((f) => {
    if (f.wrong.includes(v)) return f;
    const i = f.wrong.findIndex((w) => !w.trim());
    const at = i >= 0 ? i : 3;
    return { ...f, wrong: f.wrong.map((w, k) => (k === at ? v : w)) };
  });

  const checkVideo = async () => {
    if (!form.youtube.trim()) return;
    setChecking(true);
    try {
      const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz/video?url=${encodeURIComponent(form.youtube.trim())}`);
      const r = await res.json().catch(() => ({}));
      if (!res.ok) { setVideo({ verdict: 'warn', note: r.message || '영상을 확인하지 못했어요.' }); return; }
      setVideo(r);
      setForm((f) => ({ ...f, channel: r.channel || '' }));
    } finally { setChecking(false); }
  };

  const listen = async () => {
    const start = toSec(form.startSec);
    const end = toSec(form.endSec);
    const id = (form.youtube.match(/(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/) || [])[1]
      || (/^[\w-]{11}$/.test(form.youtube.trim()) ? form.youtube.trim() : null);
    if (!id || start == null || end == null || end <= start) { setMsg('유튜브 주소와 시작·끝 시각을 먼저 확인해 주세요.'); return; }
    try {
      if (!preview.current) preview.current = await createClipPlayer(previewEl.current, { width: 320, height: 180 });
      preview.current.playClip(id, start, end);
      setMsg(null);
    } catch (e) { setMsg(e.message); }
  };

  const save = async () => {
    if (video && (video.verdict === 'blocked' || video.verdict === 'missing')) { setMsg(video.note); return; }
    if (video?.verdict === 'warn' && !window.confirm(`${video.note}\n그래도 저장할까요?`)) return;
    const body = {
      youtube: form.youtube, startSec: toSec(form.startSec), endSec: toSec(form.endSec),
      title: form.title, artist: form.artist, lyric: form.lyric, wrongChoices: form.wrong, enabled: form.enabled, channel: form.channel,
    };
    const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz${editId ? `/${editId}` : ''}`, {
      method: editId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg(r.message || '저장하지 못했어요.'); return; }
    setMsg(editId ? '수정했어요.' : '추가했어요. 이어서 다음 곡을 넣을 수 있어요.');
    if (editId) setShowForm(false);
    setForm(EMPTY);
    setEditId(null);
    setVideo(null);
    load();
  };

  const edit = (it) => {
    setEditId(it.id);
    setForm({
      youtube: `https://www.youtube.com/watch?v=${it.youtubeId}`, startSec: mmss(it.startSec), endSec: mmss(it.endSec),
      title: it.title, artist: it.artist, lyric: it.lyric, wrong: [...it.wrongChoices, '', '', '', ''].slice(0, 4), enabled: it.enabled, channel: it.channel || '',
    });
    setVideo(null);
    setMsg(null);
  };

  const remove = async (it) => {
    if (!window.confirm(`"${it.title}" 문제를 지울까요? 되돌릴 수 없어요.`)) return;
    const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz/${it.id}`, { method: 'DELETE' });
    if (res.ok) { setMsg('지웠어요.'); if (editId === it.id) { setEditId(null); setForm(EMPTY); setShowForm(false); } load(); }
    else setMsg('지우지 못했어요.');
  };

  const toggle = async (it) => {
    const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz/${it.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ youtube: it.youtubeId, startSec: it.startSec, endSec: it.endSec, title: it.title, artist: it.artist, lyric: it.lyric, wrongChoices: it.wrongChoices, enabled: !it.enabled, channel: it.channel }),
    });
    if (res.ok) load();
  };

  const inp = (k, ph, extra = {}) => (
    <input className="ad-input" value={form[k]} placeholder={ph} onChange={(e) => set(k, e.target.value)} {...extra} />
  );

  const shown = items.filter((it) => {
    const k = q.trim().toLowerCase();
    return !k || `${it.title} ${it.artist} ${it.lyric} ${it.channel || ''}`.toLowerCase().includes(k);
  });
  const allChecked = shown.length > 0 && shown.every((it) => picked.has(it.id));
  const toggleAll = () => setPicked(allChecked ? new Set() : new Set(shown.map((it) => it.id)));
  const togglePick = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const removeMany = async () => {
    const ids = [...picked];
    if (!ids.length) return;
    if (!window.confirm(`고른 ${ids.length}곡을 지울까요? 되돌릴 수 없어요. (잠시 빼려면 '끄기'를 쓰세요)`)) return;
    let ok = 0;
    for (const id of ids) {
      const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz/${id}`, { method: 'DELETE' });
      if (res.ok) ok++;
    }
    setPicked(new Set());
    setMsg(`${ok}곡을 지웠어요.`);
    if (ids.includes(editId)) closeForm();
    load();
  };

  const playRow = async (it) => {
    try {
      if (!preview.current) preview.current = await createClipPlayer(previewEl.current, { width: 320, height: 180 });
      setPreviewing(it.id);
      preview.current.playClip(it.youtubeId, it.startSec, it.endSec, () => setPreviewing(null));
    } catch (e) { setMsg(e.message); }
  };

  const openAdd = () => { setEditId(null); setForm(EMPTY); setVideo(null); setMsg(null); setShowForm(true); setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  const closeForm = () => { setShowForm(false); setEditId(null); setForm(EMPTY); setVideo(null); };

  const enabledCount = items.filter((i) => i.enabled).length;
  const songCount = new Set(items.filter((i) => i.enabled).map((i) => i.title.trim())).size;
  const lyricCount = items.filter((i) => i.enabled && /\[[^\]]+\]/.test(i.lyric)).length;

  return (
    <section className="ad-panel">
      <h2>노래 가사 맞히기 <small className="ad-count">곡 {songCount}개 · 빈칸 가사 문제 {lyricCount}개 · 사용 중 {enabledCount}/{items.length} · <Link to="/play/lyrics">게임 열기</Link></small></h2>
      <p className="ad-note" style={{ marginTop: 0 }}>
        <b>가수·소속사 공식 채널의 뮤직비디오</b>처럼 노래만 나오는 영상을 쓰세요(방송·커버는 다른 목소리가 섞여요).
        곡 제목 맞히기는 서로 다른 곡이 5곡 이상, 빈칸 가사는 가사 한 줄을 넣은 곡이 1개 이상 있으면 시작돼요.
      </p>

      {/* 도구 줄 */}
      <div className="lq-admin-toolbar">
        <button type="button" className="ad-btn primary" onClick={openAdd}>+ 곡 추가</button>
        <button type="button" className={`ad-btn ${showBulk ? 'is-on' : ''}`} onClick={() => setShowBulk((v) => !v)}>여러 곡 한꺼번에 추가</button>
        <input className="ad-input lq-admin-search" value={q} placeholder="곡 제목·가수·가사 검색" onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="ad-btn danger" onClick={removeMany} disabled={!picked.size}>선택 삭제{picked.size ? ` (${picked.size})` : ''}</button>
      </div>
      {msg && !showForm && <p className="ad-flash">{msg}</p>}

      {showBulk && <LyricBulkImport onDone={load} />}

      {/* 추가·수정 폼 */}
      {showForm && (
        <div className="lq-admin-form" ref={formRef}>
          <div className="lq-admin-form-head">
            <h3 className="lq-admin-h3">{editId ? `곡 수정 · ${form.title || ''}` : '곡 추가'}</h3>
            <button type="button" className="ad-btn" onClick={closeForm}>닫기</button>
          </div>
          <div className="lq-admin-grid">
            <label>유튜브 주소 {inp('youtube', 'https://www.youtube.com/watch?v=...', { onBlur: checkVideo, onChange: (e) => { set('youtube', e.target.value); setVideo(null); } })}</label>
            <label>시작 {inp('startSec', '1:05', { inputMode: 'numeric' })}</label>
            <label>끝 {inp('endSec', '1:20', { inputMode: 'numeric' })}</label>
            <label>곡 제목 {inp('title', '곡 제목')}</label>
            <label>가수 {inp('artist', '가수')}</label>
          </div>
          {(video || checking) && (
            <p className={`lq-admin-video ${video ? VERDICT[video.verdict] || '' : ''}`}>
              {checking ? '영상 확인 중…' : (
                <>
                  {video.channel && <>채널 <b>{video.channel}</b> · {video.title}<br /></>}
                  {video.note}
                </>
              )}
            </p>
          )}
          <label className="lq-admin-full">가사 한 줄 (정답을 [대괄호]로) — 비우면 <b>곡 제목 맞히기</b>에만 나와요
            {inp('lyric', '예: 창문을 열면 [아침] 햇살이')}
          </label>
          {form.lyric.trim() && (
            <div className="lq-admin-wrong">
              <span>정답: <b>{answer || '—'}</b></span>
              {form.wrong.map((w, i) => (
                <input key={i} className="ad-input" value={w} placeholder={`오답 ${i + 1}`} onChange={(e) => setWrong(i, e.target.value)} />
              ))}
            </div>
          )}
          {cands && (
            <div className="lq-admin-cands">
              {Object.entries(KIND_LABEL).map(([k, label]) => cands[k].length > 0 && (
                <div key={k}>
                  <span>{label}</span>
                  {cands[k].slice(0, k === 'soundOnly' ? 6 : 12).map((v) => (
                    <button key={v} type="button" className={`lq-cand ${form.wrong.includes(v) ? 'is-used' : ''}`} onClick={() => takeCand(v)}>{v}</button>
                  ))}
                </div>
              ))}
            </div>
          )}
          <div className="ad-row">
            {form.lyric.trim() && <button type="button" className="ad-btn" onClick={suggest}>헷갈리는 오답 채우기</button>}
            <button type="button" className="ad-btn" onClick={checkVideo} disabled={checking}>영상 확인</button>
            <button type="button" className="ad-btn" onClick={listen}>구간 미리 듣기</button>
            <label><input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} /> 게임에 사용</label>
            <button type="button" className="ad-btn primary" onClick={save}>{editId ? '수정 저장' : '추가'}</button>
          </div>
          {msg && <p className="ad-flash">{msg}</p>}
        </div>
      )}

      {/* 미리 듣기 플레이어 (유튜브 규정상 보이게 둠) */}
      <div className={`lq-admin-preview ${previewing || showForm ? '' : 'is-idle'}`}><div ref={previewEl} /></div>

      {/* 곡 목록 */}
      <div className="lq-bulk-wrap">
        <table className="ad-table lq-admin-table">
          <thead>
            <tr>
              <th><input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="모두 고르기" /></th>
              <th>곡</th><th>구간</th><th>가사</th><th>오답</th><th>관리</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((it) => (
              <tr key={it.id} className={`${it.enabled ? '' : 'is-off'} ${editId === it.id ? 'is-editing' : ''}`}>
                <td><input type="checkbox" checked={picked.has(it.id)} onChange={() => togglePick(it.id)} aria-label={`${it.title} 고르기`} /></td>
                <td><b>{it.title}</b><br /><small>{it.artist}{it.channel && <> · {it.channel}</>}</small>{!it.enabled && <><br /><small className="lq-off-tag">꺼짐</small></>}</td>
                <td>
                  {mmss(it.startSec)}~{mmss(it.endSec)}<br />
                  <button type="button" className="ad-btn lq-play" onClick={() => (previewing === it.id ? (preview.current?.pause(), setPreviewing(null)) : playRow(it))}>
                    {previewing === it.id ? '■ 멈춤' : '▶ 듣기'}
                  </button>
                </td>
                <td>{it.lyric || <small>(없음 · 제목 맞히기만)</small>}</td>
                <td>{it.wrongChoices.join(', ') || '—'}</td>
                <td className="lq-actions">
                  <button type="button" className="ad-btn" onClick={() => { edit(it); setShowForm(true); setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }}>수정</button>
                  <button type="button" className="ad-btn" onClick={() => toggle(it)}>{it.enabled ? '끄기' : '켜기'}</button>
                  <button type="button" className="ad-btn danger" onClick={() => remove(it)}>삭제</button>
                </td>
              </tr>
            ))}
            {!shown.length && (
              <tr><td colSpan={6}>{items.length ? '검색 결과가 없어요.' : <>아직 곡이 없어요. <button type="button" className="ad-btn primary" onClick={openAdd}>+ 곡 추가</button> 또는 <button type="button" className="ad-btn" onClick={() => setShowBulk(true)}>여러 곡 한꺼번에 추가</button></>}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
