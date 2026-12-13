import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { createClipPlayer } from '../../../util/youtubePlayer';
import LyricQuizOnline from './LyricQuizOnline';
import './LyricQuizPage.css';

// 노래 가사 맞히기: 공식 유튜브 영상의 하이라이트 구간을 틀어 주고, 빈칸 뚫린 가사의 정답을 1~5번 중에 고른다.
// 문제(영상 주소, 구간, 가사, 오답)는 관리자가 등록한다. 음원과 가사를 이 사이트가 따로 저장·배포하지 않는다.

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const ANSWER_SEC = 20;      // 구간이 시작된 뒤 고를 수 있는 시간
const MAX_REPLAY = 2;       // 다시 듣기 횟수
const BEST_KEY = 'tn.lyrics.best';
const TYPES = [['lyric', '빈칸 가사', '가사 한 줄의 빈칸 채우기'], ['title', '곡 제목', '하이라이트만 듣고 제목 맞히기']];
const bestKey = (type) => (type === 'title' ? `${BEST_KEY}.title` : BEST_KEY);

const grade = (score, total) => {
  const r = total ? score / total : 0;
  if (r === 1) return ['S', '귀가 정답 스캐너'];
  if (r >= 0.8) return ['A', '노래방 단골'];
  if (r >= 0.6) return ['B', '흥얼거림 장인'];
  if (r >= 0.4) return ['C', '아는 노래인데…'];
  return ['D', '다시 한 번 들어 볼까요'];
};

const readBest = (type) => { try { return JSON.parse(localStorage.getItem(bestKey(type))) || null; } catch { return null; } };

