import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Client } from '@stomp/stompjs';
import { useAuth } from '../../../context/AuthContext';
import { fetchWithAccessRaw } from '../../../util/fetchUtil';
import { createClipPlayer } from '../../../util/youtubePlayer';

// 노래 가사 맞히기 여럿이 하기: 방장이 시작하면 모두 같은 문제를 같은 시각에 듣고 고른다.
// 시간과 정답 판정은 서버가 한다(LyricRoom). 노래는 각자 브라우저의 유튜브 플레이어로 playAt에 맞춰 튼다.

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const wsUrl = () => `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws-chat/websocket`;

const ERRORS = {
  room_full: '방이 꽉 찼어요 (최대 8명).',
  not_host: '방장만 시작할 수 있어요.',
  already_playing: '이미 게임 중이에요.',
  no_questions: '등록된 문제가 없어요.',
  not_answering: '지금은 고를 수 없어요.',
  too_early: '노래가 나오면 골라 주세요.',
  bad_choice: '보기에 없는 답이에요.',
  not_in_room: '방에 들어와 있지 않아요.',
  too_many_rooms: '방이 너무 많아요. 잠시 뒤에 만들어 주세요.',
  room_not_found: '방이 없어졌어요.',
};
const errText = (code) => ERRORS[code] || code || '문제가 생겼어요.';
const TYPE_LABEL = { lyric: '빈칸 가사', title: '곡 제목' };

