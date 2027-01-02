import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { DRILLS, DRILL_AREAS, findDrill, matches, maskCmd, firstDiff } from '../../content/drills';
import { ARTICLES } from '../../content/articles';
import { PLAYBOOKS } from '../../content/playbooks';
import BookmarkButton from '../../components/BookmarkButton';
import CommandChips from '../../components/CommandChips';
import PartnerCard from '../../components/PartnerCard';
import PathNext from '../../components/PathNext';
import { notifyLearnChange } from '../../lib/learnSync';
import { readIncidentRecords } from '../../lib/incidentRecord';
import { INCIDENT_TITLES } from '../../lib/rocky/incidentData';
import './Drill.css';

const SITE = 'https://tnhub.kr';
const LEVELS = [1, 2, 3];
const KEY = (slug) => `tn.drill.${slug}`;
const readProg = (slug) => { try { return JSON.parse(localStorage.getItem(KEY(slug))) || {}; } catch { return {}; } };
const saveProg = (slug, v) => { try { localStorage.setItem(KEY(slug), JSON.stringify(v)); } catch { /* 저장 불가 */ } notifyLearnChange(); };
const fmtTime = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** 셸 출력 한 줄: 문자열, { t, c }, 또는 그 배열 */
const OutLine = ({ line }) => {
  if (typeof line === 'string') return <div>{line || ' '}</div>;
  const parts = Array.isArray(line) ? line : [line];
  return <div>{parts.map((p, i) => <span key={i} className={p.c ? `dr-c-${p.c}` : undefined}>{p.t}</span>)}</div>;
};

const Stars = ({ prog }) => {
  const { t } = useTranslation();
  const n = LEVELS.filter((l) => prog[`l${l}`]).length;
  return <span className="dr-stars" aria-label={t('drill.stars', { n })}>{LEVELS.map((l) => <span key={l} className={prog[`l${l}`] ? 'on' : ''}>★</span>)}</span>;
};

// 검색: 제목·설명·명령까지. 띄어 쓴 낱말이 모두 들어 있어야 맞음
const DR_HAY = new Map();
const drillMatch = (d, q) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  if (!DR_HAY.has(d.slug)) DR_HAY.set(d.slug, [d.title, d.desc, ...d.steps.flatMap((s) => [s.cmd, s.desc])].join('\n').toLowerCase());
  return words.every((w) => DR_HAY.get(d.slug).includes(w));
};