export default function LyricQuizPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ROLE_ADMIN';
  const [phase, setPhase] = useState('ready');   // ready | loading | play | done | empty | error
  const [count, setCount] = useState(10);
  const [type, setType] = useState('lyric');
  const [playType, setPlayType] = useState('lyric'); // 지금 진행 중인 게임 종류
  const [rounds, setRounds] = useState([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(null);     // 고른 보기 (시간 초과면 '')
  const [result, setResult] = useState(null);     // 서버 정답 확인 결과
  const [history, setHistory] = useState([]);
  const [left, setLeft] = useState(ANSWER_SEC);
  const [replays, setReplays] = useState(MAX_REPLAY);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const [best, setBest] = useState(() => readBest('lyric'));
  const playerEl = useRef(null);
  const player = useRef(null);
  const [stats, setStats] = useState(null);   // 등록된 곡·문제 수
  const [params, setParams] = useSearchParams();
  const online = params.get('mode') === 'online';

  const switchMode = (toOnline) => {
    if (toOnline === online) return;
    player.current?.pause();
    setPhase('ready');
    setParams(toOnline ? { mode: 'online' } : {});
  };

  const round = rounds[idx];
  const score = history.filter((h) => h.correct).length;

  // 등록된 곡·문제 수 (시작 가능 여부)
  useEffect(() => {
    let alive = true;
    fetch(`${API}/lyric-quiz/stats`).then((r) => (r.ok ? r.json() : null)).then((v) => { if (alive && v) setStats(v); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const ready = !stats || (type === 'title' ? stats.songs >= stats.minSongsForTitle : stats.lyricQuestions > 0);

  // 플레이어 정리
  useEffect(() => () => player.current?.destroy(), []);

  const playRound = useCallback((r) => {
    if (!player.current || !r) return;
    setPlaying(true);
    player.current.playClip(r.youtubeId, r.startSec, r.endSec, () => setPlaying(false));
  }, []);

  const start = async () => {
    setPhase('loading');
    setError('');
    try {
      const res = await fetch(`${API}/lyric-quiz/play?count=${count}&type=${type}`);
      if (!res.ok) throw new Error('문제를 불러오지 못했어요.');
      const list = await res.json();
      if (!list.length) { setPhase('empty'); return; }
      if (!player.current) {
        player.current = await createClipPlayer(playerEl.current);
      }
      setRounds(list);
      setPlayType(type);
      setHistory([]);
      setIdx(0);
      setPicked(null);
      setResult(null);
      setReplays(MAX_REPLAY);
      setLeft(ANSWER_SEC);
      setPhase('play');
      playRound(list[0]);
    } catch (e) {
      setError(e.message || '문제를 불러오지 못했어요.');
      setPhase('error');
    }
  };

  const choose = useCallback(async (choice) => {
    if (!round || picked !== null) return;
    setPicked(choice);
    try {
      const res = await fetch(`${API}/lyric-quiz/${round.id}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choice, type: playType }),
      });
      const r = await res.json();
      setResult(r);
      setHistory((h) => [...h, { ...r, picked: choice }]);
      // 정답을 확인한 뒤 같은 구간을 한 번 더 들려 준다
      playRound(round);
    } catch {
      setResult({ correct: false, answer: '?', title: '', artist: '', lyric: '' });
      setHistory((h) => [...h, { correct: false, answer: '?', picked: choice }]);
    }
  }, [round, picked, playRound, playType]);

  const next = useCallback(() => {
    if (idx + 1 >= rounds.length) {
      player.current?.pause();
      const total = rounds.length;
      const prev = readBest(playType);
      if (!prev || score / total > prev.score / prev.total || (score / total === prev.score / prev.total && total > prev.total)) {
        const b = { score, total, at: new Date().toISOString().slice(0, 10) };
        try { localStorage.setItem(bestKey(playType), JSON.stringify(b)); } catch { /* 저장 불가 */ }
        setBest(b);
      }
      setPhase('done');
      return;
    }
    const n = idx + 1;
    setIdx(n);
    setPicked(null);
    setResult(null);
    setReplays(MAX_REPLAY);
    setLeft(ANSWER_SEC);
    playRound(rounds[n]);
  }, [idx, rounds, score, playRound, playType]);

  const replay = () => {
    if (replays <= 0 || picked !== null) return;
    setReplays((r) => r - 1);
    playRound(round);
  };

  // 남은 시간 (고르기 전까지만 줄어듦)
  useEffect(() => {
    if (phase !== 'play' || picked !== null) return undefined;
    if (left <= 0) { choose(''); return undefined; }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, picked, left, choose]);

  // 키보드: 1~5 고르기, Enter 다음, R 다시 듣기
  useEffect(() => {
    if (phase !== 'play' || online) return undefined;
    const h = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (picked === null && /^[1-5]$/.test(e.key) && round?.choices[Number(e.key) - 1] !== undefined) {
        e.preventDefault();
        choose(round.choices[Number(e.key) - 1]);
      } else if (picked !== null && result && e.key === 'Enter') {
        e.preventDefault();
        next();
      } else if ((e.key === 'r' || e.key === 'R') && picked === null) {
        replay();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const [g, gText] = grade(score, history.length);

  return (
    <div className="lq-page">
      <Helmet>
        <title>노래 가사 맞히기 | TerminalNexus</title>
        <meta name="description" content="노래 하이라이트를 듣고 빈칸에 들어갈 가사를 1~5번 보기 중에서 골라 보세요. 소리가 비슷한 헷갈리는 보기 속에서 정답을 찾는 무료 음악 퀴즈입니다." />
        <link rel="canonical" href="https://tnhub.kr/play/lyrics" />
      </Helmet>

      <header className="lq-head">
        <div>
          <h1>노래 가사 맞히기</h1>
          <p>하이라이트를 듣고 빈칸 가사나 곡 제목을 1~5번 중에 고르세요. 보기는 모두 그럴듯해서 잘 들어야 해요.</p>
        </div>
        {isAdmin && <Link className="lq-admin-link" to="/admin#lyrics">🎵 곡 넣기·관리</Link>}
      </header>

      <div className="lq-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!online} className={`lq-tab ${!online ? 'is-on' : ''}`} onClick={() => switchMode(false)}>혼자 하기</button>
        <button type="button" role="tab" aria-selected={online} className={`lq-tab ${online ? 'is-on' : ''}`} onClick={() => switchMode(true)}>여럿이 하기</button>
      </div>

      {online && <LyricQuizOnline stats={stats} />}

      {/* 플레이어는 처음부터 자리를 잡아 둔다 (게임 중에만 보임) */}
      <div className={`lq-stage ${phase === 'play' && !online ? '' : 'is-hidden'}`}>
        <div className="lq-video"><div ref={playerEl} /></div>
      </div>

      {!online && (phase === 'ready' || phase === 'empty' || phase === 'error' || phase === 'loading') && (
        <section className="lq-card lq-intro">
          <div className="lq-modes" role="radiogroup" aria-label="맞힐 것">
            {TYPES.map(([k, label, desc]) => {
              const n = !stats ? null : k === 'title' ? stats.songs : stats.lyricQuestions;
              const ok = !stats || (k === 'title' ? stats.songs >= stats.minSongsForTitle : stats.lyricQuestions > 0);
              return (
                <button key={k} type="button" role="radio" aria-checked={type === k} className={`lq-mode ${type === k ? 'is-on' : ''}`}
                  onClick={() => { setType(k); setBest(readBest(k)); if (phase === 'empty') setPhase('ready'); }}>
                  <strong>{label}</strong>
                  <span>{desc}</span>
                  <small className={ok ? '' : 'is-short'}>
                    {n == null ? '…' : k === 'title' ? `등록된 곡 ${n}개${ok ? '' : ` · ${stats.minSongsForTitle}곡부터 가능`}` : `문제 ${n}개`}
                  </small>
                </button>
              );
            })}
          </div>

          <div className="lq-setting">
            <span>문제 수</span>
            <div className="lq-seg">
              {[5, 10, 20].map((n) => (
                <button key={n} type="button" className={count === n ? 'is-on' : ''} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>
              ))}
            </div>
            {best && <span className="lq-best">최고 기록 <b>{best.score}/{best.total}</b></span>}
          </div>

          <button type="button" className="lq-start lq-start-big" onClick={start} disabled={phase === 'loading' || !ready}>
            {phase === 'loading' ? '불러오는 중…' : '게임 시작'}
          </button>
          {stats && !ready && (
            <p className="lq-msg">
              {type === 'title' ? `곡 제목 맞히기는 서로 다른 곡이 ${stats.minSongsForTitle}곡 이상 있어야 해요.` : '아직 빈칸 가사 문제가 없어요.'}
              {isAdmin ? <> <Link to="/admin#lyrics">곡 넣으러 가기</Link></> : ' 문제가 준비되면 열려요.'}
            </p>
          )}
          {phase === 'empty' && ready && <p className="lq-msg">문제를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>}
          {phase === 'error' && <p className="lq-msg is-bad">{error}</p>}

          <ol className="lq-rules">
            <li>시작하면 노래가 하이라이트 구간부터 나와요.</li>
            <li>{type === 'title'
              ? <>노래를 듣고 <b>곡 제목</b>을 1~5번 중에 고르세요.</>
              : <>가사 한 줄의 <b>빈칸</b>에 들어갈 말을 1~5번 중에 고르세요.</>} 키보드 숫자 1~5도 돼요.</li>
            <li>문제마다 {ANSWER_SEC}초, 다시 듣기는 {MAX_REPLAY}번까지.</li>
          </ol>
          <p className="lq-foot">소리는 공식 유튜브 영상으로 재생돼요. 소리가 안 나면 기기 음량과 무음 모드를 확인해 주세요.</p>
        </section>
      )}

      {!online && phase === 'play' && round && (
        <section className="lq-card lq-round">
          <div className="lq-top">
            <span className="lq-no">문제 {idx + 1} / {rounds.length}</span>
            <span className="lq-score">맞힌 수 {score}</span>
            <span className={`lq-time ${left <= 5 && picked === null ? 'is-warn' : ''}`} aria-live="polite">
              {picked === null ? `${left}초` : '—'}
            </span>
          </div>
          <div className="lq-timebar"><i style={{ width: `${picked === null ? (left / ANSWER_SEC) * 100 : 0}%` }} /></div>

          {playType === 'title' ? (
            <p className="lq-lyric" aria-live="polite">
              {result ? <mark className={result.correct ? 'is-ok' : 'is-bad'}>{result.answer}</mark> : '이 노래의 제목은?'}
            </p>
          ) : (
          <p className="lq-lyric" aria-live="polite">
            <span>{round.before}</span>
            {result
              ? <mark className={result.correct ? 'is-ok' : 'is-bad'}>{result.answer}</mark>
              : <span className="lq-blank" aria-label="빈칸">{' '.repeat(Math.max(4, Math.max(...round.choices.map((c) => c.length)) * 2))}</span>}
            <span>{round.after}</span>
          </p>
          )}

          <ol className="lq-choices">
            {round.choices.map((c, i) => {
              const state = !result ? '' : c === result.answer ? 'is-answer' : c === picked ? 'is-wrong' : 'is-dim';
              return (
                <li key={c}>
                  <button type="button" className={`lq-choice ${state}`} disabled={picked !== null} onClick={() => choose(c)}>
                    <b>{i + 1}</b><span>{c}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          {!result && (
            <div className="lq-row">
              <button type="button" className="lq-btn" onClick={replay} disabled={replays <= 0 || picked !== null}>
                다시 듣기 ({replays})
              </button>
              <span className="lq-hint">{playing ? '♪ 재생 중' : '구간이 끝났어요'}</span>
            </div>
          )}

          {result && (
            <div className={`lq-reveal ${result.correct ? 'is-ok' : 'is-bad'}`}>
              <strong>{result.correct ? '정답!' : picked === '' ? '시간 초과!' : '아쉬워요!'}</strong>
              {result.title && <span className="lq-song">{result.title} · {result.artist}</span>}
              <button type="button" className="lq-start" onClick={next} ref={(b) => b?.focus({ preventScroll: true })}>
                {idx + 1 >= rounds.length ? '결과 보기' : '다음 문제'} <small>Enter</small>
              </button>
            </div>
          )}
        </section>
      )}

      {!online && phase === 'done' && (
        <section className="lq-card lq-done">
          <div className="lq-grade">{g}</div>
          <p className="lq-total">{history.length}문제 중 <b>{score}</b>개 정답</p>
          <p className="lq-gtext">{gText}</p>
          <ol className="lq-review">
            {history.map((h, i) => (
              <li key={i} className={h.correct ? 'is-ok' : 'is-bad'}>
                <span className="lq-mark">{h.correct ? 'O' : 'X'}</span>
                <span className="lq-rv-song">{h.title} · {h.artist}</span>
                <span className="lq-rv-ans">정답 <b>{h.answer}</b>{!h.correct && <> · 고른 답 {h.picked || '없음'}</>}</span>
              </li>
            ))}
          </ol>
          <div className="lq-row">
            <button type="button" className="lq-start" onClick={start}>다시 하기</button>
            <button type="button" className="lq-btn" onClick={() => setPhase('ready')}>처음 화면</button>
          </div>
        </section>
      )}
    </div>
  );
}
