import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LEVELS, PEERS, boxOf, colOf, dailySeed, generate, rowOf } from './engine';
import './Sudoku.css';

// 진행 중인 판과 최고 기록은 이 브라우저에만 저장한다
const SAVE_KEY = 'tn.sudoku.save';
const BEST_KEY = 'tn.sudoku.best';
const readJson = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const writeJson = (k, v) => {
  try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 못 해도 게임은 계속 */ }
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtTime = (s) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h ? `${h}:` : ''}${h ? String(m).padStart(2, '0') : m}:${String(sec).padStart(2, '0')}`;
};
const bit = (d) => 1 << d;
// 되돌리기 기록 (최근 200번)
const push = (s) => [...s.history.slice(-199), { cells: s.cells, notes: s.notes }];

const newState = (level, daily) => {
  const date = daily ? today() : null;
  const seed = daily ? dailySeed(date, level) : (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
  const g = generate(level, seed);
  return {
    game: { puzzle: g.puzzle, solution: g.solution, level, seed, daily: date },
    cells: g.puzzle.slice(),
    notes: new Array(81).fill(0),
    mistakes: 0,
    hints: 0,
    elapsed: 0,
    history: [],
  };
};

const SudokuPage = () => {
  const { t } = useTranslation();
  const [phase, setPhase] = useState('setup');
  const [level, setLevel] = useState('normal');
  const [daily, setDaily] = useState(false);
  const [st, setSt] = useState(null);
  const [sel, setSel] = useState(-1);
  const [noteMode, setNoteMode] = useState(false);
  const [showErrors, setShowErrors] = useState(() => readJson('tn.sudoku.errors', true));
  const [best, setBest] = useState(() => readJson(BEST_KEY, {}));
  const [saved, setSaved] = useState(() => readJson(SAVE_KEY, null));
  const [resultOpen, setResultOpen] = useState(true);
  const boardRef = useRef(null);

  const finished = !!st && st.cells.every((d, i) => d === st.game.solution[i]);
  const finishedRef = useRef(false);
  finishedRef.current = finished;

  // 진행 저장 (끝난 판은 지움)
  useEffect(() => {
    if (!st) return;
    if (finished) { writeJson(SAVE_KEY, null); setSaved(null); return; }
    const { history, ...rest } = st; // 되돌리기 기록은 저장하지 않음
    void history;
    writeJson(SAVE_KEY, rest);
  }, [st, finished]);
  useEffect(() => { writeJson('tn.sudoku.errors', showErrors); }, [showErrors]);

  // 시계: 화면이 보일 때만
  useEffect(() => {
    if (phase !== 'play' || !st || finished) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') setSt((s) => (s ? { ...s, elapsed: s.elapsed + 1 } : s));
    }, 1000);
    return () => clearInterval(id);
  }, [phase, finished, st?.game.seed]); // eslint-disable-line react-hooks/exhaustive-deps

  // 다 풀면 최고 기록
  useEffect(() => {
    if (!finished || !st) return;
    setResultOpen(true);
    setBest((b) => {
      const key = st.game.level;
      if (b[key] && b[key] <= st.elapsed) return b;
      const nb = { ...b, [key]: st.elapsed };
      writeJson(BEST_KEY, nb);
      return nb;
    });
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (lv = level, dl = daily) => {
    setSt(newState(lv, dl));
    setSel(-1);
    setNoteMode(false);
    setPhase('play');
  };
  const resume = () => {
    if (!saved) return;
    setSt({ ...saved, history: [] });
    setLevel(saved.game.level);
    setSel(-1);
    setPhase('play');
  };

  const input = useCallback((d) => {
    setSt((s) => {
      if (!s || sel < 0 || s.game.puzzle[sel]) return s;
      if (s.cells.every((v, i) => v === s.game.solution[i])) return s;
      if (noteMode && d) {
        if (s.cells[sel]) return s;
        const notes = s.notes.slice();
        notes[sel] ^= bit(d);
        return { ...s, notes, history: push(s) };
      }
      const cells = s.cells.slice();
      const notes = s.notes.slice();
      const next = d && cells[sel] !== d ? d : 0;
      if (cells[sel] === next && !notes[sel]) return s;
      cells[sel] = next;
      notes[sel] = 0;
      let { mistakes } = s;
      if (next) {
        if (next !== s.game.solution[sel]) mistakes++;
        else for (const p of PEERS[sel]) notes[p] &= ~bit(next); // 맞힌 숫자는 같은 줄·열·상자 메모에서 지움
      }
      return { ...s, cells, notes, mistakes, history: push(s) };
    });
  }, [sel, noteMode]);

  const undo = useCallback(() => {
    setSt((s) => {
      if (!s?.history.length) return s;
      const h = s.history[s.history.length - 1];
      return { ...s, cells: h.cells, notes: h.notes, history: s.history.slice(0, -1) };
    });
  }, []);

  const hint = useCallback(() => {
    setSt((s) => {
      if (!s) return s;
      const wrongOrEmpty = (i) => s.cells[i] !== s.game.solution[i];
      let i = sel >= 0 && wrongOrEmpty(sel) ? sel : -1;
      if (i < 0) {
        const pool = s.cells.map((_, k) => k).filter(wrongOrEmpty);
        if (!pool.length) return s;
        i = pool[Math.floor(Math.random() * pool.length)];
      }
      const cells = s.cells.slice();
      const notes = s.notes.slice();
      cells[i] = s.game.solution[i];
      notes[i] = 0;
      for (const p of PEERS[i]) notes[p] &= ~bit(cells[i]);
      setSel(i);
      return { ...s, cells, notes, hints: s.hints + 1, history: push(s) };
    });
  }, [sel]);

  // 키보드
  useEffect(() => {
    if (phase !== 'play') return undefined;
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!finishedRef.current) undo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (/^[1-9]$/.test(k)) { input(Number(k)); e.preventDefault(); return; }
      if (k === 'Backspace' || k === 'Delete' || k === '0') { input(0); e.preventDefault(); return; }
      if (k === 'n' || k === 'N') { setNoteMode((v) => !v); return; }
      const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[k];
      if (mv) {
        e.preventDefault();
        setSel((i) => {
          if (i < 0) return 40;
          const r = rowOf(i); const c = colOf(i);
          if (mv === -9) return ((r + 8) % 9) * 9 + c;
          if (mv === 9) return ((r + 1) % 9) * 9 + c;
          if (mv === -1) return r * 9 + ((c + 8) % 9);
          return r * 9 + ((c + 1) % 9);
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, input, undo]);

  const counts = useMemo(() => {
    const c = new Array(10).fill(0);
    if (st) st.cells.forEach((d, i) => { if (d && d === st.game.solution[i]) c[d]++; });
    return c;
  }, [st]);

  const rules = t('sudoku.rules', { returnObjects: true });
  const selVal = st && sel >= 0 ? st.cells[sel] : 0;

  const head = (
    <Helmet>
      <title>{t('sudoku.meta_title')}</title>
      <meta name="description" content={t('sudoku.meta_desc')} />
      <link rel="canonical" href="https://tnhub.kr/play/sudoku" />
    </Helmet>
  );

  if (phase === 'setup' || !st) {
    return (
      <div className="sd-page">
        {head}
        <div className="sd-setup">
          <h1>{t('sudoku.title')}</h1>
          <p className="sd-sub">{t('sudoku.subtitle')}</p>
          <div className="sd-label">{t('sudoku.level')}</div>
          <div className="sd-choices">
            {LEVELS.map((lv) => (
              <button key={lv} type="button" className={`sd-choice${level === lv ? ' is-active' : ''}`} aria-pressed={level === lv} onClick={() => setLevel(lv)}>
                {t(`sudoku.levels.${lv}`)}
                <small>{t(`sudoku.levels.${lv}_desc`)}</small>
                {best[lv] != null && <small className="sd-best">{t('sudoku.best', { time: fmtTime(best[lv]) })}</small>}
              </button>
            ))}
          </div>
          <label className="sd-check">
            <input type="checkbox" checked={daily} onChange={(e) => setDaily(e.target.checked)} />
            <span>{t('sudoku.daily', { date: today() })}</span>
          </label>
          <div className="sd-setup-actions">
            <button type="button" className="sd-btn primary big" onClick={() => start()}>{t('sudoku.start')}</button>
            {saved && (
              <button type="button" className="sd-btn big" onClick={resume}>
                {t('sudoku.resume', { level: t(`sudoku.levels.${saved.game.level}`), time: fmtTime(saved.elapsed) })}
              </button>
            )}
          </div>
          <details className="sd-panel">
            <summary>{t('sudoku.rules_title')}</summary>
            <ul>{Array.isArray(rules) && rules.map(([name, desc]) => <li key={name}><b>{name}</b>: {desc}</li>)}</ul>
          </details>
          <Link className="tn-guide-link" to="/rules/sudoku-guide">{t('rules.link_sudoku')} →</Link>
        </div>
      </div>
    );
  }

  const { game, cells, notes } = st;
  return (
    <div className="sd-page">
      {head}
      <div className="sd-play">
        <div className="sd-bar">
          <strong>{t(`sudoku.levels.${game.level}`)}{game.daily && <em>{t('sudoku.daily_tag', { date: game.daily })}</em>}</strong>
          <span>{t('sudoku.mistakes', { n: st.mistakes })}</span>
          <span>{t('sudoku.hints_used', { n: st.hints })}</span>
          <span className="sd-time" aria-label={t('sudoku.time')}>{fmtTime(st.elapsed)}</span>
        </div>

        <div className="sd-board-wrap">
          <div className="sd-board" ref={boardRef} role="grid" aria-label={t('sudoku.board_label')}>
            {cells.map((d, i) => {
              const given = !!game.puzzle[i];
              const wrong = showErrors && d && d !== game.solution[i];
              const peer = sel >= 0 && i !== sel && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel));
              const same = selVal && d === selVal && i !== sel;
              const cls = ['sd-cell', given && 'given', wrong && 'wrong', i === sel && 'sel', peer && 'peer', same && 'same',
                colOf(i) % 3 === 2 && colOf(i) < 8 && 'br', rowOf(i) % 3 === 2 && rowOf(i) < 8 && 'bb'].filter(Boolean).join(' ');
              return (
                <button key={i} type="button" className={cls} onClick={() => setSel(i)} role="gridcell"
                  aria-label={t('sudoku.cell_label', { r: rowOf(i) + 1, c: colOf(i) + 1, v: d || t('sudoku.empty') })}>
                  {d ? d : notes[i] ? (
                    <span className="sd-notes" aria-hidden="true">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <i key={n} className={selVal === n && notes[i] & bit(n) ? 'hl' : ''}>{notes[i] & bit(n) ? n : ''}</i>)}
                    </span>
                  ) : ''}
                </button>
              );
            })}
          </div>
          {finished && resultOpen && (
            <div className="sd-result" role="dialog" aria-label={t('sudoku.done')}>
              <div className="sd-result-box">
                <strong>{t('sudoku.done')}</strong>
                <p>{t('sudoku.done_detail', { time: fmtTime(st.elapsed), mistakes: st.mistakes, hints: st.hints })}</p>
                {best[game.level] === st.elapsed && <p className="sd-new-best">{t('sudoku.new_best')}</p>}
                <div className="sd-result-actions">
                  <button type="button" className="sd-btn primary" onClick={() => start(game.level, false)}>{t('sudoku.again')}</button>
                  <button type="button" className="sd-btn" onClick={() => setResultOpen(false)}>{t('sudoku.view_board')}</button>
                  <button type="button" className="sd-btn" onClick={() => setPhase('setup')}>{t('sudoku.new_game')}</button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="sd-pad">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button key={n} type="button" className={`sd-num${selVal === n ? ' is-on' : ''}`} disabled={finished || counts[n] >= 9} onClick={() => input(n)}
              aria-label={t('sudoku.num_label', { n, left: 9 - counts[n] })}>
              {n}<small>{9 - counts[n]}</small>
            </button>
          ))}
        </div>
        <div className="sd-tools">
          <button type="button" className="sd-btn" onClick={undo} disabled={finished || !st.history.length}>{t('sudoku.undo')}</button>
          <button type="button" className="sd-btn" onClick={() => input(0)} disabled={finished}>{t('sudoku.erase')}</button>
          <button type="button" className={`sd-btn${noteMode ? ' is-on' : ''}`} aria-pressed={noteMode} onClick={() => setNoteMode((v) => !v)}>
            {t('sudoku.notes')} {noteMode ? 'ON' : 'OFF'}
          </button>
          <button type="button" className="sd-btn" onClick={hint} disabled={finished}>{t('sudoku.hint')}</button>
        </div>
        <div className="sd-foot">
          <label className="sd-check small">
            <input type="checkbox" checked={showErrors} onChange={(e) => setShowErrors(e.target.checked)} />
            <span>{t('sudoku.show_errors')}</span>
          </label>
          <button type="button" className="sd-link" onClick={() => setPhase('setup')}>{t('sudoku.new_game')}</button>
        </div>
        <p className="sd-keys">{t('sudoku.keys')}</p>
      </div>
    </div>
  );
};

export default SudokuPage;