const DrillIndex = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const area = DRILL_AREAS.includes(params.get('area')) ? params.get('area') : 'all';
  const q = params.get('q') || '';
  const shown = (area === 'all' ? DRILLS : DRILLS.filter((d) => d.area === area)).filter((d) => drillMatch(d, q));
  const setQ = (v) => { const next = new URLSearchParams(params); if (v) next.set('q', v); else next.delete('q'); setParams(next, { replace: true }); };
  const pick = (a) => { const next = new URLSearchParams(params); if (a === 'all') next.delete('area'); else next.set('area', a); setParams(next, { replace: true }); };
  const [solved] = useState(() => Object.keys(readIncidentRecords()).filter((k) => INCIDENT_TITLES[k]).length);
  return (
    <>
      <Helmet>
        <title>{t('drill.meta_title')}</title>
        <meta name="description" content={t('drill.meta_desc')} />
        <link rel="canonical" href={`${SITE}/drill`} />
      </Helmet>
      <header className="dr-head">
        <h1>{t('drill.title')}</h1>
        <p>{t('drill.subtitle')}</p>
        <ol className="dr-levels-intro">
          {LEVELS.map((l) => <li key={l}><b>{t(`drill.level_${l}`)}</b> {t(`drill.level_${l}_desc`)}</li>)}
        </ol>
        <div className="dr-incident">
          <div><b>{t('drill.incident_title')}{solved > 0 && <small className="dr-incident-n">{t('drill.incident_solved', { n: solved, total: Object.keys(INCIDENT_TITLES).length })}</small>}</b><span>{t('drill.incident_desc')}</span></div>
          <span className="dr-incident-btns">
            <Link className="tn-btn tn-btn-primary" to={`/play/linux?cmd=${encodeURIComponent('sudo -i; incident start')}`}>{t('drill.incident_go')}</Link>
            <Link className="tn-btn tn-btn-ghost" to={`/play/linux?cmd=${encodeURIComponent('sudo -i; incident exam')}`}>{t('drill.incident_exam')}</Link>
            <Link className="dr-incident-all" to="/incident">{t('drill.incident_all')} →</Link>
          </span>
        </div>
      </header>
      <div className="dr-areas" role="tablist" aria-label={t('drill.area_label')}>
        {['all', ...DRILL_AREAS].map((a) => {
          const n = a === 'all' ? DRILLS.length : DRILLS.filter((d) => d.area === a).length;
          return <button key={a} type="button" role="tab" aria-selected={area === a} className={area === a ? 'on' : ''} disabled={!n} onClick={() => pick(a)}>{t(`drill.areas.${a}`)} <span>{n}</span></button>;
        })}
      </div>
      <div className="dr-search">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('drill.search_ph')} aria-label={t('drill.search_label')} />
        {q && <span aria-live="polite">{t('drill.search_count', { n: shown.length })}</span>}
      </div>
      {shown.length === 0 && <p className="dr-empty">{t('drill.search_none')}</p>}
      <ul className="dr-list">
        {shown.map((d) => (
          <li key={d.slug}>
            <Link to={`/drill/${d.slug}`} className="dr-card">
              <span className="dr-card-top">
                <span className="dr-card-area">{t(`drill.areas.${d.area}`)}</span>
                {d.shell && <span className="dr-badge">{t('drill.shell_badge')}</span>}
                <Stars prog={readProg(d.slug)} />
              </span>
              <strong>{d.title}</strong>
              <span className="dr-card-desc">{d.desc}</span>
              <span className="dr-card-meta">{t('drill.steps_n', { n: d.steps.length })}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="dr-foot">{t('drill.foot')} <Link to="/play/typeracer">{t('drill.foot_racer')}</Link> · <Link to="/play/linux">{t('drill.foot_shell')}</Link> · <Link to="/playbook">{t('drill.foot_playbook')}</Link></p>
      <PartnerCard slot="drill" />
    </>
  );
};

const DrillRun = ({ drill }) => {
  const { t } = useTranslation();
  const [level, setLevel] = useState(() => { const p = readProg(drill.slug); return p.l2 ? 3 : p.l1 ? 2 : 1; });
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState('');
  const [log, setLog] = useState([]);
  const [wrong, setWrong] = useState(0); // 이 단계에서 틀린 횟수
  const [hint, setHint] = useState(0); // 이 단계에서 본 힌트 (0 없음, 1 빈칸, 2 정답)
  const [stats, setStats] = useState({ miss: 0, hints: 0 });
  const [diffAt, setDiffAt] = useState(-1);
  const [shake, setShake] = useState(false);
  const [startAt, setStartAt] = useState(0);
  const [result, setResult] = useState(null);
  const [prog, setProg] = useState(() => readProg(drill.slug));
  const shellRef = useRef(null);
  const [shellReady, setShellReady] = useState(!drill.shell);
  const [prompt, setPrompt] = useState('$ ');
  const inputRef = useRef(null);
  const logRef = useRef(null);

  const reset = useCallback(async (lv) => {
    setIdx(0); setInput(''); setLog([]); setWrong(0); setHint(0); setStats({ miss: 0, hints: 0 }); setDiffAt(-1); setStartAt(0); setResult(null);
    if (lv) setLevel(lv);
    if (drill.shell) {
      setShellReady(false);
      const { createRockyShell } = await import('../../lib/rocky/shell');
      shellRef.current = createRockyShell({ user: 'guest' });
      setPrompt(shellRef.current.prompt());
      setShellReady(true);
    } else setPrompt(drill.prompt || '[dev@web01 ~]$ ');
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 0);
  }, [drill]);

  useEffect(() => { reset(); }, [reset]);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [log]);

  const step = drill.steps[idx];
  const done = idx >= drill.steps.length;
  const reveal = level === 1 || hint >= 2 || wrong >= 3;
  const masked = level === 2 || hint === 1;

  const finish = useCallback((finalStats) => {
    const ms = Date.now() - (startAt || Date.now());
    const key = `l${level}`;
    const prev = prog[key];
    const clean = finalStats.hints === 0;
    const next = { ...prog };
    if (clean || level === 1) next[key] = { ms: prev ? Math.min(prev.ms, ms) : ms, miss: prev ? Math.min(prev.miss, finalStats.miss) : finalStats.miss };
    saveProg(drill.slug, next); setProg(next);
    setResult({ ms, ...finalStats, cleared: !!next[key], best: !prev || ms < prev.ms });
  }, [startAt, level, prog, drill.slug]);

  const submit = () => {
    if (done || !step || !shellReady) return;
    if (!matches(step, input)) {
      const w = wrong + 1;
      setWrong(w); setStats((s) => ({ ...s, miss: s.miss + 1 })); setDiffAt(firstDiff(step.cmd, input));
      if (w === 3 && level === 3 && hint < 2) setStats((s) => ({ ...s, hints: s.hints + 1 }));
      setShake(true); setTimeout(() => setShake(false), 350);
      return;
    }
    const typed = input.trim();
    let lines = [];
    let nextPrompt = prompt;
    if (drill.shell && shellRef.current) {
      const r = shellRef.current.exec(typed);
      lines = r.lines || [];
      nextPrompt = shellRef.current.prompt();
    } else lines = step.out || [];
    const entry = { prompt, cmd: typed, lines, why: level > 1 ? step.why : null, desc: step.desc };
    setLog((l) => [...l, entry]);
    setPrompt(nextPrompt);
    setInput(''); setWrong(0); setHint(0); setDiffAt(-1);
    const ni = idx + 1;
    setIdx(ni);
    if (ni >= drill.steps.length) finish(stats);
  };

  const onKey = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  };
  const onChange = (e) => {
    if (!startAt) setStartAt(Date.now());
    setInput(e.target.value); setDiffAt(-1);
  };
  const askHint = () => {
    if (hint >= 2) return;
    setHint((h) => h + 1); setStats((s) => ({ ...s, hints: s.hints + 1 }));
    inputRef.current?.focus({ preventScroll: true });
  };

  // 1단계: 친 글자 색칠
  const typedView = useMemo(() => {
    if (!step) return null;
    const target = masked && !reveal ? maskCmd(step) : step.cmd;
    let bad = -1;
    for (let i = 0; i < input.length; i++) if (input[i] !== step.cmd[i]) { bad = i; break; }
    return target.split('').map((ch, i) => {
      let cls = 'rest';
      if (i < input.length) cls = bad >= 0 && i >= bad ? 'bad' : 'ok';
      if (i === input.length) cls += ' cur';
      const shown = masked && !reveal && i < input.length ? input[i] : ch;
      return <span key={i} className={`dr-ch ${cls}`}>{shown === ' ' ? '\u00a0' : shown}</span>;
    });
  }, [step, input, masked, reveal]);

  const playbook = drill.related?.playbook && PLAYBOOKS.find((p) => p.slug === drill.related.playbook);
  const learn = (drill.related?.learn || []).map((s) => ARTICLES.find((a) => a.slug === s)).filter(Boolean);
  const pct = Math.round((idx / drill.steps.length) * 100);

  return (
    <article>
      <Helmet>
        <title>{`${drill.title} | ${t('drill.title')} | TerminalNexus`}</title>
        <meta name="description" content={drill.desc} />
        <link rel="canonical" href={`${SITE}/drill/${drill.slug}`} />
      </Helmet>
      <nav className="dr-crumb"><Link to="/drill">{t('drill.title')}</Link><span aria-hidden="true">/</span><Link to={`/drill?area=${drill.area}`}>{t(`drill.areas.${drill.area}`)}</Link></nav>
      <header className="dr-head">
        <h1>{drill.title}</h1>
        <BookmarkButton path={`/drill/${drill.slug}`} title={drill.title} kind="drill" />
        <p>{drill.desc}</p>
      </header>

      <div className="dr-bar">
        <div className="dr-level" role="radiogroup" aria-label={t('drill.level_label')}>
          {LEVELS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={level === l} className={level === l ? 'on' : ''} onClick={() => reset(l)}>
              {prog[`l${l}`] ? '★ ' : ''}{t(`drill.level_${l}`)}
            </button>
          ))}
        </div>
        <span className="dr-count">{t('drill.progress', { done: Math.min(idx, drill.steps.length), total: drill.steps.length })} · {t('drill.miss', { n: stats.miss })} · {t('drill.hints', { n: stats.hints })}</span>
      </div>
      <div className="dr-progress" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>

      <div className="dr-term" onClick={() => inputRef.current?.focus({ preventScroll: true })} role="presentation">
        <div className="dr-log" ref={logRef} aria-live="polite">
          {drill.shell && log.length === 0 && <div className="dr-c-dim">{t('drill.shell_note')}</div>}
          {log.map((e, i) => (
            <div key={i} className="dr-entry">
              <div><span className="dr-prompt">{e.prompt}</span>{e.cmd}</div>
              {e.lines.map((l, j) => <OutLine key={j} line={l} />)}
              {e.why && <div className="dr-why-log">↳ {e.why}</div>}
            </div>
          ))}
        </div>
        {!done && step && (
          <div className={`dr-now ${shake ? 'shake' : ''}`}>
            <div className="dr-task">
              <span className="dr-step-no">{idx + 1}/{drill.steps.length}</span>
              <strong>{step.desc}</strong>
            </div>
            {level === 1 && step.why && <p className="dr-why">{step.why}</p>}
            {level === 1 && <CommandChips code={step.cmd} />}
            {(level < 3 || hint > 0 || wrong >= 3) && <div className="dr-target" aria-label={t('drill.target')}>{typedView}</div>}
            {diffAt >= 0 && <p className="dr-diff" role="alert">{t('drill.diff_at', { n: diffAt + 1 })}{level === 3 && wrong < 3 ? ` ${t('drill.left', { n: 3 - wrong })}` : ''}</p>}
            <label className="dr-input-row">
              <span className="dr-prompt">{prompt}</span>
              <input
                ref={inputRef}
                value={input}
                onChange={onChange}
                onKeyDown={onKey}
                disabled={!shellReady}
                aria-label={t('drill.input_label')}
                autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              />
            </label>
            <div className="dr-actions">
              <button type="button" onClick={submit} className="dr-enter">{t('drill.enter')}</button>
              {level > 1 && hint < 2 && wrong < 3 && <button type="button" onClick={askHint}>{hint === 0 && level === 3 ? t('drill.hint_mask') : t('drill.hint_full')}</button>}
              <button type="button" onClick={() => reset()}>{t('drill.restart')}</button>
            </div>
          </div>
        )}
      </div>

      {result && (
        <section className="dr-result" aria-live="polite">
          <h2>{t('drill.done_title', { level: t(`drill.level_${level}`) })}</h2>
          <p className="dr-result-nums">
            <span><b>{fmtTime(result.ms)}</b>{t('drill.time')}</span>
            <span><b>{result.miss}</b>{t('drill.miss_label')}</span>
            <span><b>{result.hints}</b>{t('drill.hints_label')}</span>
          </p>
          <p>{result.cleared && (level === 1 || result.hints === 0) ? t('drill.cleared') : t('drill.not_cleared')}{result.best && result.cleared ? ` ${t('drill.best')}` : ''}</p>
          <div className="dr-actions">
            {level < 3 && <button type="button" className="dr-enter" onClick={() => reset(level + 1)}>{t('drill.next_level', { level: t(`drill.level_${level + 1}`) })}</button>}
            <button type="button" onClick={() => reset()}>{t('drill.again')}</button>
            {drill.shell && <Link to="/play/linux">{t('drill.try_shell')}</Link>}
          </div>
        </section>
      )}

      <PathNext kind="drill" slug={drill.slug} />

      <section className="dr-sheet">
        <h2>{t('drill.sheet')}</h2>
        <p className="dr-sheet-note">{t('drill.sheet_note')}</p>
        <details>
          <summary>{t('drill.sheet_open', { n: drill.steps.length })}</summary>
          <ol>
            {drill.steps.map((s, i) => (
              <li key={i}><code>{s.cmd}</code><span>{s.desc}</span>{s.why && <small>{s.why}</small>}</li>
            ))}
          </ol>
        </details>
      </section>

      {(playbook || learn.length > 0 || drill.related?.tools?.length > 0) && (
        <section className="dr-related">
          <h2>{t('drill.related')}</h2>
          {playbook && <Link to={`/playbook/${playbook.slug}`}><span>{t('drill.rel_playbook')}</span>{playbook.title}</Link>}
          {learn.map((a) => <Link key={a.slug} to={`/learn/${a.slug}`}><span>{t('drill.rel_learn')}</span>{a.title}</Link>)}
          {(drill.related?.tools || []).map((id) => <Link key={id} to={`/tools/${id}`}><span>{t('drill.rel_tool')}</span>{t(`tools.${id}.name`)}</Link>)}
        </section>
      )}
    </article>
  );
};

const DrillPage = () => {
  const { slug } = useParams();
  const drill = slug ? findDrill(slug) : null;
  if (slug && !drill) return <Navigate to="/drill" replace />;
  return <div className="dr-page">{drill ? <DrillRun key={drill.slug} drill={drill} /> : <DrillIndex />}</div>;
};

export default DrillPage;
