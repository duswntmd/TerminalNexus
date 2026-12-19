import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Client } from '@stomp/stompjs';
import JanggiBoard from './JanggiBoard.jsx';
import {
  CHO, HAN, PASS, DEFAULT_FORMATION, replay, legalMovesFrom, inCheck, findKing, teamOf, teamFromName, scores,
} from './engine.js';
import { playSound } from './sound.js';
import { PlayerCard, FormationPicker, MoveList } from './parts.jsx';
import { useTranslation } from 'react-i18next';
import { useNotations, capturedBy, teamLabel, reasonText } from './helpers.js';
import { useAuth } from '../../../context/AuthContext';
import { fetchWithAccessRaw } from '../../../util/fetchUtil';

const wsUrl = () => `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws-chat/websocket`;

/* ── 로비 ── */
const Lobby = ({ onEnter }) => {
  const { t } = useTranslation();
  const [rooms, setRooms] = useState([]);
  const [title, setTitle] = useState('');
  const [side, setSide] = useState('CHO');
  const [formation, setFormation] = useState(DEFAULT_FORMATION);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const res = await fetchWithAccessRaw('/api/janggi/rooms');
    if (res.ok) setRooms(await res.json());
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  const create = async (e) => {
    e.preventDefault();
    setCreating(true);
    const res = await fetchWithAccessRaw('/api/janggi/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, side, formation }),
    });
    setCreating(false);
    if (res.ok) onEnter((await res.json()).roomId);
  };

  return (
    <div className="jg-layout">
      <div className="jg-panel">
        <h3 className="jg-section-title">{t('janggi.online.rooms', { n: rooms.length })}</h3>
        {rooms.length === 0 ? (
          <p className="jg-empty">{t('janggi.online.no_rooms')}</p>
        ) : (
          <div className="jg-room-list">
            {rooms.map((r) => (
              <div key={r.roomId} className="jg-room">
                <div style={{ minWidth: 0 }}>
                  <div className="jg-room-title">{r.title}</div>
                  <div className="jg-room-meta">
                    {t('janggi.online.room_line', { cho: r.cho || t('janggi.online.empty_seat'), han: r.han || t('janggi.online.empty_seat'), status: t(`janggi.online.status.${r.status}`) })}
                  </div>
                </div>
                <button type="button" className="jg-btn" onClick={() => onEnter(r.roomId)}>
                  {t(r.status === 'WAITING' && r.playerCount < 2 ? 'janggi.online.enter' : 'janggi.online.watch')}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <form className="jg-panel jg-setup" onSubmit={create}>
        <h3 className="jg-section-title" style={{ margin: 0 }}>{t('janggi.online.create_title')}</h3>
        <input className="jg-input" placeholder={t('janggi.online.title_ph')} value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} />
        <div>
          <div className="jg-field-label">{t('janggi.setup.my_side')}</div>
          <div className="jg-choices">
            <button type="button" className={`jg-choice${side === 'CHO' ? ' is-active' : ''}`} onClick={() => setSide('CHO')}>{teamLabel(t, CHO)} <small>{t('janggi.setup.first')}</small></button>
            <button type="button" className={`jg-choice${side === 'HAN' ? ' is-active' : ''}`} onClick={() => setSide('HAN')}>{teamLabel(t, HAN)} <small>{t('janggi.setup.bonus')}</small></button>
          </div>
        </div>
        <div>
          <div className="jg-field-label">{t('janggi.setup.my_formation')}</div>
          <FormationPicker value={formation} onChange={setFormation} />
        </div>
        <button type="submit" className="jg-btn primary" disabled={creating}>{t('janggi.online.create')}</button>
      </form>
    </div>
  );
};

/* ── 대국 방 ── */
const Room = ({ roomId, me, onExit }) => {
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;
  const [room, setRoom] = useState(null);
  const [selected, setSelected] = useState(null);
  const [chat, setChat] = useState([]);
  const [input, setInput] = useState('');
  const [toast, setToast] = useState(null);
  const [banner, setBanner] = useState(null);
  const clientRef = useRef(null);
  const prevRef = useRef(null);
  const chatRef = useRef(null);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;

  const showToast = (text) => {
    setToast(text);
    setTimeout(() => setToast(null), 2500);
  };

  // 상태 수신 시 효과음/알림
  const applyState = useCallback((st) => {
    const prev = prevRef.current;
    prevRef.current = st;
    setRoom(st);
    setSelected(null);
    if (!prev || st.moves.length <= prev.moves.length) {
      if (prev && prev.status !== 'FINISHED' && st.status === 'FINISHED') playSound('win');
      return;
    }
    const last = st.moves[st.moves.length - 1];
    if (st.status === 'FINISHED') playSound('win');
    else if (st.inCheck) { playSound('check'); setBanner({ text: tRef.current('janggi.banner.check'), key: Date.now() }); }
    else if (st.bikjang) setBanner({ text: tRef.current('janggi.banner.bikjang'), info: true, key: Date.now() });
    else if (last[0] === PASS) setBanner({ text: tRef.current('janggi.banner.pass'), info: true, key: Date.now() });
    else playSound('move');
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await fetchWithAccessRaw(`/api/janggi/room/${roomId}/join`, { method: 'POST' });
      if (!alive) return;
      if (!res.ok) {
        showToast(tRef.current('janggi.online.room_not_found'));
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
        client.subscribe(`/topic/janggi/room/${roomId}`, (m) => {
          const ev = JSON.parse(m.body);
          if (ev.type === 'STATE') applyState(ev.state);
          else if (ev.type === 'CHAT') setChat((c) => [...c.slice(-99), { sender: ev.sender, text: ev.text }]);
          else if (ev.type === 'CLOSED') { showToast(ev.text); exitRef.current(); }
        });
        client.subscribe('/user/queue/janggi', (m) => {
          const ev = JSON.parse(m.body);
          if (ev.type === 'ERROR') showToast(ev.text);
        });
        // 재연결 시 놓친 상태 동기화
        const r = await fetchWithAccessRaw(`/api/janggi/room/${roomId}`);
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

  const send = (action) => {
    const c = clientRef.current;
    if (!c?.connected) { showToast(t('janggi.online.connecting')); return; }
    c.publish({ destination: `/app/janggi/room/${roomId}/action`, body: JSON.stringify(action) });
  };

  const game = useMemo(
    () => (room ? replay(room.choFormation, room.hanFormation, room.moves) : null),
    [room],
  );
  const notations = useNotations(room?.choFormation, room?.hanFormation, room?.moves || [], t);
  const captured = useMemo(
    () => (room ? capturedBy(room.choFormation, room.hanFormation, room.moves) : { [CHO]: [], [HAN]: [] }),
    [room],
  );

  if (!room || !game) return <p className="jg-empty">{t('janggi.online.entering')}</p>;

  const mySide = room.cho === me ? CHO : room.han === me ? HAN : null;
  const isHost = room.host === me;
  const playing = room.status === 'PLAYING';
  const myTurn = playing && mySide != null && teamFromName(room.turn) === mySide;
  const targets = selected != null && myTurn ? legalMovesFrom(game.board, selected) : [];

  const onSquare = (i) => {
    if (!myTurn) return;
    if (selected != null && targets.includes(i)) {
      send({ type: 'MOVE', from: selected, to: i });
      setSelected(null);
      return;
    }
    const p = game.board[i];
    setSelected(p && teamOf(p) === mySide && i !== selected ? i : null);
  };

  const leave = () => {
    if (playing && mySide != null && !window.confirm(t('janggi.online.confirm_leave'))) return;
    send({ type: 'LEAVE' });
    onExit();
  };

  const s = scores(game.board);
  const flipped = mySide === HAN;
  const topTeam = flipped ? CHO : HAN;
  const bottomTeam = flipped ? HAN : CHO;
  const nameOf = (team) => (team === CHO ? room.cho : room.han) || t('janggi.online.empty_seat');
  const card = (team) => (
    <PlayerCard
      team={team}
      name={`${nameOf(team)}${(team === CHO ? room.cho : room.han) === room.host ? ' 👑' : ''}`}
      sub={`${teamLabel(t, team)}${team === mySide ? ` · ${t('janggi.me')}` : ''}`}
      isTurn={playing && room.turn === (team === CHO ? 'CHO' : 'HAN')}
      score={team === CHO ? s.cho : s.han}
      captured={captured[team]}
    />
  );
  const checkSq = playing && room.inCheck ? findKing(game.board, teamFromName(room.inCheck)) : null;
  const myFormation = mySide === CHO ? room.choFormation : room.hanFormation;

  let status;
  if (room.status === 'WAITING') {
    status = room.cho && room.han
      ? t(isHost ? 'janggi.status.ready_host' : 'janggi.status.waiting_host')
      : t('janggi.status.waiting_opp');
  } else if (playing) {
    status = mySide == null ? t('janggi.status.watching', { team: teamLabel(t, teamFromName(room.turn)) }) : t(myTurn ? 'janggi.status.my_turn_plain' : 'janggi.status.opp_turn');
  }

  return (
    <>
      <div className="jg-layout">
        <div>
          <div style={{ marginBottom: 10 }}>{card(topTeam)}</div>
          <div className="jg-board-wrap">
            <JanggiBoard
              board={game.board}
              flipped={flipped}
              selected={selected}
              targets={targets}
              lastMove={room.moves[room.moves.length - 1]}
              checkSq={checkSq}
              onSquare={onSquare}
              disabled={!myTurn}
            />
            {banner && <div key={banner.key} className={`jg-banner${banner.info ? ' is-info' : ''}`}>{banner.text}</div>}
          </div>
          <div style={{ marginTop: 10 }}>{card(bottomTeam)}</div>
        </div>

        <div className="jg-side">
          <div className="jg-panel">
            <h3 className="jg-section-title">{room.title}</h3>
            {room.status === 'FINISHED' ? (
              <div className="jg-result">
                <strong>
                  {mySide == null
                    ? t('janggi.result.team_wins', { team: teamLabel(t, teamFromName(room.winner)) })
                    : t(room.winner === (mySide === CHO ? 'CHO' : 'HAN') ? 'janggi.result.win' : 'janggi.result.lose')}
                </strong>
                {reasonText(t, room.reason)}
              </div>
            ) : (
              <p className="jg-status">{status}{room.bikjang && playing && <><br />{t('janggi.status.bikjang')}</>}</p>
            )}

            {room.status === 'WAITING' && mySide != null && (
              <div style={{ marginTop: 12 }}>
                <div className="jg-field-label">{t('janggi.setup.my_formation_of', { team: teamLabel(t, mySide) })}</div>
                <FormationPicker value={myFormation} onChange={(f) => send({ type: 'FORMATION', formation: f })} />
              </div>
            )}

            <div className="jg-actions" style={{ marginTop: 12 }}>
              {room.status === 'WAITING' && isHost && (
                <button type="button" className="jg-btn primary" disabled={!(room.cho && room.han)} onClick={() => send({ type: 'START' })}>{t('janggi.actions.start')}</button>
              )}
              {room.status === 'FINISHED' && isHost && (
                <button type="button" className="jg-btn primary" onClick={() => send({ type: 'REMATCH' })}>{t('janggi.actions.rematch')}</button>
              )}
              {playing && mySide != null && (
                <>
                  <button type="button" className="jg-btn" disabled={!myTurn || inCheck(game.board, mySide)} onClick={() => send({ type: 'PASS' })}>{t('janggi.actions.pass')}</button>
                  <button type="button" className="jg-btn danger" onClick={() => window.confirm(t('janggi.confirm_resign')) && send({ type: 'RESIGN' })}>{t('janggi.actions.resign')}</button>
                </>
              )}
              <button type="button" className="jg-btn" onClick={leave}>{t('janggi.actions.leave')}</button>
            </div>
          </div>

          <div className="jg-panel jg-chat">
            <h3 className="jg-section-title" style={{ margin: 0 }}>{t('janggi.online.chat')}</h3>
            <div className="jg-chat-log" ref={chatRef}>
              {chat.length === 0 ? <p className="jg-empty" style={{ padding: 0 }}>{t('janggi.online.chat_empty')}</p>
                : chat.map((c, i) => <p key={i}><b>{c.sender}</b> {c.text}</p>)}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); if (input.trim()) { send({ type: 'CHAT', text: input }); setInput(''); } }}>
              <input className="jg-input" value={input} maxLength={200} onChange={(e) => setInput(e.target.value)} placeholder={t('janggi.online.chat_ph')} />
              <button type="submit" className="jg-btn">{t('janggi.online.send')}</button>
            </form>
          </div>

          <MoveList notations={notations} />
        </div>
      </div>
      {toast && <div className="jg-toast" role="alert">{toast}</div>}
    </>
  );
};

/** 온라인 대국: 로그인 필요, ?room= 으로 방 유지 */
const OnlineJanggi = () => {
  const { t } = useTranslation();
  const { isLoggedIn, user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const roomId = params.get('room');

  const enter = useCallback((id) => setParams({ mode: 'online', room: id }), [setParams]);
  const exit = useCallback(() => setParams({ mode: 'online' }), [setParams]);

  if (loading) return <p className="jg-empty">{t('janggi.online.loading')}</p>;
  if (!isLoggedIn) {
    return (
      <div className="jg-panel" style={{ maxWidth: 480, margin: '0 auto', textAlign: 'center' }}>
        <p>{t('janggi.online.login_needed')}</p>
        <Link className="jg-btn primary" to={`/login?redirect=${encodeURIComponent('/play/janggi?mode=online')}`} style={{ display: 'inline-block', textDecoration: 'none' }}>{t('janggi.online.login')}</Link>
      </div>
    );
  }
  if (!user) return <p className="jg-empty">{t('janggi.online.loading')}</p>;
  return roomId ? <Room roomId={roomId} me={user.nickname} onExit={exit} /> : <Lobby onEnter={enter} />;
};

export default OnlineJanggi;
