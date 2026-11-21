import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  N, BLACK, WHITE, EMPTY, coordOf, colorOf, isKing, isDark, legalMoves, countOf, newGame, playMove, replay, resignGame,
} from './engine.js';
import { playSound } from '../omok/sound.js';
import './Checkers.css';

const MODES = ['ai', 'local'];
const LEVELS = ['easy', 'normal', 'hard'];
const OPTS_KEY = 'tn.checkers.opts';
const colorKey = (c) => (c === BLACK ? 'black' : 'white');

const useOptions = () => {
  const [opts, setOpts] = useState(() => {
    const base = { sound: true, hints: true, flip: false };
    try { return { ...base, ...JSON.parse(localStorage.getItem(OPTS_KEY) || '{}') }; } catch { return base; }
  });
  const toggle = useCallback((key) => setOpts((o) => {
    const next = { ...o, [key]: !o[key] };
    try { localStorage.setItem(OPTS_KEY, JSON.stringify(next)); } catch { /* 저장 불가 환경 */ }
    return next;
  }), []);
  return [opts, toggle];
};

/** 연속 잡기 중간 모습: 고른 말을 prefix 끝으로 옮기고, 지금까지 잡힌 말은 흐리게 */
const partialView = (board, sel) => {
  if (!sel || !sel.prefix.length) return { board, ghosts: new Set() };
  const b = Int8Array.from(board);
  const to = sel.prefix[sel.prefix.length - 1];
  const p = b[sel.from];
  b[sel.from] = EMPTY;
  b[to] = p;
  return { board: b, ghosts: new Set(sel.captured) };
};