/* ── 로비 ── */
const Lobby = ({ onEnter, stats }) => {
  const [rooms, setRooms] = useState([]);
  const [title, setTitle] = useState('');
  const [count, setCount] = useState(10);
  const [type, setType] = useState('lyric');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await fetchWithAccessRaw(`${API}/lyric-quiz/rooms`);
    if (res.ok) setRooms(await res.json());
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  const create = async (e) => {
    e.preventDefault();
    const res = await fetchWithAccessRaw(`${API}/lyric-quiz/room`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, count, type }),
    });
    const r = await res.json().catch(() => ({}));
    if (res.ok) onEnter(r.roomId);
    else setMsg(errText(r.message));
  };

  return (
    <div className="lq-lobby">
      <section className="lq-card">
        <h2 className="lq-h2">열린 방 {rooms.length}개</h2>
        {rooms.length === 0 ? <p className="lq-msg">아직 열린 방이 없어요. 방을 만들고 친구에게 주소를 보내 보세요.</p> : (
          <ul className="lq-rooms">
            {rooms.map((r) => (
              <li key={r.roomId}>
                <div>
                  <b>{r.title}</b>
                  <small>{TYPE_LABEL[r.type] || '빈칸 가사'} · 방장 {r.host} · {r.players}/{r.maxPlayers}명 · {r.count}문제 · {r.status === 'PLAYING' ? '게임 중' : r.status === 'FINISHED' ? '끝남' : '기다리는 중'}</small>
                </div>
                <button type="button" className="lq-btn" disabled={r.players >= r.maxPlayers} onClick={() => onEnter(r.roomId)}>
                  {r.players >= r.maxPlayers ? '꽉 참' : '들어가기'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <form className="lq-card lq-create" onSubmit={create}>
        <h2 className="lq-h2">방 만들기</h2>
        <input className="lq-input" placeholder="방 이름 (비우면 내 닉네임)" maxLength={40} value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="lq-row">
          <span>맞힐 것</span>
          {Object.entries(TYPE_LABEL).map(([k, label]) => (
            <button key={k} type="button" className={`lq-chip ${type === k ? 'is-on' : ''}`} onClick={() => setType(k)}>{label}</button>
          ))}
        </div>
        <div className="lq-row">
          <span>문제 수</span>
          {[5, 10, 20].map((n) => (
            <button key={n} type="button" className={`lq-chip ${count === n ? 'is-on' : ''}`} onClick={() => setCount(n)}>{n}문제</button>
          ))}
        </div>
        {stats && (type === 'title' ? stats.songs < stats.minSongsForTitle : stats.lyricQuestions === 0) && (
          <p className="lq-msg">{type === 'title' ? `곡 제목 맞히기는 곡이 ${stats.minSongsForTitle}곡 이상 있어야 시작할 수 있어요 (지금 ${stats.songs}곡).` : '아직 빈칸 가사 문제가 없어서 시작할 수 없어요.'}</p>
        )}
        <button type="submit" className="lq-start lq-start-big">방 만들기</button>
        {msg && <p className="lq-msg is-bad">{msg}</p>}
        <p className="lq-foot">최대 8명. 모두 같은 노래를 동시에 듣고, 빨리 맞힐수록 점수가 커요 (정답 100점 + 속도 보너스 최대 50점).</p>
      </form>
    </div>
  );
};

/* ── 방 ── */
const Room = ({ roomId, me, onExit }) => {
  const [st, setSt] = useState(null);
  const [chat, setChat] = useState([]);
  const [input, setInput] = useState('');
  const [toast, setToast] = useState('');
  const [now, setNow] = useState(Date.now());
  const [myPick, setMyPick] = useState(null);
  const [copied, setCopied] = useState(false);
  const client = useRef(null);
  const offset = useRef(0);          // 서버 시각 - 내 시각
  const playerEl = useRef(null);
  const player = useRef(null);
  const playTimer = useRef(null);
  const lastKey = useRef('');
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const chatBox = useRef(null);
  const stRef = useRef(null);

  const toastTimer = useRef(null);
  const say = useCallback((t) => {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2500);
  }, []);

  const ensurePlayer = useCallback(async () => {
    if (!player.current && playerEl.current) player.current = await createClipPlayer(playerEl.current);
    return player.current;
  }, []);

  // 상태가 바뀌면 노래를 맞춰 튼다
  const apply = useCallback((s) => {
    offset.current = s.serverTime - Date.now();
    stRef.current = s;
    setSt(s);
    const r = s.round;
    if (!r) return;
    const key = `${s.gameNo}:${r.no}:${s.phase}`;
    if (key === lastKey.current) return;
    lastKey.current = key;
    if (s.phase === 'QUESTION') {
      setMyPick(null);
      clearTimeout(playTimer.current);
      const wait = Math.max(0, s.playAt - (Date.now() + offset.current));
      ensurePlayer().then((p) => {
        playTimer.current = setTimeout(() => p?.playClip(r.youtubeId, r.startSec, r.endSec), wait);
      });
    } else if (s.phase === 'REVEAL') {
      // 정답 공개 때 한 번 더 들려 준다
      player.current?.playClip(r.youtubeId, r.startSec, r.endSec);
    } else if (s.status === 'FINISHED') {
      player.current?.pause();
    }
  }, [ensurePlayer]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await fetchWithAccessRaw(`${API}/lyric-quiz/room/${roomId}/join`, { method: 'POST' });
      if (!alive) return;
      if (!res.ok) {
        const r = await res.json().catch(() => ({}));
        say(errText(r.message || 'room_not_found'));
        setTimeout(() => exitRef.current(), 1200);
        return;
      }
      apply(await res.json());
      ensurePlayer();
      const c = new Client({ brokerURL: wsUrl(), reconnectDelay: 3000, debug: () => {} });
      c.beforeConnect = () => {
        const token = localStorage.getItem('accessToken');
        c.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
      };
      c.onConnect = async () => {
        c.subscribe(`/topic/lyrics/room/${roomId}`, (m) => {
          const ev = JSON.parse(m.body);
          if (ev.type === 'STATE') apply(ev.state);
          else if (ev.type === 'CHAT') setChat((x) => [...x.slice(-99), { sender: ev.sender, text: ev.text }]);
        });
        c.subscribe('/user/queue/lyrics', (m) => {
          const ev = JSON.parse(m.body);
          if (ev.type === 'ERROR') say(ev.text === 'no_questions' && stRef.current?.type === 'title' ? '곡 제목 맞히기는 서로 다른 곡이 5곡 이상 등록돼야 해요.' : errText(ev.text));
        });
        const r = await fetchWithAccessRaw(`${API}/lyric-quiz/room/${roomId}`);
        if (r.ok) apply(await r.json());
      };
      c.activate();
      client.current = c;
    })();
    const leave = () => client.current?.connected && client.current.publish({ destination: `/app/lyrics/room/${roomId}/action`, body: JSON.stringify({ type: 'LEAVE' }) });
    window.addEventListener('beforeunload', leave);
    return () => {
      alive = false;
      window.removeEventListener('beforeunload', leave);
      leave();
      clearTimeout(playTimer.current);
      client.current?.deactivate();
      player.current?.destroy();
      player.current = null;
    };
  }, [roomId, apply, ensurePlayer, say]);

  // 남은 시간 표시용 시계
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (chatBox.current) chatBox.current.scrollTop = chatBox.current.scrollHeight; }, [chat]);

  const send = useCallback((action) => {
    const c = client.current;
    if (!c?.connected) { say('연결 중이에요. 잠시 뒤 다시 해 주세요.'); return; }
    c.publish({ destination: `/app/lyrics/room/${roomId}/action`, body: JSON.stringify(action) });
  }, [roomId, say]);

  const serverNow = now + offset.current;
  const round = st?.round;
  const question = st?.status === 'PLAYING' && st.phase === 'QUESTION';
  const reveal = st?.status === 'PLAYING' && st.phase === 'REVEAL';
  const beforePlay = question && serverNow < st.playAt;
  const left = question ? Math.max(0, Math.ceil((st.phaseEndsAt - serverNow) / 1000)) : 0;
  const isHost = st?.host === me;
  const meView = st?.players.find((p) => p.nick === me);
  const answered = question && meView?.answered;

  const pick = useCallback((c) => {
    if (!question || beforePlay || answered || myPick) return;
    setMyPick(c);
    send({ type: 'ANSWER', choice: c });
  }, [question, beforePlay, answered, myPick, send]);

  // 키보드 1~5
  useEffect(() => {
    const h = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (/^[1-5]$/.test(e.key) && round?.choices[Number(e.key) - 1]) { e.preventDefault(); pick(round.choices[Number(e.key) - 1]); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [round, pick]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/play/lyrics?mode=online&room=${roomId}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { say('주소를 복사하지 못했어요.'); }
  };

  const submitChat = (e) => {
    e.preventDefault();
    const t = input.trim();
    if (!t) return;
    send({ type: 'CHAT', text: t });
    setInput('');
  };

  if (!st) return <p className="lq-msg">방에 들어가는 중…{toast && <> {toast}</>}</p>;

  const shown = myPick || (reveal ? meView?.pick : null);
  const playing = st.status === 'PLAYING';

  return (
    <div className="lq-room">
      <div className="lq-room-head">
        <div>
          <b>{st.title}</b>
          <small>{TYPE_LABEL[st.type] || '빈칸 가사'} · {st.players.length}/{st.maxPlayers}명 · {st.count}문제{round && playing ? ` · ${round.no}번째` : ''}</small>
        </div>
        <button type="button" className="lq-btn" onClick={copyLink}>{copied ? '복사했어요' : '초대 주소 복사'}</button>
        <button type="button" className="lq-btn" onClick={() => onExit()}>나가기</button>
      </div>

      <div className="lq-room-body">
        <div className="lq-room-main">
          <div className={`lq-stage ${playing ? '' : 'is-hidden'}`}>
            <div className="lq-video"><div ref={playerEl} /></div>
          </div>

          {!playing && (
            <section className="lq-card lq-wait">
              {st.status === 'FINISHED' && (
                <>
                  <h2 className="lq-h2">최종 순위</h2>
                  <ol className="lq-podium">
                    {st.players.map((p, i) => (
                      <li key={p.nick} className={p.nick === me ? 'is-me' : ''}>
                        <span className="lq-rank">{i + 1}</span><b>{p.nick}</b><span>{p.correct}개 정답</span><strong>{p.score}점</strong>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {isHost ? (
                <button type="button" className="lq-start" onClick={() => send({ type: 'START' })}>
                  {st.status === 'FINISHED' ? '한 번 더 하기' : '게임 시작'}
                </button>
              ) : <p className="lq-msg">방장({st.host})이 시작하기를 기다리고 있어요.</p>}
              <p className="lq-foot">친구에게 "초대 주소 복사"로 주소를 보내면 같은 방에 들어올 수 있어요. 소리가 안 나면 기기 음량을 확인해 주세요.</p>
            </section>
          )}

          {playing && round && (
            <section className="lq-card lq-round">
              <div className="lq-top">
                <span className="lq-no">문제 {round.no} / {round.total}</span>
                <span className="lq-score">내 점수 {meView?.score ?? 0}</span>
                <span className={`lq-time ${question && left <= 5 && !beforePlay ? 'is-warn' : ''}`}>
                  {beforePlay ? '준비' : question ? `${left}초` : '정답 공개'}
                </span>
              </div>
              <div className="lq-timebar"><i style={{ width: `${question && !beforePlay ? Math.min(100, ((st.phaseEndsAt - serverNow) / 20000) * 100) : 0}%` }} /></div>

              {beforePlay ? (
                <p className="lq-lyric lq-count">곧 노래가 나와요 · {Math.max(1, Math.ceil((st.playAt - serverNow) / 1000))}</p>
              ) : st.type === 'title' ? (
                <p className="lq-lyric" aria-live="polite">
                  {reveal ? <mark className={meView?.pick === round.answer ? 'is-ok' : 'is-bad'}>{round.answer}</mark> : '이 노래의 제목은?'}
                </p>
              ) : (
                <p className="lq-lyric" aria-live="polite">
                  <span>{round.before}</span>
                  {reveal
                    ? <mark className={meView?.pick === round.answer ? 'is-ok' : 'is-bad'}>{round.answer}</mark>
                    : <span className="lq-blank" aria-label="빈칸">{' '.repeat(Math.max(4, Math.max(...round.choices.map((c) => c.length)) * 2))}</span>}
                  <span>{round.after}</span>
                </p>
              )}

              <ol className="lq-choices">
                {round.choices.map((c, i) => {
                  const state = reveal ? (c === round.answer ? 'is-answer' : c === shown ? 'is-wrong' : 'is-dim') : c === shown ? 'is-picked' : '';
                  return (
                    <li key={c}>
                      <button type="button" className={`lq-choice ${state}`} disabled={!question || beforePlay || !!shown || answered} onClick={() => pick(c)}>
                        <b>{i + 1}</b><span>{c}</span>
                        {reveal && <em className="lq-who">{st.players.filter((p) => p.pick === c).map((p) => p.nick).join(', ')}</em>}
                      </button>
                    </li>
                  );
                })}
              </ol>

              {question && !beforePlay && (shown || answered) && <p className="lq-hint">골랐어요. 다른 사람을 기다리는 중… ({st.players.filter((p) => p.answered).length}/{st.players.length})</p>}
              {reveal && (
                <div className={`lq-reveal ${meView?.pick === round.answer ? 'is-ok' : 'is-bad'}`}>
                  <strong>{meView?.pick === round.answer ? `정답! +${meView.gained}` : meView?.pick ? '아쉬워요!' : '시간 초과!'}</strong>
                  <span className="lq-song">{round.title} · {round.artist}</span>
                  <span className="lq-hint">{Math.max(0, Math.ceil((st.phaseEndsAt - serverNow) / 1000))}초 뒤 {round.no >= round.total ? '최종 순위' : '다음 문제'}</span>
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="lq-side">
          <section className="lq-card">
            <h2 className="lq-h2">참가자</h2>
            <ol className="lq-players">
              {st.players.map((p) => (
                <li key={p.nick} className={p.nick === me ? 'is-me' : ''}>
                  <span className="lq-pname">{p.nick === st.host && <span title="방장">👑 </span>}{p.nick}</span>
                  <span className="lq-pstate">
                    {question && (p.answered ? '✔' : '…')}
                    {reveal && (p.gained ? <em className="is-ok">+{p.gained}</em> : <em className="is-bad">0</em>)}
                  </span>
                  <strong>{p.score}</strong>
                </li>
              ))}
            </ol>
          </section>
          <section className="lq-card lq-chat">
            <div className="lq-chat-log" ref={chatBox}>
              {chat.length === 0 ? <p className="lq-foot">채팅으로 인사해 보세요.</p> : chat.map((m, i) => (
                <p key={i}><b>{m.sender}</b> {m.text}</p>
              ))}
            </div>
            <form onSubmit={submitChat}>
              <input className="lq-input" value={input} maxLength={200} placeholder="채팅" onChange={(e) => setInput(e.target.value)} />
            </form>
          </section>
        </aside>
      </div>
      {toast && <div className="lq-toast" role="status">{toast}</div>}
    </div>
  );
};

/** 여럿이 하기: 로그인 필요, ?room= 으로 방 유지 */
export default function LyricQuizOnline({ stats }) {
  const { isLoggedIn, user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const roomId = params.get('room');
  const enter = useCallback((id) => setParams({ mode: 'online', room: id }), [setParams]);
  const exit = useCallback(() => setParams({ mode: 'online' }), [setParams]);

  if (loading || (isLoggedIn && !user)) return <p className="lq-msg">불러오는 중…</p>;
  if (!isLoggedIn) {
    const back = `/play/lyrics?mode=online${roomId ? `&room=${roomId}` : ''}`;
    return (
      <section className="lq-card lq-intro">
        <p>여럿이 하기는 점수와 순위를 나누려고 로그인이 필요해요. 혼자 하기는 로그인 없이 할 수 있어요.</p>
        <Link className="lq-start" to={`/login?redirect=${encodeURIComponent(back)}`}>로그인하고 참가하기</Link>
      </section>
    );
  }
  return roomId ? <Room key={roomId} roomId={roomId} me={user.nickname} onExit={exit} /> : <Lobby onEnter={enter} stats={stats} />;
}
