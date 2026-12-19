import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JanggiBoard from './JanggiBoard.jsx';
import {
  CHO, HAN, PASS, DEFAULT_FORMATION, newGame, playMove, resign, legalMovesFrom, inCheck, findKing, teamOf, scores,
} from './engine.js';
import { LEVELS } from './ai.js';
import { playSound } from './sound.js';
import { PlayerCard, FormationPicker, MoveList } from './parts.jsx';
import { useTranslation } from 'react-i18next';
import { useNotations, capturedBy, teamLabel, reasonText } from './helpers.js';

/**
 * AI 대국(mode="ai") / 한 화면 2인 대국(mode="local")
 */
const LocalGame = ({ mode }) => {
  const { t } = useTranslation();
  const isAi = mode === 'ai';

  // 설정
  const [phase, setPhase] = useState('setup');
  const [playerTeam, setPlayerTeam] = useState(CHO);
  const [level, setLevel] = useState('normal');
  const [choFormation, setChoFormation] = useState(DEFAULT_FORMATION);
  const [hanFormation, setHanFormation] = useState(DEFAULT_FORMATION);

  // 대국
  const [history, setHistory] = useState([]); // 무르기용 상태 스택
  const [selected, setSelected] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [banner, setBanner] = useState(null);
  const [sound, setSound] = useState(true);
  const [flip, setFlip] = useState(false);

  const game = history[history.length - 1];
  const gameRef = useRef(game);
  gameRef.current = game;
  const workerRef = useRef(null);
  const requestRef = useRef(0);

  // AI 워커 (페이지 수명 동안 1개)
  useEffect(() => {
    if (!isAi) return undefined;
    const worker = new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    return () => worker.terminate();
  }, [isAi]);

  // 모드가 바뀌면 설정 화면으로
  useEffect(() => {
    setPhase('setup');
    setHistory([]);
    setSelected(null);
    setThinking(false);
    requestRef.current += 1;
  }, [mode]);

  const aiTeam = playerTeam === CHO ? HAN : CHO;
  const flipped = isAi ? (playerTeam === HAN) !== flip : flip;

  const showBanner = (text, type = 'alert') => setBanner({ text, type, key: Date.now() });

  /** 새 상태 반영 + 효과음/알림 */
  const commit = useCallback((next, prev) => {
    setHistory((h) => [...h, next]);
    setSelected(null);
    const last = next.moves[next.moves.length - 1];
    if (next.status === 'FINISHED') {
      const won = !isAi || next.winner === (playerTeam === CHO ? 'CHO' : 'HAN');
      playSound(won ? 'win' : 'lose', sound);
      return;
    }
    if (inCheck(next.board, next.turn)) {
      playSound('check', sound);
      showBanner(t('janggi.banner.check'));
    } else if (prev && inCheck(prev.board, prev.turn) && last[0] !== PASS) {
      showBanner(t('janggi.banner.uncheck'), 'info');
      playSound('move', sound);
    } else if (next.bikjang) {
      showBanner(t('janggi.banner.bikjang'), 'info');
      playSound('check', sound);
    } else if (last[0] === PASS) {
      showBanner(t('janggi.banner.pass'), 'info');
    } else {
      playSound(last[2] ? 'capture' : 'move', sound);
    }
  }, [isAi, playerTeam, sound, t]);

  // AI 차례면 워커에 계산 요청
  useEffect(() => {
    if (!isAi || phase !== 'playing' || !game || game.status !== 'PLAYING' || game.turn !== aiTeam) return;
    const worker = workerRef.current;
    if (!worker) return;
    const id = ++requestRef.current;
    setThinking(true);
    const started = Date.now();
    worker.onmessage = (e) => {
      if (e.data.id !== requestRef.current) return; // 무르기/새 게임 이후의 낡은 응답
      // 너무 빨리 두면 어색하므로 최소 400ms 대기
      const wait = Math.max(0, 400 - (Date.now() - started));
      setTimeout(() => {
        if (id !== requestRef.current) return;
        setThinking(false);
        const cur = gameRef.current;
        commit(playMove(cur, e.data.from, e.data.to), cur);
      }, wait);
    };
    worker.postMessage({ id, board: game.board, team: aiTeam, level, bikjang: game.bikjang });
  }, [isAi, phase, game, aiTeam, level, commit]);

  const startGame = () => {
    requestRef.current += 1;
    setHistory([newGame(choFormation, hanFormation)]);
    setSelected(null);
    setThinking(false);
    setFlip(false);
    setPhase('playing');
  };

  const myTurn = game && game.status === 'PLAYING' && !thinking && (!isAi || game.turn === playerTeam);

  const targets = useMemo(
    () => (selected != null && game ? legalMovesFrom(game.board, selected) : []),
    [selected, game],
  );

  const onSquare = (i) => {
    if (!myTurn) return;
    const p = game.board[i];
    if (selected != null && targets.includes(i)) {
      commit(playMove(game, selected, i), game);
      return;
    }
    if (p && teamOf(p) === game.turn) setSelected(i === selected ? null : i);
    else setSelected(null);
  };

  const undo = () => {
    requestRef.current += 1;
    setThinking(false);
    setSelected(null);
    setHistory((h) => {
      let n = h.slice(0, -1);
      // AI 대국은 내 차례가 될 때까지 되돌림
      if (isAi && n.length > 1 && n[n.length - 1].turn !== playerTeam) n = n.slice(0, -1);
      return n.length ? n : h;
    });
  };

  const pass = () => commit(playMove(game, PASS, PASS), game);
  const doResign = () => {
    if (!window.confirm(t('janggi.confirm_resign'))) return;
    commit(resign(game, isAi ? playerTeam : game.turn), game);
  };

  const notations = useNotations(game?.choFormation, game?.hanFormation, game?.moves || [], t);
  const captured = useMemo(
    () => (game ? capturedBy(game.choFormation, game.hanFormation, game.moves) : { [CHO]: [], [HAN]: [] }),
    [game],
  );

  /* ── 설정 화면 ── */
  if (phase === 'setup') {
    return (
      <div className="jg-panel jg-setup" style={{ maxWidth: 640, margin: '0 auto' }}>
        <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{t(isAi ? 'janggi.setup.ai_title' : 'janggi.setup.local_title')}</h2>
        {isAi && (
          <>
            <div>
              <div className="jg-field-label">{t('janggi.setup.my_side')}</div>
              <div className="jg-choices">
                <button type="button" className={`jg-choice${playerTeam === CHO ? ' is-active' : ''}`} onClick={() => setPlayerTeam(CHO)}>
                  {teamLabel(t, CHO)} <small>{t('janggi.setup.first')}</small>
                </button>
                <button type="button" className={`jg-choice${playerTeam === HAN ? ' is-active' : ''}`} onClick={() => setPlayerTeam(HAN)}>
                  {teamLabel(t, HAN)} <small>{t('janggi.setup.second_bonus')}</small>
                </button>
              </div>
            </div>
            <div>
              <div className="jg-field-label">{t('janggi.setup.level')}</div>
              <div className="jg-choices">
                {Object.keys(LEVELS).map((key) => (
                  <button key={key} type="button" className={`jg-choice${level === key ? ' is-active' : ''}`} onClick={() => setLevel(key)}>
                    {t(`janggi.levels.${key}`)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        <div>
          <div className="jg-field-label">{t('janggi.setup.formation_of', { team: teamLabel(t, CHO) })}</div>
          <FormationPicker value={choFormation} onChange={setChoFormation} />
        </div>
        <div>
          <div className="jg-field-label">{t('janggi.setup.formation_of', { team: teamLabel(t, HAN) })}</div>
          <FormationPicker value={hanFormation} onChange={setHanFormation} />
        </div>
        <button type="button" className="jg-btn primary" onClick={startGame}>{t('janggi.actions.start')}</button>
      </div>
    );
  }

  /* ── 대국 화면 ── */
  const s = scores(game.board);
  const checkSq = game.status === 'PLAYING' && inCheck(game.board, game.turn) ? findKing(game.board, game.turn) : null;
  const lastMove = game.moves[game.moves.length - 1];
  const nameOf = (team) => (isAi ? (team === playerTeam ? t('janggi.me') : t('janggi.ai_name', { level: t(`janggi.levels.${level}`) })) : teamLabel(t, team));
  const winnerLabel = teamLabel(t, game.winner === 'CHO' ? CHO : HAN);

  let status;
  if (game.status === 'FINISHED') status = null;
  else if (thinking) status = t('janggi.status.thinking');
  else if (isAi) status = game.turn === playerTeam ? <span dangerouslySetInnerHTML={{ __html: t('janggi.status.my_turn') }} /> : t('janggi.status.ai_turn');
  else status = <span dangerouslySetInnerHTML={{ __html: t('janggi.status.turn', { team: teamLabel(t, game.turn) }) }} />;

  const topTeam = flipped ? CHO : HAN;
  const bottomTeam = flipped ? HAN : CHO;
  const card = (team) => (
    <PlayerCard
      team={team}
      name={nameOf(team)}
      sub={teamLabel(t, team)}
      isTurn={game.status === 'PLAYING' && game.turn === team}
      score={team === CHO ? s.cho : s.han}
      captured={captured[team]}
    />
  );

  return (
    <div className="jg-layout">
      <div>
        <div style={{ marginBottom: 10 }}>{card(topTeam)}</div>
        <div className="jg-board-wrap">
          <JanggiBoard
            board={game.board}
            flipped={flipped}
            selected={selected}
            targets={targets}
            lastMove={lastMove}
            checkSq={checkSq}
            onSquare={onSquare}
            disabled={!myTurn}
          />
          {banner && <div key={banner.key} className={`jg-banner${banner.type === 'info' ? ' is-info' : ''}`}>{banner.text}</div>}
        </div>
        <div style={{ marginTop: 10 }}>{card(bottomTeam)}</div>
      </div>

      <div className="jg-side">
        <div className="jg-panel">
          {game.status === 'FINISHED' ? (
            <div className="jg-result">
              <strong>{isAi ? t(game.winner === (playerTeam === CHO ? 'CHO' : 'HAN') ? 'janggi.result.win' : 'janggi.result.lose') : t('janggi.result.team_wins', { team: winnerLabel })}</strong>
              {reasonText(t, game.reason)} · {t('janggi.result.score', { cho: s.cho, han: s.han })}
            </div>
          ) : (
            <p className="jg-status">{status}{game.bikjang && <><br />{t('janggi.status.bikjang')}</>}</p>
          )}
          <div className="jg-actions" style={{ marginTop: 12 }}>
            <button type="button" className="jg-btn" onClick={undo} disabled={history.length < 2 || (isAi && thinking)}>{t('janggi.actions.undo')}</button>
            <button
              type="button"
              className="jg-btn"
              onClick={pass}
              disabled={!myTurn || inCheck(game.board, game.turn)}
              title={t('janggi.actions.pass_title')}
            >
              {t('janggi.actions.pass')}
            </button>
            <button type="button" className="jg-btn danger" onClick={doResign} disabled={game.status !== 'PLAYING'}>{t('janggi.actions.resign')}</button>
            <button type="button" className="jg-btn" onClick={() => setFlip((f) => !f)}>{t('janggi.actions.flip')}</button>
            <button type="button" className="jg-btn" onClick={() => setSound((v) => !v)}>{t(sound ? 'janggi.actions.sound_off' : 'janggi.actions.sound_on')}</button>
            <button type="button" className="jg-btn primary" onClick={() => setPhase('setup')}>{t('janggi.actions.new_game')}</button>
          </div>
        </div>
        <MoveList notations={notations} />
      </div>
    </div>
  );
};

export default LocalGame;