const Board = ({ game, view, ghosts, flip, movable, pickable, targets, sel, onCell }) => {
  const { t } = useTranslation();
  const last = game.last;
  const lastSquares = useMemo(() => new Set(last ? [last.from, ...last.path] : []), [last]);
  const order = useMemo(() => {
    const ids = Array.from({ length: N * N }, (_, i) => i);
    return flip ? ids.reverse() : ids;
  }, [flip]);
  const files = flip ? 'hgfedcba' : 'abcdefgh';
  const ranks = Array.from({ length: N }, (_, i) => (flip ? i + 1 : N - i));
  const selAt = sel ? (sel.prefix.length ? sel.prefix[sel.prefix.length - 1] : sel.from) : null;
  return (
    <div className="ck-board" role="grid" aria-label={t('checkers.board_label')}>
      <div className="ck-cols" aria-hidden="true">{files.split('').map((c) => <span key={c}>{c}</span>)}</div>
      <div className="ck-rows" aria-hidden="true">{ranks.map((r) => <span key={r}>{r}</span>)}</div>
      <div className="ck-grid">
        {order.map((i) => {
          const dark = isDark(i);
          const p = view[i];
          const col = colorOf(p);
          const isTarget = targets.has(i);
          const canPick = pickable.has(i);
          const label = `${coordOf(i)} ${col ? `${t(`checkers.${colorKey(col)}`)}${isKing(p) ? ` ${t('checkers.king')}` : ''}` : isTarget ? t('checkers.can_move') : ''}`;
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              className={`ck-cell${dark ? ' dark' : ' light'}${isTarget ? ' is-target' : ''}${movable.has(i) ? ' is-movable' : ''}${selAt === i ? ' is-sel' : ''}${lastSquares.has(i) ? ' is-last' : ''}`}
              aria-label={label}
              disabled={!dark || (!isTarget && !canPick)}
              onClick={() => onCell(i)}
            >
              {ghosts.has(i) && <span className={`ck-piece ${colorKey(colorOf(game.board[i]))} is-ghost`} />}
              {col !== 0 && !ghosts.has(i) && (
                <span key={`${i}-${game.moves.length}`} className={`ck-piece ${colorKey(col)}${isKing(p) ? ' king' : ''}${last && last.path[last.path.length - 1] === i ? ' is-new' : ''}`}>
                  {isKing(p) && <span className="ck-crown" aria-hidden="true">♛</span>}
                </span>
              )}
              {isTarget && <span className="ck-dot" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const CheckersPage = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const mode = MODES.includes(params.get('mode')) ? params.get('mode') : 'ai';
  const isAi = mode === 'ai';
  const [opts, toggle] = useOptions();

  const [phase, setPhase] = useState('setup');
  const [colorChoice, setColorChoice] = useState('black');
  const [level, setLevel] = useState('normal');
  const [playerColor, setPlayerColor] = useState(BLACK);
  const [game, setGame] = useState(newGame);
  const [sel, setSel] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [resultOpen, setResultOpen] = useState(true);
  const [toast, setToast] = useState(null);

  const gameRef = useRef(game);
  gameRef.current = game;
  const workerRef = useRef(null);
  const requestRef = useRef(0);
  const soundRef = useRef(opts.sound);
  soundRef.current = opts.sound;
  const toastTimer = useRef(null);

  const showToast = useCallback((text) => {
    clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    if (!isAi) return undefined;
    const worker = new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    return () => worker.terminate();
  }, [isAi]);

  useEffect(() => {
    setPhase('setup');
    setThinking(false);
    setSel(null);
    requestRef.current += 1;
  }, [mode]);

  const commit = useCallback((next) => {
    const mover = gameRef.current.turn;
    setGame(next);
    setSel(null);
    playSound(colorKey(mover), soundRef.current);
    if (next.last && next.last.captured.length > 1) showToast(t('checkers.multi', { n: next.last.captured.length }));
    if (next.status === 'FINISHED') {
      setResultOpen(true);
      const kind = next.winner == null ? 'draw' : (!isAi || next.winner === playerColor) ? 'win' : 'lose';
      setTimeout(() => playSound(kind, soundRef.current), 380);
    }
  }, [isAi, playerColor, showToast, t]);

  const aiColor = 3 - playerColor;
  useEffect(() => {
    if (!isAi || phase !== 'playing' || game.status !== 'PLAYING' || game.turn !== aiColor) return;
    const worker = workerRef.current;
    if (!worker) return;
    const id = ++requestRef.current;
    setThinking(true);
    const started = Date.now();
    worker.onmessage = (e) => {
      if (e.data.id !== requestRef.current) return;
      setTimeout(() => {
        if (id !== requestRef.current) return;
        setThinking(false);
        const next = e.data.move ? playMove(gameRef.current, e.data.move) : null;
        if (next) commit(next);
      }, Math.max(0, 600 - (Date.now() - started)));
    };
    worker.postMessage({ id, board: game.board, color: aiColor, level });
  }, [isAi, phase, game, aiColor, level, commit]);

  const start = () => {
    requestRef.current += 1;
    const color = colorChoice === 'random' ? (Math.random() < 0.5 ? BLACK : WHITE) : colorChoice === 'white' ? WHITE : BLACK;
    setPlayerColor(color);
    setGame(newGame());
    setSel(null);
    setThinking(false);
    setResultOpen(true);
    setPhase('playing');
    playSound('start', opts.sound);
  };

  const canPlay = phase === 'playing' && game.status === 'PLAYING' && !thinking && (!isAi || game.turn === playerColor);
  const moves = useMemo(() => (canPlay ? legalMoves(game.board, game.turn) : []), [game, canPlay]);
  const forced = moves.length > 0 && moves[0].captured.length > 0;

  // 지금 고른 말·경로에 맞는 수와 다음에 내릴 수 있는 칸
  const candidates = useMemo(() => (sel ? moves.filter((m) => m.from === sel.from && sel.prefix.every((v, k) => m.path[k] === v)) : []), [moves, sel]);
  const targets = useMemo(() => new Set(candidates.filter((m) => m.path.length > (sel?.prefix.length ?? 0)).map((m) => m.path[sel.prefix.length])), [candidates, sel]);
  const movable = useMemo(() => {
    if (!canPlay || (sel && sel.prefix.length)) return new Set();
    return new Set(moves.map((m) => m.from));
  }, [moves, canPlay, sel]);
  const { board: view, ghosts } = useMemo(() => partialView(game.board, sel), [game.board, sel]);

  const onCell = (i) => {
    if (!canPlay) return;
    if (targets.has(i)) {
      const prefix = [...sel.prefix, i];
      const left = candidates.filter((m) => m.path[prefix.length - 1] === i);
      const done = left.find((m) => m.path.length === prefix.length);
      if (done && left.length === 1) {
        const next = playMove(game, done);
        if (next) commit(next);
        return;
      }
      const cap = left[0].captured[prefix.length - 1];
      playSound('select', opts.sound);
      setSel({ ...sel, prefix, captured: [...sel.captured, cap] });
      return;
    }
    if (movable.has(i)) {
      playSound('select', opts.sound);
      setSel(sel && sel.from === i ? null : { from: i, prefix: [], captured: [] });
      return;
    }
    if (colorOf(game.board[i]) === game.turn && forced) showToast(t('checkers.must_capture'));
  };

  // 잡을 수 있는데 다른 말을 누르면 알려 주기 위해, 내 말 중 못 움직이는 말도 눌리게
  const pickable = useMemo(() => {
    if (!canPlay) return new Set();
    if (sel && sel.prefix.length) return targets;
    const s = new Set(movable);
    for (const x of targets) s.add(x);
    if (forced) for (let i = 0; i < N * N; i += 1) if (colorOf(game.board[i]) === game.turn) s.add(i);
    return s;
  }, [movable, targets, canPlay, sel, forced, game.board, game.turn]);

  const undo = () => {
    requestRef.current += 1;
    setThinking(false);
    setSel(null);
    let cut = game.moves.length - 1;
    if (isAi) {
      while (cut >= 0 && replay(game.moves, cut).turn !== playerColor) cut -= 1;
    }
    if (cut < 0) return;
    setGame(replay(game.moves, cut));
  };

  const resign = () => {
    if (!window.confirm(t('checkers.confirm_resign'))) return;
    requestRef.current += 1;
    setThinking(false);
    commit(resignGame(game, isAi ? playerColor : game.turn));
  };

  const counts = countOf(game.board);
  const finished = game.status === 'FINISHED';
  const nameOf = (c) => (isAi ? (c === playerColor ? t('checkers.you') : t('checkers.ai_name', { level: t(`checkers.levels.${level}`) })) : t(`checkers.player_${colorKey(c)}`));
  const flip = isAi ? playerColor === WHITE : opts.flip;

  let status;
  if (finished) status = t('checkers.status.finished');
  else if (thinking) status = t('checkers.status.thinking');
  else if (sel && sel.prefix.length) status = t('checkers.status.continue');
  else if (forced) status = t('checkers.status.must_capture');
  else if (isAi) status = t('checkers.status.your_turn');
  else status = t('checkers.status.turn', { color: t(`checkers.${colorKey(game.turn)}`) });

  let resultTitle = t('checkers.result.draw');
  let kind = 'draw';
  if (game.winner != null) {
    kind = !isAi || game.winner === playerColor ? 'win' : 'lose';
    resultTitle = isAi ? t(`checkers.result.${kind}`) : t(`checkers.result.${colorKey(game.winner)}_wins`);
  }
  const resultText = game.reason === 'resign'
    ? t('checkers.result.resigned', { color: t(`checkers.${colorKey(game.resigned)}`) })
    : t(`checkers.result.reason_${game.reason || 'captured'}`, { color: game.winner ? t(`checkers.${colorKey(3 - game.winner)}`) : '' });

  const optList = [['sound', opts.sound ? '🔊' : '🔇'], ['hints', '◌']];
  if (!isAi) optList.push(['flip', '⇅']);

  const choice = (active, onClick, title, desc, key) => (
    <button key={key} type="button" className={`ck-choice${active ? ' is-active' : ''}`} aria-pressed={active} onClick={onClick}>
      {title}<small>{desc}</small>
    </button>
  );

  const rules = t('checkers.rules', { returnObjects: true });

  return (
    <div className="ck-page">
      <Helmet>
        <title>{t('checkers.meta_title')}</title>
        <meta name="description" content={t('checkers.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/play/checkers" />
      </Helmet>
      <div className="ck-stage">
        <div className="ck-topbar">
          <h1 className="ck-title"><span className="ck-logo" aria-hidden="true" />{t('checkers.title')}</h1>
          <div className="ck-tabs" role="tablist">
            {MODES.map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} className={`ck-tab${mode === m ? ' is-active' : ''}`} onClick={() => setParams({ mode: m })}>
                {t(`checkers.modes.${m}`)}
              </button>
            ))}
          </div>
          <div className="ck-opts">
            {optList.map(([k, icon]) => (
              <button key={k} type="button" className={`ck-opt${opts[k] ? ' is-on' : ''}`} aria-pressed={opts[k]} title={t(`checkers.opts.${k}`)} aria-label={t(`checkers.opts.${k}`)} onClick={() => toggle(k)}>
                <span aria-hidden="true">{icon}</span><small>{t(`checkers.opts.${k}_short`)}</small>
              </button>
            ))}
          </div>
        </div>

        {phase === 'setup' ? (
          <div className="ck-setup-wrap">
            <div className="ck-setup">
              <h2>{t(isAi ? 'checkers.setup.ai_title' : 'checkers.setup.local_title')}</h2>
              {!isAi && <p className="ck-hint-text">{t('checkers.setup.local_desc')}</p>}
              {isAi && (
                <>
                  <div>
                    <div className="ck-label">{t('checkers.setup.my_color')}</div>
                    <div className="ck-choices">
                      {['black', 'white', 'random'].map((c) => choice(colorChoice === c, () => setColorChoice(c), (
                        <span className="ck-choice-title">{c !== 'random' && <span className={`ck-dot-icon ${c}`} aria-hidden="true" />}{t(`checkers.setup.${c}`)}</span>
                      ), t(`checkers.setup.${c}_desc`), c))}
                    </div>
                  </div>
                  <div>
                    <div className="ck-label">{t('checkers.setup.level')}</div>
                    <div className="ck-choices">
                      {LEVELS.map((k) => choice(level === k, () => setLevel(k), t(`checkers.levels.${k}`), t(`checkers.levels.${k}_desc`), k))}
                    </div>
                  </div>
                </>
              )}
              <button type="button" className="ck-btn primary big" onClick={start}>{t('checkers.actions.start')}</button>
            </div>
          </div>
        ) : (
          <div className="ck-main">
            <div className="ck-score">
              {[BLACK, WHITE].map((c) => (
                <div key={c} className={`ck-player ${colorKey(c)}${!finished && game.turn === c ? ' is-turn' : ''}`}>
                  <span className={`ck-dot-icon ${colorKey(c)}`} aria-hidden="true" />
                  <div className="ck-player-text">
                    <div className="ck-player-name">{nameOf(c)}{isAi && c === aiColor && thinking && <em>{t('checkers.status.thinking_short')}</em>}</div>
                    <div className="ck-player-sub">{t('checkers.pieces', { n: counts[c], k: counts.kings[c] })}</div>
                  </div>
                  <strong className="ck-count">{counts[c]}</strong>
                </div>
              ))}
            </div>
            <div className="ck-board-area">
              <div className="ck-board-fit">
                <Board
                  game={game}
                  view={view}
                  ghosts={ghosts}
                  flip={flip}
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
                      <p>{resultText}</p>
                      <div className="ck-result-actions">
                        <button type="button" className="ck-btn primary" onClick={start}>{t('checkers.actions.again')}</button>
                        <button type="button" className="ck-btn" onClick={() => setResultOpen(false)}>{t('checkers.actions.view_board')}</button>
                        <button type="button" className="ck-btn" onClick={() => setPhase('setup')}>{t('checkers.actions.new_game')}</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="ck-side">
              <p className="ck-status">
                {!finished && <span className={`ck-dot-icon small ${colorKey(game.turn)}`} aria-hidden="true" />}
                {status}
                <span className="ck-moves-n">{t('checkers.move_count', { n: game.moves.length })}</span>
              </p>
              <div className="ck-actions">
                <button type="button" className="ck-btn" onClick={undo} disabled={!game.moves.length || (finished && game.resigned != null)}>{t('checkers.actions.undo')}</button>
                {finished
                  ? <button type="button" className="ck-btn primary" onClick={start}>{t('checkers.actions.again')}</button>
                  : <button type="button" className="ck-btn danger" onClick={resign}>{t('checkers.actions.resign')}</button>}
                <button type="button" className="ck-btn" onClick={() => setPhase('setup')}>{t('checkers.actions.new_game')}</button>
              </div>
              {sel && sel.prefix.length > 0 && (
                <button type="button" className="ck-btn" onClick={() => setSel(null)}>{t('checkers.actions.cancel_jump')}</button>
              )}
              <p className="ck-tip">{t('checkers.tip')}</p>
            </div>
          </div>
        )}
        {toast && <div className="ck-toast" role="status">{toast}</div>}
      </div>

      <div className="ck-below">
        <details className="ck-panel" open>
          <summary>{t('checkers.rules_title')}</summary>
          <ul>{Array.isArray(rules) && rules.map(([name, desc]) => <li key={name}><b>{name}</b>: {desc}</li>)}</ul>
        </details>
        <Link className="tn-guide-link" to="/rules/checkers-guide">{t('rules.link_checkers')} →</Link>
      </div>
    </div>
  );
};

export default CheckersPage;
