// 장기 AI 검증: 전술 문제, 탐색 깊이, (선택) 예전 AI와 대전
// 실행: node scripts/janggi-ai-test.mjs
//       node scripts/janggi-ai-test.mjs --match <예전 ai.js 경로>   (새 AI 어려움 vs 예전 AI 어려움)
import {
  CHO, HAN, KING, GUARD, ROOK, CANNON, KNIGHT, PAWN, PASS, createBoard, newGame, playMove, allLegalMoves, inCheck, kingsFacing,
} from '../src/pages/play/janggi/engine.js';
import { search } from '../src/pages/play/janggi/ai.js';

let passed = 0;
let failed = 0;
const check = (label, cond) => {
  if (cond) passed += 1;
  else { failed += 1; console.log('실패:', label); }
};
const sq = (x, y) => y * 9 + x;
const empty = () => new Array(90).fill(0);
const rngOf = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

// 1. 공짜 차 잡기
{
  const b = empty();
  b[sq(4, 8)] = KING; b[sq(4, 1)] = KING | HAN;
  b[sq(0, 5)] = ROOK; b[sq(0, 2)] = ROOK | HAN; // 초 차가 한 차를 바로 잡을 수 있음
  b[sq(3, 9)] = GUARD; b[sq(3, 0)] = GUARD | HAN;
  for (const lv of ['normal', 'hard']) {
    const m = search(b, CHO, lv, { timeMs: 400, rng: rngOf(1) });
    check(`${lv}: 공짜 차 잡기`, m.from === sq(0, 5) && m.to === sq(0, 2));
  }
}

// 2. 한 수 외통: 초 차 두 개로 한 궁 잡기 (한 궁 4,0 · 사 없음)
{
  const b = empty();
  b[sq(4, 0)] = KING | HAN;
  b[sq(4, 9)] = KING;
  b[sq(3, 9)] = GUARD; b[sq(5, 9)] = GUARD; // 빅장 피하려고 사를 둠 (궁 앞을 막지 않음)
  b[sq(4, 8)] = PAWN; // 궁 앞을 막아 빅장 아님
  b[sq(0, 1)] = ROOK; // 2번째 줄 장악
  b[sq(8, 3)] = ROOK; // 0번째 줄로 가면 외통
  const m = search(b, CHO, 'hard', { timeMs: 1500 });
  const g = { ...newGame(), board: b, turn: CHO };
  const after = playMove(g, m.from, m.to);
  check(`한 수 외통 찾기 (${m.from}->${m.to})`, after.status === 'FINISHED' && after.winner === 'CHO');
}

// 3. 빅장: 점수에서 지고 있으면 빅장을 풀어야 한다
{
  const b = empty();
  b[sq(4, 0)] = KING | HAN;
  b[sq(4, 9)] = KING;
  b[sq(3, 0)] = GUARD | HAN; b[sq(5, 0)] = GUARD | HAN; b[sq(0, 0)] = ROOK | HAN; // 한 점수가 훨씬 높음
  b[sq(3, 9)] = GUARD; // 초는 사 하나 (궁 4,9 은 4,8 로 옆걸음 가능)
  check('빅장 상태 준비', kingsFacing(b));
  const m = search(b, CHO, 'hard', { timeMs: 800, bikjang: true });
  const nb = b.slice(); nb[m.to] = nb[m.from]; nb[m.from] = 0;
  check(`지는 쪽은 빅장을 푼다 (${m.from}->${m.to})`, !kingsFacing(nb));
  // 반대로 이기는 쪽(한)은 빅장을 유지해 점수승
  const m2 = search(b, HAN, 'hard', { timeMs: 800, bikjang: true });
  const nb2 = b.slice(); nb2[m2.to] = nb2[m2.from]; nb2[m2.from] = 0;
  check(`이기는 쪽은 빅장 유지 (${m2.from}->${m2.to})`, kingsFacing(nb2));
}

// 4. 합법수만 둔다 + 탐색 깊이
{
  const b = createBoard();
  const t0 = Date.now();
  const m = search(b, CHO, 'hard', { timeMs: 3000 });
  console.log(`  첫 수 어려움: 깊이 ${m.depth}, 노드 ${m.nodes}, ${Date.now() - t0}ms`);
  check('첫 수 합법', allLegalMoves(b, CHO).some(([f, t]) => f === m.from && t === m.to));
  check('첫 수 깊이 6 이상', m.depth >= 6);
  const n = search(b, CHO, 'normal', { rng: rngOf(3) });
  console.log(`  첫 수 보통: 깊이 ${n.depth}, 노드 ${n.nodes}`);
}

// 5. 무작위 중반 판에서 언제나 합법수 + 장군을 피함
{
  const rng = rngOf(11);
  for (let k = 0; k < 12; k += 1) {
    let g = newGame();
    for (let i = 0; i < 20 && g.status === 'PLAYING'; i += 1) {
      const ms = allLegalMoves(g.board, g.turn);
      const [f, t] = ms[Math.floor(rng() * ms.length)];
      g = playMove(g, f, t);
    }
    if (g.status !== 'PLAYING') continue;
    const m = search(g.board, g.turn, k % 2 ? 'easy' : 'normal', { rng, timeMs: 300, bikjang: g.bikjang });
    const legal = allLegalMoves(g.board, g.turn);
    check(`무작위 판 ${k} 합법수`, m.from === PASS ? legal.length === 0 : legal.some(([f, t]) => f === m.from && t === m.to));
    if (m.from !== PASS) {
      const nb = g.board.slice(); nb[m.to] = nb[m.from]; nb[m.from] = 0;
      check(`무작위 판 ${k} 자기 궁 안전`, !inCheck(nb, g.turn));
    }
  }
}

// 6. (선택) 예전 AI와 대전
const mi = process.argv.indexOf('--match');
if (mi > 0) {
  const old = await import(new URL(`file:///${process.argv[mi + 1].replace(/\\/g, '/')}`).href);
  const games = Number(process.argv[mi + 2] || 6);
  const ms = Number(process.argv[mi + 3] || 800);
  let w = 0; let l = 0;
  for (let n = 0; n < games; n += 1) {
    const newTeam = n % 2 ? HAN : CHO;
    let g = newGame();
    while (g.status === 'PLAYING') {
      let m;
      if (g.turn === newTeam) m = search(g.board, g.turn, 'hard', { timeMs: ms, bikjang: g.bikjang });
      else {
        old.LEVELS.hard.timeMs = ms;
        m = old.search(g.board, g.turn, 'hard');
      }
      g = playMove(g, m.from, m.to);
    }
    const won = g.winner === (newTeam === CHO ? 'CHO' : 'HAN');
    if (won) w += 1; else l += 1;
    console.log(`  대전 ${n + 1}: 새 AI ${newTeam === CHO ? '초' : '한'} → ${won ? '승' : '패'} (${g.reason}, ${g.moves.length}수)`);
  }
  console.log(`  새 AI ${w}승 ${l}패`);
}

console.log(`장기 AI 시험: 통과 ${passed}, 실패 ${failed}`);
if (failed) process.exit(1);
