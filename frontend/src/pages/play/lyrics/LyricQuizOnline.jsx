import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { Client } from '@stomp/stompjs';
import { useAuth } from '../../../context/AuthContext';
import { fetchWithAccessRaw } from '../../../util/fetchUtil';
import { createClipPlayer } from '../../../util/youtubePlayer';

// 노래 가사 맞히기 여럿이 하기: 방장이 시작하면 모두 같은 문제를 같은 시각에 듣고 고른다.
// 시간과 정답 판정은 서버가 한다(LyricRoom). 노래는 각자 브라우저의 유튜브 플레이어로 playAt에 맞춰 튼다.

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const wsUrl = () => `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws-chat/websocket`;

const errText = (code) => i18n.t(`lyrics.err.${code || 'unknown'}`, { defaultValue: code || i18n.t('lyrics.err.unknown') });
const TYPE_KEYS = ['lyric', 'title'];
const typeLabel = (k) => i18n.t(`lyrics.type.${TYPE_KEYS.includes(k) ? k : 'lyric'}`);

/* ── 로비 ── */
const Lobby = ({ onEnter, stats }) => {
  const { t } = useTranslation();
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
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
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
        <h2 className="lq-h2">{t('lyrics.open_rooms', { n: rooms.length })}</h2>
        {rooms.length === 0 ? <p className="lq-msg">{t('lyrics.no_rooms')}</p> : (
          <ul className="lq-rooms">
            {rooms.map((r) => (
              <li key={r.roomId}>
                <div>
                  <b>{r.title}</b>
                  <small>{typeLabel(r.type)} · {t('lyrics.host', { name: r.host })} · {t('lyrics.people', { n: r.players, max: r.maxPlayers })} · {t('lyrics.n_questions', { n: r.count })} · {t(r.status === 'PLAYING' ? 'lyrics.st_playing' : r.status === 'FINISHED' ? 'lyrics.st_finished' : 'lyrics.st_waiting')}</small>
                </div>
                <button type="button" className="lq-btn" disabled={r.players >= r.maxPlayers} onClick={() => onEnter(r.roomId)}>
                  {r.players >= r.maxPlayers ? t('lyrics.full') : t('lyrics.enter')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <form className="lq-card lq-create" onSubmit={create}>
        <h2 className="lq-h2">{t('lyrics.create')}</h2>
        <input className="lq-input" placeholder={t('lyrics.room_ph')} maxLength={40} value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="lq-row">
          <span>{t('lyrics.what')}</span>
          {TYPE_KEYS.map((k) => [k, typeLabel(k)]).map(([k, label]) => (
            <button key={k} type="button" className={`lq-chip ${type === k ? 'is-on' : ''}`} onClick={() => setType(k)}>{label}</button>
          ))}
        </div>
        <div className="lq-row">
          <span>{t('lyrics.count')}</span>
          {[5, 10, 20].map((n) => (
            <button key={n} type="button" className={`lq-chip ${count === n ? 'is-on' : ''}`} onClick={() => setCount(n)}>{t('lyrics.n_questions', { n })}</button>
          ))}
        </div>
        {stats && (type === 'title' ? stats.songs < stats.minSongsForTitle : stats.lyricQuestions === 0) && (
          <p className="lq-msg">{type === 'title' ? t('lyrics.need_songs_now', { n: stats.minSongsForTitle, now: stats.songs }) : t('lyrics.no_lyric_start')}</p>
        )}
        <button type="submit" className="lq-start lq-start-big">{t('lyrics.create')}</button>
        {msg && <p className="lq-msg is-bad">{msg}</p>}
        <p className="lq-foot">{t('lyrics.create_foot')}</p>
      </form>
    </div>
  );
};

/* ── 방 ── */
const Room = ({ roomId, me, onExit }) => {
  const { t } = useTranslation();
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
  const say = useCallback((text) => {
    setToast(text);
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
          if (ev.type === 'ERROR') say(ev.text === 'no_questions' && stRef.current?.type === 'title' ? i18n.t('lyrics.err.title_need5') : errText(ev.text));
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
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { if (chatBox.current) chatBox.current.scrollTop = chatBox.current.scrollHeight; }, [chat]);

  const send = useCallback((action) => {
    const c = client.current;
    if (!c?.connected) { say(i18n.t('lyrics.err.connecting')); return; }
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
    } catch { say(i18n.t('lyrics.err.copy')); }
  };

  const submitChat = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    send({ type: 'CHAT', text });
    setInput('');
  };

  if (!st) return <p className="lq-msg">{t('lyrics.entering')}{toast && <> {toast}</>}</p>;

  const shown = myPick || (reveal ? meView?.pick : null);
  const playing = st.status === 'PLAYING';

  return (
    <div className="lq-room">
      <div className="lq-room-head">
        <div>
          <b>{st.title}</b>
          <small>{typeLabel(st.type)} · {t('lyrics.people', { n: st.players.length, max: st.maxPlayers })} · {t('lyrics.n_questions', { n: st.count })}{round && playing ? t('lyrics.nth', { n: round.no }) : ''}</small>
        </div>
        <button type="button" className="lq-btn" onClick={copyLink}>{copied ? t('lyrics.copied') : t('lyrics.copy_link')}</button>
        <button type="button" className="lq-btn" onClick={() => onExit()}>{t('lyrics.leave')}</button>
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
                  <h2 className="lq-h2">{t('lyrics.final')}</h2>
                  <ol className="lq-podium">
                    {st.players.map((p, i) => (
                      <li key={p.nick} className={p.nick === me ? 'is-me' : ''}>
                        <span className="lq-rank">{i + 1}</span><b>{p.nick}</b><span>{t('lyrics.n_correct', { n: p.correct })}</span><strong>{t('lyrics.points', { n: p.score })}</strong>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {isHost ? (
                <button type="button" className="lq-start" onClick={() => send({ type: 'START' })}>
                  {st.status === 'FINISHED' ? t('lyrics.once_more') : t('lyrics.start')}
                </button>
              ) : <p className="lq-msg">{t('lyrics.wait_host', { name: st.host })}</p>}
              <p className="lq-foot">{t('lyrics.room_foot')}</p>
            </section>
          )}

          {playing && round && (
            <section className="lq-card lq-round">
              <div className="lq-top">
                <span className="lq-no">{t('lyrics.q_no', { n: round.no, total: round.total })}</span>
                <span className="lq-score">{t('lyrics.my_score', { n: meView?.score ?? 0 })}</span>
                <span className={`lq-time ${question && left <= 5 && !beforePlay ? 'is-warn' : ''}`}>
                  {beforePlay ? t('lyrics.ready') : question ? t('lyrics.sec', { n: left }) : t('lyrics.reveal')}
                </span>
              </div>
              <div className="lq-timebar"><i style={{ width: `${question && !beforePlay ? Math.min(100, ((st.phaseEndsAt - serverNow) / 20000) * 100) : 0}%` }} /></div>

              {beforePlay ? (
                <p className="lq-lyric lq-count">{t('lyrics.soon_play', { n: Math.max(1, Math.ceil((st.playAt - serverNow) / 1000)) })}</p>
              ) : st.type === 'title' ? (
                <p className="lq-lyric" aria-live="polite">
                  {reveal ? <mark className={meView?.pick === round.answer ? 'is-ok' : 'is-bad'}>{round.answer}</mark> : t('lyrics.which_title')}
                </p>
              ) : (
                <p className="lq-lyric" aria-live="polite">
                  <span>{round.before}</span>
                  {reveal
                    ? <mark className={meView?.pick === round.answer ? 'is-ok' : 'is-bad'}>{round.answer}</mark>
                    : <span className="lq-blank" aria-label={t('lyrics.blank')}>{' '.repeat(Math.max(4, Math.max(...round.choices.map((c) => c.length)) * 2))}</span>}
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

              {question && !beforePlay && (shown || answered) && <p className="lq-hint">{t('lyrics.waiting_others', { a: st.players.filter((p) => p.answered).length, b: st.players.length })}</p>}
              {reveal && (
                <div className={`lq-reveal ${meView?.pick === round.answer ? 'is-ok' : 'is-bad'}`}>
                  <strong>{meView?.pick === round.answer ? t('lyrics.right_plus', { n: meView.gained }) : meView?.pick ? t('lyrics.wrong') : t('lyrics.timeout')}</strong>
                  <span className="lq-song">{round.title} · {round.artist}</span>
                  <span className="lq-hint">{t('lyrics.next_in', { n: Math.max(0, Math.ceil((st.phaseEndsAt - serverNow) / 1000)), what: round.no >= round.total ? t('lyrics.final') : t('lyrics.next') })}</span>
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="lq-side">
          <section className="lq-card">
            <h2 className="lq-h2">{t('lyrics.players')}</h2>
            <ol className="lq-players">
              {st.players.map((p) => (
                <li key={p.nick} className={p.nick === me ? 'is-me' : ''}>
                  <span className="lq-pname">{p.nick === st.host && <span title={t('lyrics.host_badge')}>👑 </span>}{p.nick}</span>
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
              {chat.length === 0 ? <p className="lq-foot">{t('lyrics.chat_empty')}</p> : chat.map((m, i) => (
                <p key={i}><b>{m.sender}</b> {m.text}</p>
              ))}
            </div>
            <form onSubmit={submitChat}>
              <input className="lq-input" value={input} maxLength={200} placeholder={t('lyrics.chat_ph')} onChange={(e) => setInput(e.target.value)} />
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
  const { t } = useTranslation();
  const { isLoggedIn, user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const roomId = params.get('room');
  const enter = useCallback((id) => setParams({ mode: 'online', room: id }), [setParams]);
  const exit = useCallback(() => setParams({ mode: 'online' }), [setParams]);

  if (loading || (isLoggedIn && !user)) return <p className="lq-msg">{t('lyrics.loading')}</p>;
  if (!isLoggedIn) {
    const back = `/play/lyrics?mode=online${roomId ? `&room=${roomId}` : ''}`;
    return (
      <section className="lq-card lq-intro">
        <p>{t('lyrics.login_need')}</p>
        <Link className="lq-start" to={`/login?redirect=${encodeURIComponent(back)}`}>{t('lyrics.login_join')}</Link>
      </section>
    );
  }
  return roomId ? <Room key={roomId} roomId={roomId} me={user.nickname} onExit={exit} /> : <Lobby onEnter={enter} stats={stats} />;
}
