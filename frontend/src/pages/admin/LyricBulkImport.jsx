import React, { useState } from 'react';
import { fetchWithAccessRaw } from '../../util/fetchUtil';
import { pickWrong } from '../play/lyrics/choiceMaker';
import { guessSong } from './songGuess';

// 노래 가사 맞히기 문제 한꺼번에 넣기.
// 한 줄에 "유튜브 주소 | 1:05-1:15 | 가사 한 줄(선택, 정답을 [대괄호]로)" 을 적으면
// 영상 정보로 곡 제목·가수·채널을 채우고, 오답 4개를 만들어 미리보기 표로 보여 준다. 확인 후 한 번에 저장.

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;

const toSec = (v) => {
  const s = String(v ?? '').trim();
  if (/^\d+$/.test(s)) return Number(s);
  const m = s.match(/^(\d+):([0-5]?\d)$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const answerOf = (lyric) => (lyric.match(/\[([^\]]+)\]/) || [])[1]?.trim() || '';

/** 한 줄 읽기 */
function parseLine(line, no) {
  const parts = line.split('|').map((x) => x.trim());
  const [youtube = '', range = '', lyric = ''] = parts;
  const m = range.match(/^(\S+)\s*[-~]\s*(\S+)$/);
  const start = m ? toSec(m[1]) : null;
  const end = m ? toSec(m[2]) : null;
  const errors = [];
  if (!youtube) errors.push('주소 없음');
  if (start == null || end == null || end <= start) errors.push('구간은 1:05-1:15 처럼');
  else if (end - start > 60) errors.push('구간 60초 이하');
  if (lyric && !/^[^[\]]*\[[^[\]]+\][^[\]]*$/.test(lyric)) errors.push('가사에 [정답] 한 번');
  return { no, youtube, start, end, lyric, title: parts[3] || '', artist: parts[4] || '', wrong: '', channel: '', note: '', verdict: '', errors, use: errors.length === 0 };
}

export default function LyricBulkImport({ onDone }) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const update = (i, patch) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const prepare = async () => {
    const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    if (!lines.length) { setMsg('한 줄 이상 적어 주세요.'); return; }
    if (lines.length > 50) { setMsg('한 번에 50줄까지 넣을 수 있어요.'); return; }
    setBusy(true);
    setMsg('');
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const r = parseLine(lines[i], i + 1);
      if (r.youtube) {
        // 영상 정보 (채널 확인) — 차례로 물어본다
        try {
          const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz/video?url=${encodeURIComponent(r.youtube)}`);
          const v = await res.json().catch(() => ({}));
          if (!res.ok) { r.errors.push(v.message || '영상 확인 실패'); r.use = false; }
          else {
            r.verdict = v.verdict;
            r.note = v.note;
            r.channel = v.channel || '';
            if (v.verdict === 'blocked' || v.verdict === 'missing') r.use = false;
            if (v.verdict === 'warn') r.use = false; // 경고 영상은 관리자가 직접 체크해야 저장
            if (v.title && (!r.title || !r.artist)) {
              const g = guessSong(v.title, v.channel);
              r.title = r.title || g.title;
              r.artist = r.artist || g.artist;
            }
          }
        } catch { r.errors.push('영상 확인 실패'); r.use = false; }
      }
      const ans = answerOf(r.lyric);
      if (ans) r.wrong = pickWrong(ans, 4).join(', ');
      out.push(r);
      setRows([...out]);
    }
    setBusy(false);
  };

  const save = async () => {
    const targets = rows.filter((r) => r.use);
    if (!targets.length) { setMsg('저장할 줄을 골라 주세요.'); return; }
    setBusy(true);
    let ok = 0;
    const failed = [];
    for (const r of targets) {
      const wrong = r.lyric ? r.wrong.split(',').map((x) => x.trim()).filter(Boolean) : [];
      const res = await fetchWithAccessRaw(`${API}/admin/lyric-quiz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ youtube: r.youtube, startSec: r.start, endSec: r.end, title: r.title, artist: r.artist, lyric: r.lyric, wrongChoices: wrong, enabled: true, channel: r.channel }),
      });
      if (res.ok) ok++;
      else {
        const e = await res.json().catch(() => ({}));
        failed.push(`${r.no}번 줄: ${e.message || '저장 실패'}`);
      }
    }
    setBusy(false);
    setMsg(`${ok}개 저장했어요.${failed.length ? ` 실패 ${failed.length}개 — ${failed.join(' / ')}` : ''}`);
    if (ok) {
      setRows((rs) => rs.filter((r) => !r.use || failed.some((f) => f.startsWith(`${r.no}번`))));
      onDone?.();
    }
  };

  const chosen = rows.filter((r) => r.use).length;

  return (
    <details className="lq-bulk" open>
      <summary>여러 곡 한꺼번에 넣기 (주소와 구간만 붙여 넣으면 돼요)</summary>
      <p className="ad-note">
        한 줄에 한 문제: <code>유튜브 주소 | 1:05-1:15 | 가사 한 줄</code><br />
        가사는 빼도 돼요. 빼면 <b>곡 제목 맞히기</b>에만 나와요. 넣을 때는 빈칸이 될 부분을 [대괄호]로 감싸세요.
        곡 제목·가수는 영상 제목에서 자동으로 채우고(틀리면 표에서 고치기), 오답 4개도 자동으로 만들어요.
        제목·가수를 직접 정하려면 뒤에 <code>| 제목 | 가수</code>를 붙이세요. #으로 시작하는 줄은 무시해요.
      </p>
      <textarea className="ad-textarea lq-bulk-text" rows={6} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={'https://www.youtube.com/watch?v=영상ID | 1:05-1:15 | 창문을 열면 [아침이] 와 있어\nhttps://youtu.be/영상ID | 0:48-0:58'} />
      <div className="ad-row">
        <button type="button" className="ad-btn" onClick={prepare} disabled={busy}>{busy && !rows.length ? '확인 중…' : '읽고 미리보기'}</button>
        {rows.length > 0 && <button type="button" className="ad-btn primary" onClick={save} disabled={busy || !chosen}>고른 {chosen}개 저장</button>}
        {busy && <span className="ad-note">처리 중…</span>}
      </div>
      {msg && <p className="ad-flash">{msg}</p>}
      {rows.length > 0 && (
        <div className="lq-bulk-wrap">
          <table className="ad-table lq-admin-table lq-bulk-table">
            <thead><tr><th>저장</th><th>#</th><th>곡 제목 / 가수</th><th>구간</th><th>가사</th><th>오답 (쉼표로)</th><th>영상 확인</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.no} className={r.use ? '' : 'is-off'}>
                  <td><input type="checkbox" checked={r.use} disabled={r.errors.length > 0 || r.verdict === 'blocked' || r.verdict === 'missing'} onChange={(e) => update(i, { use: e.target.checked })} aria-label={`${r.no}번 줄 저장`} /></td>
                  <td>{r.no}</td>
                  <td>
                    <input className="ad-input" value={r.title} placeholder="곡 제목" onChange={(e) => update(i, { title: e.target.value })} />
                    <input className="ad-input" value={r.artist} placeholder="가수" onChange={(e) => update(i, { artist: e.target.value })} />
                  </td>
                  <td>{r.start != null && r.end != null ? `${Math.floor(r.start / 60)}:${String(r.start % 60).padStart(2, '0')}~${Math.floor(r.end / 60)}:${String(r.end % 60).padStart(2, '0')}` : '—'}</td>
                  <td><input className="ad-input" value={r.lyric} placeholder="(없음: 제목 맞히기만)" onChange={(e) => {
                    const lyric = e.target.value;
                    const ans = answerOf(lyric);
                    update(i, { lyric, wrong: ans && !r.wrong ? pickWrong(ans, 4).join(', ') : r.wrong });
                  }} /></td>
                  <td>{r.lyric ? <input className="ad-input" value={r.wrong} onChange={(e) => update(i, { wrong: e.target.value })} /> : '—'}</td>
                  <td className={`lq-bulk-note v-${r.verdict || 'none'}`}>
                    {r.errors.length > 0 ? r.errors.join(', ') : <>{r.channel && <b>{r.channel}</b>} {r.note}</>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
