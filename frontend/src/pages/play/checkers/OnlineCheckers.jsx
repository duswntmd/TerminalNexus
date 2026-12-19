import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Client } from '@stomp/stompjs';
import { N, BLACK, WHITE, colorOf, legalMoves, countOf, replay } from './engine.js';
import { playSound } from '../omok/sound.js';
import Board from './Board.jsx';
import { colorKey, partialView } from './view.js';
import { useAuth } from '../../../context/AuthContext';
import { fetchWithAccessRaw } from '../../../util/fetchUtil';
import '../reversi/Reversi.css';

/* 온라인 체커: 리버시 온라인과 같은 방식. 판의 기준은 서버(CheckersRoom)이고, 화면은 수순으로 판을 다시 만든다. */

const wsUrl = () => `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws-chat/websocket`;
const TURN_SECONDS = [15, 30, 60];
const colorFromName = (n) => (n === 'BLACK' ? BLACK : n === 'WHITE' ? WHITE : null);
const nameOf = (c) => (c === BLACK ? 'BLACK' : 'WHITE');
const clock = (sec) => (sec == null ? '' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);

const useToast = () => {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = useCallback((text) => {
    clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(null), 2400);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [toast, show];
};

/* ── 로비 ── */
const Lobby = ({ onEnter }) => {
  const { t } = useTranslation();
  const [rooms, setRooms] = useState([]);
  const [title, setTitle] = useState('');
  const [side, setSide] = useState('BLACK');
  const [turnSeconds, setTurnSeconds] = useState(30);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await fetchWithAccessRaw('/api/checkers/rooms');
    if (res.ok) setRooms(await res.json());
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [load]);

  const create = async (e) => {
    e.preventDefault();
    setCreating(true);
    const res = await fetchWithAccessRaw('/api/checkers/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, side, turnSeconds }),
    });
    setCreating(false);
    const r = await res.json().catch(() => ({}));
    if (res.ok) onEnter(r.roomId);
    else setMsg(t(`checkers.online.error.${r.message}`, { defaultValue: t('checkers.online.error.generic') }));
  };

  const seat = (nick) => nick || t('checkers.online.empty_seat');

  return (
    <div className="rv-lobby">
      <div className="rv-panel-box">
        <h2>{t('checkers.online.rooms', { count: rooms.length })}</h2>
        {rooms.length === 0 ? <p className="rv-empty">{t('checkers.online.no_rooms')}</p> : (
          <div className="rv-room-list">
            {rooms.map((r) => (
              <div key={r.roomId} className="rv-room">
                <div className="rv-room-text">
                  <div className="rv-room-title">{r.title}</div>
                  <div className="rv-room-meta">{t('checkers.online.seconds', { count: r.turnSeconds })} · {t(`checkers.online.status.${r.status}`)}</div>
                  <div className="rv-room-meta">
                    <span className="ck-dot-icon small black" aria-hidden="true" /> {seat(r.black)}
                    <span className="ck-dot-icon small white" aria-hidden="true" style={{ marginLeft: 10 }} /> {seat(r.white)}
                  </div>
                </div>
                <button type="button" className="rv-btn" onClick={() => onEnter(r.roomId)}>
                  {r.status === 'WAITING' && r.playerCount < 2 ? t('checkers.online.enter') : t('checkers.online.watch')}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <form className="rv-panel-box rv-create" onSubmit={create}>
        <h2>{t('checkers.online.create_title')}</h2>
        <input className="rv-input" placeholder={t('checkers.online.title_ph')} value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} />
        <div>
          <div className="rv-label">{t('checkers.setup.my_color')}</div>
          <div className="rv-choices">
            {['BLACK', 'WHITE', 'RANDOM'].map((s) => (
              <button key={s} type="button" className={`rv-choice${side === s ? ' is-active' : ''}`} aria-pressed={side === s} onClick={() => setSide(s)}>
                <span className="rv-choice-title">{s !== 'RANDOM' && <span className={`ck-dot-icon ${s.toLowerCase()}`} aria-hidden="true" />}{t(`checkers.setup.${s.toLowerCase()}`)}</span>
                <small>{t(`checkers.setup.${s.toLowerCase()}_desc`)}</small>
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="rv-label">{t('checkers.online.turn_time')}</div>
          <div className="rv-choices">
            {TURN_SECONDS.map((s) => (
              <button key={s} type="button" className={`rv-choice${turnSeconds === s ? ' is-active' : ''}`} aria-pressed={turnSeconds === s} onClick={() => setTurnSeconds(s)}>
                {t('checkers.online.seconds', { count: s })}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" className="rv-btn primary big" disabled={creating}>{t('checkers.online.create')}</button>
        {msg && <p className="rv-hint-text">{msg}</p>}
      </form>
    </div>
  );
};

/* ── 대국 방 ── */
const Room = ({ roomId, me, onExit, opts }) => {
  const { t } = useTranslation();
  const [toast, showToast] = useToast();
  const [room, setRoom] = useState(null);
  const [chat, setChat] = useState([]);
  const [input, setInput] = useState('');
  const [resultOpen, setResultOpen] = useState(true);
  const [sel, setSel] = useState(null);
  const [now, setNow] = useState(Date.now());
  const clientRef = useRef(null);
  const prevRef = useRef(null);
  const offsetRef = useRef(0);
  const chatRef = useRef(null);
  const tickRef = useRef(null);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const tRef = useRef(t);
  tRef.current = t;
  const soundRef = useRef(opts.sound);
  soundRef.current = opts.sound;
  const toastRef = useRef(showToast);
  toastRef.current = showToast;
  const meRef = useRef(me);
  meRef.current = me;

  const applyState = useCallback((st) => {
    const prev = prevRef.current;
    prevRef.current = st;
    offsetRef.current = st.serverTime - Date.now();
    setRoom(st);
    setSel(null);
    setNow(Date.now());
    if (!prev) return;
    const sound = soundRef.current;
    if (st.gameNo !== prev.gameNo || (prev.status === 'WAITING' && st.status === 'PLAYING')) {
      setResultOpen(true);
      playSound('start', sound);
      return;
    }
    if (st.moves.length > prev.moves.length) {
      const last = st.moves[st.moves.length - 1];
      playSound((st.moves.length - 1) % 2 === 0 ? 'black' : 'white', sound);
      if (last.path.length > 1) toastRef.current(tRef.current('checkers.multi', { n: last.path.length }));
    }
    if (prev.status !== 'FINISHED' && st.status === 'FINISHED') {
      setResultOpen(true);
      const mine = st.black === meRef.current ? 'BLACK' : st.white === meRef.current ? 'WHITE' : null;
      const kind = st.winner == null ? 'draw' : (mine == null || st.winner === mine) ? 'win' : 'lose';
      setTimeout(() => playSound(kind, soundRef.current), 320);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await fetchWithAccessRaw(`/api/checkers/room/${roomId}/join`, { method: 'POST' });
      if (!alive) return;
      if (!res.ok) {
        toastRef.current(tRef.current('checkers.online.error.room_not_found'));
        exitRef.current();
        return;
      }
      applyState(await res.json());

      const client = new Client({ brokerURL: wsUrl(), reconnectDelay: 3000, debug: () => {} });
      client.beforeConnect = () => {
        const token = localStorage.getItem('accessToken');
        client.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
      };
      client.onConnect = async () => {
        client.subscribe(`/topic/checkers/room/${roomId}`, (m) => {
          const ev = JSON.parse(m.body);
          if (ev.type === 'STATE') applyState(ev.state);
          else if (ev.type === 'CHAT') setChat((c) => [...c.slice(-99), { sender: ev.sender, text: ev.text }]);
          else if (ev.type === 'CLOSED') { toastRef.current(tRef.current(`checkers.online.closed.${ev.text}`)); exitRef.current(); }
        });
        client.subscribe('/user/queue/checkers', (m) => {
          const ev = JSON.parse(m.body);
          if (ev.type === 'ERROR') {
            playSound('error', soundRef.current);
            toastRef.current(tRef.current(`checkers.online.error.${ev.text}`, { defaultValue: tRef.current('checkers.online.error.generic') }));
          }
        });
        const r = await fetchWithAccessRaw(`/api/checkers/room/${roomId}`);
        if (r.ok) applyState(await r.json());
      };
      client.activate();
      clientRef.current = client;
    })();
    return () => {
      alive = false;
      clientRef.current?.deactivate();
    };
  }, [roomId, applyState]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chat]);

  const send = useCallback((action) => {
    const c = clientRef.current;
    if (!c?.connected) { toastRef.current(tRef.current('checkers.online.error.connecting')); return; }
    c.publish({ destination: `/app/checkers/room/${roomId}/action`, body: JSON.stringify(action) });
  }, [roomId]);

  // 서버 수순으로 판을 다시 만든다 (결과는 서버 판정을 따름)
  const game = useMemo(() => (room ? replay(room.moves) : null), [room]);
  const playing = room?.status === 'PLAYING';
  const mySide = room ? (room.black === me ? BLACK : room.white === me ? WHITE : null) : null;
  const turnColor = room ? colorFromName(room.turn) : null;
  const myTurn = playing && mySide != null && turnColor === mySide;

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [playing]);
  const remain = playing && room.turnEndsAt ? Math.max(0, (room.turnEndsAt - (now + offsetRef.current)) / 1000) : null;
  const remainSec = remain == null ? null : Math.ceil(remain);
  useEffect(() => {
    if (myTurn && remainSec != null && remainSec <= 5 && remainSec > 0 && tickRef.current !== remainSec) {
      tickRef.current = remainSec;
      playSound('tick', soundRef.current);
    }
  }, [myTurn, remainSec]);

  // 말 고르기·연속 잡기 (AI 대국 화면과 같은 방식)
  const moves = useMemo(() => (myTurn && game ? legalMoves(game.board, game.turn) : []), [game, myTurn]);
  const forced = moves.length > 0 && moves[0].captured.length > 0;
  const candidates = useMemo(() => (sel ? moves.filter((m) => m.from === sel.from && sel.prefix.every((v, k) => m.path[k] === v)) : []), [moves, sel]);
  const targets = useMemo(() => new Set(candidates.filter((m) => m.path.length > (sel?.prefix.length ?? 0)).map((m) => m.path[sel.prefix.length])), [candidates, sel]);
  const movable = useMemo(() => (!myTurn || (sel && sel.prefix.length) ? new Set() : new Set(moves.map((m) => m.from))), [moves, myTurn, sel]);
  const pickable = useMemo(() => {
    if (!myTurn || !game) return new Set();
    if (sel && sel.prefix.length) return targets;
    const s = new Set(movable);
    for (const x of targets) s.add(x);
    if (forced) for (let i = 0; i < N * N; i += 1) if (colorOf(game.board[i]) === game.turn) s.add(i);
    return s;
  }, [movable, targets, myTurn, sel, forced, game]);

  if (!room || !game) {
    return (
      <>
        <p className="rv-empty">{t('checkers.online.entering')}</p>
        {toast && <div className="ck-toast" role="status">{toast}</div>}
      </>
    );
  }

  const { board: view, ghosts } = partialView(game.board, sel);

  const onCell = (i) => {
    if (!myTurn) return;
    if (targets.has(i)) {
      const prefix = [...sel.prefix, i];
      const left = candidates.filter((m) => m.path[prefix.length - 1] === i);
      const done = left.find((m) => m.path.length === prefix.length);
      if (done && left.length === 1) {
        send({ type: 'MOVE', from: done.from, path: done.path });
        setSel(null);
        return;
      }
      playSound('select', opts.sound);
      setSel({ ...sel, prefix, captured: [...sel.captured, left[0].captured[prefix.length - 1]] });
      return;
    }
    if (movable.has(i)) {
      playSound('select', opts.sound);
      setSel(sel && sel.from === i ? null : { from: i, prefix: [], captured: [] });
      return;
    }
    if (colorOf(game.board[i]) === game.turn && forced) showToast(t('checkers.must_capture'));
  };

  const isHost = room.host === me;
  const finished = room.status === 'FINISHED';
  const counts = countOf(game.board);
  const nickOf = (c) => (c === BLACK ? room.black : room.white);
  const colorLabel = (c) => t(`checkers.${colorKey(c)}`);
  const bothSeated = room.black && room.white;
  const mineName = mySide != null ? nameOf(mySide) : null;
  const rematchMine = mineName != null && room.rematch?.includes(mineName);
  const rematchOther = mineName != null && room.rematch?.some((s) => s !== mineName);

  let statusText;
  if (room.status === 'WAITING') {
    statusText = bothSeated ? t(isHost ? 'checkers.online.ready_host' : 'checkers.online.waiting_host') : t('checkers.online.waiting_opponent');
  } else if (playing) {
    if (mySide == null) statusText = t('checkers.status.turn', { color: colorLabel(turnColor) });
    else if (!myTurn) statusText = t('checkers.online.opp_turn');
    else if (sel && sel.prefix.length) statusText = t('checkers.status.continue');
    else if (forced) statusText = t('checkers.status.must_capture');
    else statusText = t('checkers.status.your_turn');
  } else statusText = t('checkers.status.finished');

  const winner = colorFromName(room.winner);
  let kind = 'draw';
  let resultTitle = t('checkers.result.draw');
  if (winner != null) {
    kind = mySide == null || winner === mySide ? 'win' : 'lose';
    resultTitle = mySide == null ? t(`checkers.result.${colorKey(winner)}_wins`) : t(`checkers.result.${kind}`);
  }
  const loserLabel = winner ? colorLabel(3 - winner) : '';
  const resultReason = ['resign', 'timeout', 'leave'].includes(room.reason)
    ? t(`checkers.online.reason.${room.reason}`, { color: loserLabel })
    : t(`checkers.result.reason_${room.reason || 'captured'}`, { color: loserLabel });

  const leave = () => {
    if (playing && mySide != null && !window.confirm(t('checkers.online.confirm_leave'))) return;
    send({ type: 'LEAVE' });
    onExit();
  };

  const rematchButton = mySide != null && bothSeated && (
    <button type="button" className="ck-btn primary" disabled={rematchMine} onClick={() => send({ type: 'REMATCH' })}>
      {rematchMine ? t('checkers.online.rematch_waiting') : rematchOther ? t('checkers.online.rematch_accept') : t('checkers.online.rematch')}
    </button>
  );

  return (
    <div className="ck-main">
      <div className="ck-score">
        {[BLACK, WHITE].map((c) => {
          const active = playing && turnColor === c;
          return (
            <div key={c} className={`ck-player ${colorKey(c)}${active ? ' is-turn' : ''}`}>
              <span className={`ck-dot-icon ${colorKey(c)}`} aria-hidden="true" />
              <div className="ck-player-text">
                <div className="ck-player-name">{nickOf(c) || t('checkers.online.empty_seat')}{nickOf(c) && nickOf(c) === room.host && <em>👑</em>}</div>
                <div className="ck-player-sub">
                  {colorLabel(c)}{c === mySide ? ` · ${t('checkers.you')}` : ''} · {t('checkers.pieces', { n: counts[c], k: counts.kings[c] })}
                  {playing && <span className={`ck-clock${active && remainSec <= 5 ? ' is-low' : ''}`}>{clock(active ? remainSec : room.turnSeconds)}</span>}
                </div>
              </div>
              <strong className="ck-count">{counts[c]}</strong>
            </div>
          );
        })}
      </div>
      <div className="ck-board-area">
        <div className="ck-board-fit">
          <Board
            game={game}
            view={view}
            ghosts={ghosts}
            flip={mySide === WHITE}
            movable={opts.hints ? movable : new Set()}
            pickable={pickable}
            targets={targets}
            sel={sel}
            onCell={onCell}
          />
          {finished && resultOpen && (
            <div className={`ck-result is-${kind}`} role="dialog" aria-label={resultTitle}>
              <div className="ck-result-box">
                <strong>{resultTitle}</strong>
                <p>{resultReason}</p>
                <div className="ck-result-actions">
                  {rematchButton}
                  <button type="button" className="ck-btn" onClick={() => setResultOpen(false)}>{t('checkers.actions.view_board')}</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="ck-side">
        <p className="ck-status">
          {playing && <span className={`ck-dot-icon small ${colorKey(turnColor)}`} aria-hidden="true" />}
          {statusText}
          <span className="ck-moves-n">{t('checkers.move_count', { n: room.moves.length })}</span>
        </p>
        <p className="rv-room-name">{room.title} · {t('checkers.online.seconds', { count: room.turnSeconds })}</p>
        {finished && rematchOther && !rematchMine && <p className="rv-hint-text">{t('checkers.online.rematch_offered')}</p>}
        <div className="ck-actions">
          {room.status === 'WAITING' && isHost && (
            <button type="button" className="ck-btn primary" disabled={!bothSeated} onClick={() => send({ type: 'START' })}>{t('checkers.actions.start')}</button>
          )}
          {finished && rematchButton}
          {playing && mySide != null && (
            <button type="button" className="ck-btn danger" onClick={() => window.confirm(t('checkers.confirm_resign')) && send({ type: 'RESIGN' })}>{t('checkers.actions.resign')}</button>
          )}
          <button type="button" className="ck-btn" onClick={leave}>{t('checkers.online.leave')}</button>
        </div>
        {sel && sel.prefix.length > 0 && (
          <button type="button" className="ck-btn" onClick={() => setSel(null)}>{t('checkers.actions.cancel_jump')}</button>
        )}
        <div className="rv-chat">
          <div className="rv-label">{t('checkers.online.chat')}</div>
          <div className="rv-chat-log" ref={chatRef}>
            {chat.length === 0 ? <p className="rv-empty">{t('checkers.online.chat_empty')}</p>
              : chat.map((c, i) => <p key={i}><b>{c.sender}</b> {c.text}</p>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (input.trim()) { send({ type: 'CHAT', text: input }); setInput(''); } }}>
            <input className="rv-input" value={input} maxLength={200} onChange={(e) => setInput(e.target.value)} placeholder={t('checkers.online.chat_ph')} />
            <button type="submit" className="rv-btn">{t('checkers.online.send')}</button>
          </form>
        </div>
      </div>
      {toast && <div className="ck-toast" role="status">{toast}</div>}
    </div>
  );
};

/** 온라인 대국: 로그인 필요, ?room= 으로 방 유지 */
const OnlineCheckers = ({ opts }) => {
  const { t } = useTranslation();
  const { isLoggedIn, user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const roomId = params.get('room');
  const enter = useCallback((id) => setParams({ mode: 'online', room: id }), [setParams]);
  const exit = useCallback(() => setParams({ mode: 'online' }), [setParams]);

  if (loading || (isLoggedIn && !user)) return <p className="rv-empty">{t('checkers.online.loading')}</p>;
  if (!isLoggedIn) {
    const back = `/play/checkers?mode=online${roomId ? `&room=${roomId}` : ''}`;
    return (
      <div className="ck-setup-wrap">
        <div className="ck-setup">
          <p>{t('checkers.online.login_needed')}</p>
          <Link className="ck-btn primary big" to={`/login?redirect=${encodeURIComponent(back)}`}>{t('checkers.online.login')}</Link>
        </div>
      </div>
    );
  }
  return roomId
    ? <Room key={roomId} roomId={roomId} me={user.nickname} onExit={exit} opts={opts} />
    : <Lobby onEnter={enter} />;
};

export default OnlineCheckers;
