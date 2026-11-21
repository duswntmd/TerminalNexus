import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Client } from '@stomp/stompjs';
import { BLACK, WHITE, PASS, countOf, replay } from './engine.js';
import { playSound } from '../omok/sound.js';
import Board from './Board.jsx';
import { useAuth } from '../../../context/AuthContext';
import { fetchWithAccessRaw } from '../../../util/fetchUtil';

/* 온라인 리버시: 오목 온라인(OnlineOmok)과 같은 방식. 판의 기준은 서버이고 화면은 수순으로 판을 다시 만든다. */

const wsUrl = () => `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws-chat/websocket`;
const TURN_SECONDS = [15, 30, 60];
const colorKey = (c) => (c === BLACK ? 'black' : 'white');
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

  const load = useCallback(async () => {
    const res = await fetchWithAccessRaw('/api/reversi/rooms');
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
    const res = await fetchWithAccessRaw('/api/reversi/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, side, turnSeconds }),
    });
    setCreating(false);
    if (res.ok) onEnter((await res.json()).roomId);
  };

  const seat = (nick) => nick || t('reversi.online.empty_seat');

  return (
    <div className="rv-lobby">
      <div className="rv-panel-box">
        <h2>{t('reversi.online.rooms', { count: rooms.length })}</h2>
        {rooms.length === 0 ? <p className="rv-empty">{t('reversi.online.no_rooms')}</p> : (
          <div className="rv-room-list">
            {rooms.map((r) => (
              <div key={r.roomId} className="rv-room">
                <div className="rv-room-text">
                  <div className="rv-room-title">{r.title}</div>
                  <div className="rv-room-meta">{t('reversi.online.seconds', { count: r.turnSeconds })} · {t(`reversi.online.status.${r.status}`)}</div>
                  <div className="rv-room-meta">
                    <span className="rv-dot small black" aria-hidden="true" /> {seat(r.black)}
                    <span className="rv-dot small white" aria-hidden="true" style={{ marginLeft: 10 }} /> {seat(r.white)}
                  </div>
                </div>
                <button type="button" className="rv-btn" onClick={() => onEnter(r.roomId)}>
                  {r.status === 'WAITING' && r.playerCount < 2 ? t('reversi.online.enter') : t('reversi.online.watch')}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <form className="rv-panel-box rv-create" onSubmit={create}>
        <h2>{t('reversi.online.create_title')}</h2>
        <input className="rv-input" placeholder={t('reversi.online.title_ph')} value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} />
        <div>
          <div className="rv-label">{t('reversi.setup.my_color')}</div>
          <div className="rv-choices">
            {['BLACK', 'WHITE', 'RANDOM'].map((s) => (
              <button key={s} type="button" className={`rv-choice${side === s ? ' is-active' : ''}`} aria-pressed={side === s} onClick={() => setSide(s)}>
                <span className="rv-choice-title">{s !== 'RANDOM' && <span className={`rv-dot ${s.toLowerCase()}`} aria-hidden="true" />}{t(`reversi.setup.${s.toLowerCase()}`)}</span>
                <small>{t(`reversi.setup.${s.toLowerCase()}_desc`)}</small>
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="rv-label">{t('reversi.online.turn_time')}</div>
          <div className="rv-choices">
            {TURN_SECONDS.map((s) => (
              <button key={s} type="button" className={`rv-choice${turnSeconds === s ? ' is-active' : ''}`} aria-pressed={turnSeconds === s} onClick={() => setTurnSeconds(s)}>
                {t('reversi.online.seconds', { count: s })}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" className="rv-btn primary big" disabled={creating}>{t('reversi.online.create')}</button>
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
  const [preview, setPreview] = useState(null);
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
    setNow(Date.now());
    if (!prev) return;
    const sound = soundRef.current;
    const mine = st.black === meRef.current ? 'BLACK' : st.white === meRef.current ? 'WHITE' : null;
    if (st.gameNo !== prev.gameNo || (prev.status === 'WAITING' && st.status === 'PLAYING')) {
      setResultOpen(true);
      playSound('start', sound);
      return;
    }
    if (st.moves.length > prev.moves.length) {
      const added = st.moves.slice(prev.moves.length);
      const realIdx = st.moves.length - added.length + added.findIndex((m) => m !== PASS);
      playSound(realIdx % 2 === 0 ? 'black' : 'white', sound);
      if (added[added.length - 1] === PASS) {
        const passer = (st.moves.length - 1) % 2 === 0 ? 'black' : 'white';
        toastRef.current(tRef.current('reversi.passed', { color: tRef.current(`reversi.${passer}`) }));
      }
    } else if (st.moves.length < prev.moves.length && st.status === 'PLAYING') {
      toastRef.current(tRef.current('reversi.online.undo_done'));
    }
    if (prev.status !== 'FINISHED' && st.status === 'FINISHED') {
      setResultOpen(true);
      const kind = st.winner == null ? 'draw' : (mine == null || st.winner === mine) ? 'win' : 'lose';
      setTimeout(() => playSound(kind, soundRef.current), 320);
    }
    if (prev.undoRequest && !st.undoRequest && st.status === 'PLAYING' && st.moves.length === prev.moves.length && prev.undoRequest === mine) {
      toastRef.current(tRef.current('reversi.online.undo_declined'));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await fetchWithAccessRaw(`/api/reversi/room/${roomId}/join`, { method: 'POST' });
      if (!alive) return;
      if (!res.ok) {
        toastRef.current(tRef.current('reversi.online.error.room_not_found'));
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
        client.subscribe(`/topic/reversi/room/${roomId}`, (m) => {
          const ev = JSON.parse(m.body);
          if (ev.type === 'STATE') applyState(ev.state);
          else if (ev.type === 'CHAT') setChat((c) => [...c.slice(-99), { sender: ev.sender, text: ev.text }]);
          else if (ev.type === 'CLOSED') { toastRef.current(tRef.current(`reversi.online.closed.${ev.text}`)); exitRef.current(); }
        });
        client.subscribe('/user/queue/reversi', (m) => {
          const ev = JSON.parse(m.body);
          if (ev.type === 'ERROR') {
            playSound('error', soundRef.current);
            toastRef.current(tRef.current(`reversi.online.error.${ev.text}`, { defaultValue: tRef.current('reversi.online.error.generic') }));
          }
        });
        const r = await fetchWithAccessRaw(`/api/reversi/room/${roomId}`);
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
    if (!c?.connected) { toastRef.current(tRef.current('reversi.online.error.connecting')); return; }
    c.publish({ destination: `/app/reversi/room/${roomId}/action`, body: JSON.stringify(action) });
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

  if (!room || !game) {
    return (
      <>
        <p className="rv-empty">{t('reversi.online.entering')}</p>
        {toast && <div className="rv-toast" role="status">{toast}</div>}
      </>
    );
  }

  const isHost = room.host === me;
  const finished = room.status === 'FINISHED';
  const counts = countOf(game.board);
  const nickOf = (c) => (c === BLACK ? room.black : room.white);
  const colorLabel = (c) => t(`reversi.${colorKey(c)}`);
  const bothSeated = room.black && room.white;
  const placed = game.moves.filter((m) => m !== PASS).length;
  const myReal = mySide == null ? 0 : room.moves.filter((m, k) => m !== PASS && (k % 2 === 0 ? BLACK : WHITE) === mySide).length;
  const undoFrom = colorFromName(room.undoRequest);
  const mineName = mySide != null ? nameOf(mySide) : null;
  const rematchMine = mineName != null && room.rematch?.includes(mineName);
  const rematchOther = mineName != null && room.rematch?.some((s) => s !== mineName);

  let statusText;
  if (room.status === 'WAITING') {
    statusText = bothSeated ? t(isHost ? 'reversi.online.ready_host' : 'reversi.online.waiting_host') : t('reversi.online.waiting_opponent');
  } else if (playing) {
    statusText = mySide == null
      ? t('reversi.status.turn', { color: colorLabel(turnColor) })
      : t(myTurn ? 'reversi.status.your_turn' : 'reversi.online.opp_turn');
  } else statusText = t('reversi.status.finished');

  const winner = colorFromName(room.winner);
  let kind = 'draw';
  let resultTitle = t('reversi.result.draw');
  if (winner != null) {
    kind = mySide == null || winner === mySide ? 'win' : 'lose';
    resultTitle = mySide == null ? t(`reversi.result.${colorKey(winner)}_wins`) : t(`reversi.result.${kind}`);
  }
  const resultReason = room.reason === 'count'
    ? t('reversi.result.score', { b: counts[BLACK], w: counts[WHITE] })
    : t(`reversi.online.reason.${room.reason}`, { color: winner ? colorLabel(3 - winner) : '' });

  const leave = () => {
    if (playing && mySide != null && !window.confirm(t('reversi.online.confirm_leave'))) return;
    send({ type: 'LEAVE' });
    onExit();
  };

  const rematchButton = mySide != null && bothSeated && (
    <button type="button" className="rv-btn primary" disabled={rematchMine} onClick={() => send({ type: 'REMATCH' })}>
      {rematchMine ? t('reversi.online.rematch_waiting') : rematchOther ? t('reversi.online.rematch_accept') : t('reversi.online.rematch')}
    </button>
  );

  return (
    <div className="rv-main is-online">
      <div className="rv-score">
        {[BLACK, WHITE].map((c) => {
          const active = playing && turnColor === c;
          return (
            <div key={c} className={`rv-player ${colorKey(c)}${active ? ' is-turn' : ''}`}>
              <span className={`rv-dot ${colorKey(c)}`} aria-hidden="true" />
              <div className="rv-player-text">
                <div className="rv-player-name">{nickOf(c) || t('reversi.online.empty_seat')}{nickOf(c) && nickOf(c) === room.host && <em>👑</em>}</div>
                <div className="rv-player-sub">
                  {colorLabel(c)}{c === mySide ? ` · ${t('reversi.you')}` : ''}
                  {playing && <span className={`rv-clock${active && remainSec <= 5 ? ' is-low' : ''}`}>{clock(active ? remainSec : room.turnSeconds)}</span>}
                </div>
              </div>
              <strong className="rv-count">{counts[c]}</strong>
            </div>
          );
        })}
        <div className="rv-bar" aria-hidden="true">
          <i className="black" style={{ flexGrow: counts[BLACK] }} />
          <i className="white" style={{ flexGrow: counts[WHITE] }} />
        </div>
      </div>
      <div className="rv-board-area">
        <div className="rv-board-fit">
          <Board
            game={game}
            canPlay={myTurn}
            hints={opts.hints}
            onPlay={(idx) => myTurn && send({ type: 'MOVE', cell: idx })}
            preview={myTurn ? preview : null}
            setPreview={setPreview}
          />
          {finished && resultOpen && (
            <div className={`rv-result is-${kind}`} role="dialog" aria-label={resultTitle}>
              <div className="rv-result-box">
                <strong>{resultTitle}</strong>
                <p>{resultReason}</p>
                <div className="rv-result-actions">
                  {rematchButton}
                  <button type="button" className="rv-btn" onClick={() => setResultOpen(false)}>{t('reversi.actions.view_board')}</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="rv-side">
        <p className="rv-status">
          {playing && <span className={`rv-dot small ${colorKey(turnColor)}`} aria-hidden="true" />}
          {statusText}
          <span className="rv-moves-n">{t('reversi.move_count', { n: placed })}</span>
        </p>
        <p className="rv-room-name">{room.title} · {t('reversi.online.seconds', { count: room.turnSeconds })}</p>
        {playing && undoFrom != null && mySide != null && (
          undoFrom === mySide
            ? <p className="rv-hint-text">{t('reversi.online.undo_requested_by_me')}</p>
            : (
              <div className="rv-offer">
                <span>{t('reversi.online.undo_requested_by_opp')}</span>
                <button type="button" className="rv-btn primary" onClick={() => send({ type: 'UNDO_ACCEPT' })}>{t('reversi.online.accept')}</button>
                <button type="button" className="rv-btn" onClick={() => send({ type: 'UNDO_DECLINE' })}>{t('reversi.online.decline')}</button>
              </div>
            )
        )}
        {finished && rematchOther && !rematchMine && <p className="rv-hint-text">{t('reversi.online.rematch_offered')}</p>}
        <div className="rv-actions">
          {room.status === 'WAITING' && isHost && (
            <button type="button" className="rv-btn primary" disabled={!bothSeated} onClick={() => send({ type: 'START' })}>{t('reversi.actions.start')}</button>
          )}
          {finished && rematchButton}
          {playing && mySide != null && (
            <>
              <button type="button" className="rv-btn" disabled={undoFrom != null || myReal === 0} onClick={() => send({ type: 'UNDO_REQUEST' })}>{t('reversi.online.undo_request')}</button>
              <button type="button" className="rv-btn danger" onClick={() => window.confirm(t('reversi.confirm_resign')) && send({ type: 'RESIGN' })}>{t('reversi.actions.resign')}</button>
            </>
          )}
          <button type="button" className="rv-btn" onClick={leave}>{t('reversi.online.leave')}</button>
        </div>
        <div className="rv-chat">
          <div className="rv-label">{t('reversi.online.chat')}</div>
          <div className="rv-chat-log" ref={chatRef}>
            {chat.length === 0 ? <p className="rv-empty">{t('reversi.online.chat_empty')}</p>
              : chat.map((c, i) => <p key={i}><b>{c.sender}</b> {c.text}</p>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (input.trim()) { send({ type: 'CHAT', text: input }); setInput(''); } }}>
            <input className="rv-input" value={input} maxLength={200} onChange={(e) => setInput(e.target.value)} placeholder={t('reversi.online.chat_ph')} />
            <button type="submit" className="rv-btn">{t('reversi.online.send')}</button>
          </form>
        </div>
      </div>
      {toast && <div className="rv-toast" role="status">{toast}</div>}
    </div>
  );
};

/** 온라인 대국: 로그인 필요, ?room= 으로 방 유지 */
const OnlineReversi = ({ opts }) => {
  const { t } = useTranslation();
  const { isLoggedIn, user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const roomId = params.get('room');
  const enter = useCallback((id) => setParams({ mode: 'online', room: id }), [setParams]);
  const exit = useCallback(() => setParams({ mode: 'online' }), [setParams]);

  if (loading || (isLoggedIn && !user)) return <p className="rv-empty">{t('reversi.online.loading')}</p>;
  if (!isLoggedIn) {
    return (
      <div className="rv-setup-wrap">
        <div className="rv-setup">
          <p>{t('reversi.online.login_needed')}</p>
          <Link className="rv-btn primary big" to={`/login?redirect=${encodeURIComponent('/play/reversi?mode=online')}`}>{t('reversi.online.login')}</Link>
        </div>
      </div>
    );
  }
  return roomId
    ? <Room key={roomId} roomId={roomId} me={user.nickname} onExit={exit} opts={opts} />
    : <Lobby onEnter={enter} />;
};

export default OnlineReversi;
