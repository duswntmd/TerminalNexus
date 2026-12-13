import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithAccessRaw } from '../../util/fetchUtil';
import { createClipPlayer } from '../../util/youtubePlayer';
import { pickSoundAlike } from '../play/lyrics/soundAlike';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const EMPTY = { youtube: '', startSec: '', endSec: '', title: '', artist: '', lyric: '', wrong: ['', '', '', ''], enabled: true };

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

  const suggest = () => {
    if (!answer) { setMsg('가사에서 정답을 [대괄호]로 먼저 감싸 주세요.'); return; }
    const picks = pickSoundAlike(answer, 4);
    if (!picks.length) { setMsg('한글 정답만 자동 추천할 수 있어요. 오답을 직접 적어 주세요.'); return; }
    // 이미 적어 둔 칸은 두고 빈칸만 채운다
    let k = 0;
    setForm((f) => ({ ...f, wrong: f.wrong.map((w) => (w.trim() ? w : picks[k++] || '')) }));
    setMsg(picks.length < 4 ? '추천이 4개보다 적어요. 남은 칸은 직접 적어 주세요.' : null);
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
    const body = {
      youtube: form.youtube, startSec: toSec(form.startSec), endSec: toSec(form.endSec),
      title: form.title, artist: form.artist, lyric: form.lyric, wrongChoices: form.wrong, enabled: form.enabled,
    };
    const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz${editId ? `/${editId}` : ''}`, {
      method: editId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg(r.message || '저장하지 못했어요.'); return; }
    setMsg(editId ? '고쳤어요.' : '문제를 추가했어요.');
    setForm({ ...EMPTY, youtube: form.youtube }); // 같은 곡으로 여러 문제를 만들기 쉽게 주소는 남김
    setEditId(null);
    load();
  };

  const edit = (it) => {
    setEditId(it.id);
    setForm({
      youtube: `https://www.youtube.com/watch?v=${it.youtubeId}`, startSec: mmss(it.startSec), endSec: mmss(it.endSec),
      title: it.title, artist: it.artist, lyric: it.lyric, wrong: [...it.wrongChoices, '', '', '', ''].slice(0, 4), enabled: it.enabled,
    });
    setMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (it) => {
    if (!window.confirm(`"${it.title}" 문제를 지울까요? 되돌릴 수 없어요.`)) return;
    const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz/${it.id}`, { method: 'DELETE' });
    if (res.ok) { setMsg('지웠어요.'); if (editId === it.id) { setEditId(null); setForm(EMPTY); } load(); }
    else setMsg('지우지 못했어요.');
  };

  const toggle = async (it) => {
    const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz/${it.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ youtube: it.youtubeId, startSec: it.startSec, endSec: it.endSec, title: it.title, artist: it.artist, lyric: it.lyric, wrongChoices: it.wrongChoices, enabled: !it.enabled }),
    });
    if (res.ok) load();
  };

  const inp = (k, ph, extra = {}) => (
    <input className="ad-input" value={form[k]} placeholder={ph} onChange={(e) => set(k, e.target.value)} {...extra} />
  );

  return (
    <section className="ad-panel">
      <h2>노래 가사 맞히기 문제 <small className="ad-count">{items.filter((i) => i.enabled).length}개 사용 중 · <Link to="/play/lyrics">게임 열기</Link></small></h2>
      <p className="ad-note" style={{ marginTop: 0 }}>
        공식 유튜브 영상의 하이라이트 구간을 정하고, 그 구간에서 들리는 가사 한 줄을 적은 뒤 빈칸이 될 부분을 <b>[대괄호]</b>로 감싸세요.
        음원은 내려받지 않고 유튜브로 재생됩니다. 가사는 짧게(한 줄) 쓰고, 공식 채널 영상을 쓰는 것을 권장해요.
      </p>

      <div className="lq-admin-grid">
        <label>유튜브 주소 {inp('youtube', 'https://www.youtube.com/watch?v=...')}</label>
        <label>시작 {inp('startSec', '1:05', { inputMode: 'numeric' })}</label>
        <label>끝 {inp('endSec', '1:20', { inputMode: 'numeric' })}</label>
        <label>곡 제목 {inp('title', '곡 제목')}</label>
        <label>가수 {inp('artist', '가수')}</label>
      </div>
      <label className="lq-admin-full">가사 (정답을 [대괄호]로)
        {inp('lyric', '예: 창문을 열면 [아침] 햇살이')}
      </label>
      <div className="lq-admin-wrong">
        <span>정답: <b>{answer || '—'}</b></span>
        {form.wrong.map((w, i) => (
          <input key={i} className="ad-input" value={w} placeholder={`오답 ${i + 1}`} onChange={(e) => setWrong(i, e.target.value)} />
        ))}
      </div>
      <div className="ad-row">
        <button type="button" className="ad-btn" onClick={suggest}>헷갈리는 오답 추천</button>
        <button type="button" className="ad-btn" onClick={listen}>구간 미리 듣기</button>
        <label><input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} /> 게임에 사용</label>
        <button type="button" className="ad-btn primary" onClick={save}>{editId ? '고치기' : '문제 추가'}</button>
        {editId && <button type="button" className="ad-btn" onClick={() => { setEditId(null); setForm(EMPTY); }}>취소</button>}
      </div>
      <div className="lq-admin-preview"><div ref={previewEl} /></div>
      {msg && <p className="ad-flash">{msg}</p>}

      <table className="ad-table lq-admin-table">
        <thead><tr><th>곡</th><th>구간</th><th>가사</th><th>보기</th><th /></tr></thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id} className={it.enabled ? '' : 'is-off'}>
              <td>{it.title}<br /><small>{it.artist}</small></td>
              <td>{mmss(it.startSec)}~{mmss(it.endSec)}</td>
              <td>{it.lyric}</td>
              <td>{it.wrongChoices.join(', ')}</td>
              <td>
                <button type="button" className="ad-btn" onClick={() => edit(it)}>고치기</button>
                <button type="button" className="ad-btn" onClick={() => toggle(it)}>{it.enabled ? '끄기' : '켜기'}</button>
                <button type="button" className="ad-btn" onClick={() => remove(it)}>지우기</button>
              </td>
            </tr>
          ))}
          {!items.length && <tr><td colSpan={5}>아직 문제가 없어요.</td></tr>}
        </tbody>
      </table>
    </section>
  );
};
