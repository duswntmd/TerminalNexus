// 체커 규칙 엔진·AI 검증 (규칙: src/pages/play/checkers/RULES.md)
// 실행: node scripts/checkers-test.mjs          (규칙 + AI 자동 대전)
//       node scripts/checkers-test.mjs --quick  (AI 자동 대전 생략)
import {
  CELLS, EMPTY, BLACK, WHITE, B_MAN, B_KING, W_MAN, W_KING, DRAW_PLIES, coordOf, legalMoves, applyMove,
  countOf, newGame, playMove, replay, moveName, isDark, colorOf,
} from '../src/pages/play/checkers/engine.js';
import { chooseMove } from '../src/pages/play/checkers/ai.js';

let passed = 0;
let failed = 0;
const check = (label, cond) => {
  if (cond) passed += 1;
  else { failed += 1; console.log('실패:', label); }
};
const eq = (label, got, want) => check(`${label} (기대 ${JSON.stringify(want)}, 실제 ${JSON.stringify(got)})`, JSON.stringify(got) === JSON.stringify(want));
const at = (s) => (s.charCodeAt(0) - 97) + (8 - Number(s[1])) * 8;
const names = (moves) => moves.map(moveName).sort();
const rngOf = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const boardWith = (pieces) => {
  const b = new Int8Array(CELLS);
  for (const [sq, p] of Object.entries(pieces)) b[at(sq)] = p;
  return b;
};
const gameWith = (pieces, turn = BLACK) => ({ ...newGame(), board: boardWith(pieces), turn });

// ── 1. 시작 판
{
  const g = newGame();
  eq('말 12개씩', [countOf(g.board)[BLACK], countOf(g.board)[WHITE]], [12, 12]);
  check('말은 어두운 칸에만', Array.from(g.board).every((p, i) => !p || isDark(i)));
  eq('흑 먼저', g.turn, BLACK);
  eq('좌표', [coordOf(0), coordOf(63), coordOf(at('c3'))], ['a8', 'h1', 'c3']);
  eq('흑 첫 수 7가지', legalMoves(g.board, BLACK).length, 7);
  eq('흑 첫 수 목록', names(legalMoves(g.board, BLACK)), ['a3-b4', 'c3-b4', 'c3-d4', 'e3-d4', 'e3-f4', 'g3-f4', 'g3-h4']);
  eq('뒤로는 못 감', playMove(g, { from: at('c3'), path: [at('b2')], captured: [] }), null);
}

// ── 2. 잡기와 잡기 의무
{
  const g = gameWith({ c3: B_MAN, d4: W_MAN, g3: B_MAN });
  eq('잡을 수 있으면 잡는 수만', names(legalMoves(g.board, BLACK)), ['c3×e5']);
  const g2 = playMove(g, legalMoves(g.board, BLACK)[0]);
  eq('잡힌 말 사라짐', g2.board[at('d4')], EMPTY);
  eq('잡은 말 도착', g2.board[at('e5')], B_MAN);
  eq('일반 수는 거부', playMove(g, { from: at('g3'), path: [at('h4')], captured: [] }), null);
  // 말은 뒤로 잡지 못함
  const g3 = gameWith({ d4: B_MAN, c3: W_MAN });
  check('말은 뒤로 못 잡음', legalMoves(g3.board, BLACK).every((m) => !m.captured.length));
  // 도착 칸이 막혀 있으면 못 잡음
  const g4 = gameWith({ c3: B_MAN, d4: W_MAN, e5: W_MAN });
  check('막힌 칸으로는 못 잡음', legalMoves(g4.board, BLACK).every((m) => !m.captured.length));
}

// ── 3. 연속 잡기 (끝까지, 갈래 선택은 자유)
{
  const g = gameWith({ a1: B_MAN, b2: W_MAN, d4: W_MAN, f6: W_MAN, h8: W_KING });
  eq('세 번 연속 잡기', names(legalMoves(g.board, BLACK)), ['a1×c3×e5×g7']);
  // 갈래: c3 에서 b4 쪽, d4 쪽 둘 다 가능
  const g2 = gameWith({ a1: B_MAN, b2: W_MAN, b4: W_MAN, d4: W_MAN, f6: W_MAN });
  eq('갈래 두 가지', names(legalMoves(g2.board, BLACK)), ['a1×c3×a5', 'a1×c3×e5×g7']);
  // 같은 말을 두 번 잡지 않음 (왕이 네모를 돌아도)
  const g3 = gameWith({ c3: B_KING, d4: W_MAN, d6: W_MAN, b6: W_MAN, b4: W_MAN }, BLACK);
  const ms = legalMoves(g3.board, BLACK);
  check('왕 네모 돌기: 최대 4개', ms.every((m) => m.captured.length <= 4 && new Set(m.captured).size === m.captured.length));
  check('왕 네모 돌기: 4개 잡는 수 있음', ms.some((m) => m.captured.length === 4));
  const four = ms.find((m) => m.captured.length === 4);
  eq('네모를 돌면 제자리', four.path[3], at('c3'));
  eq('제자리 돌아온 뒤 판', countOf(applyMove(g3.board, four)), { [BLACK]: 1, [WHITE]: 0, kings: { [BLACK]: 1, [WHITE]: 0 } });
}

// ── 4. 왕 되기
{
  const g = gameWith({ b7: B_MAN, h2: W_MAN });
  const g2 = playMove(g, { from: at('b7'), path: [at('a8')], captured: [] });
  eq('끝줄 도착 → 왕', g2.board[at('a8')], B_KING);
  const w = gameWith({ g2: W_MAN, a7: B_MAN }, WHITE);
  const w2 = playMove(w, { from: at('g2'), path: [at('h1')], captured: [] });
  eq('백 왕', w2.board[at('h1')], W_KING);
  // 잡으면서 왕이 되면 거기서 멈춤
  const j = gameWith({ c6: B_MAN, b7: W_MAN, d7: W_MAN, h2: W_MAN });
  const jm = legalMoves(j.board, BLACK);
  eq('왕이 되면 연속 잡기 멈춤', names(jm), ['c6×a8', 'c6×e8']);
  eq('잡으며 왕', applyMove(j.board, jm.find((m) => coordOf(m.path[0]) === 'a8'))[at('a8')], B_KING);
  // 왕은 뒤로도 감
  const k = gameWith({ d4: B_KING, h8: W_MAN });
  eq('왕은 네 방향', legalMoves(k.board, BLACK).length, 4);
  const kj = gameWith({ d4: B_KING, c3: W_MAN, h8: W_MAN });
  eq('왕은 뒤로 잡음', names(legalMoves(kj.board, BLACK)), ['d4×b2']);
}

// ── 5. 끝
{
  const g = gameWith({ c3: B_MAN, d4: W_MAN });
  const end = playMove(g, legalMoves(g.board, BLACK)[0]);
  eq('다 잡으면 승', [end.status, end.winner, end.reason], ['FINISHED', BLACK, 'captured']);
  // 백 a7 은 b8 에 흑이 막고, 흑이 b6 를 두면 c8? — 움직일 수 없게 만들기
  const blk = gameWith({ h8: W_MAN, g7: B_MAN, f6: B_MAN, a1: B_MAN }, BLACK);
  // 백 h8 은 아래로 g7 막힘, g7 너머 f6 도 막혀 잡지 못함 → 흑이 아무 수나 두면 백은 둘 곳 없음
  const after = playMove(blk, { from: at('a1'), path: [at('b2')], captured: [] });
  eq('움직일 수 없으면 패', [after.status, after.winner, after.reason], ['FINISHED', BLACK, 'blocked']);
  // 왕끼리 오래 돌기 → 무승부
  let q = gameWith({ a1: B_KING, h8: W_KING });
  const shuttle = [['a1', 'b2'], ['h8', 'g7'], ['b2', 'a1'], ['g7', 'h8']];
  let k = 0;
  while (q.status === 'PLAYING' && k < 200) {
    const [f, t] = shuttle[k % 4];
    q = playMove(q, { from: at(f), path: [at(t)], captured: [] });
    k += 1;
  }
  eq('왕만 움직인 수가 이어지면 무승부', [q.status, q.winner, q.reason, k], ['FINISHED', null, 'quiet', DRAW_PLIES]);
  // 말이 움직이면 셈이 다시 시작
  const r = playMove({ ...gameWith({ a1: B_KING, c3: B_MAN, h8: W_KING }), quiet: 50 }, { from: at('c3'), path: [at('d4')], captured: [] });
  eq('말 전진 → 셈 초기화', r.quiet, 0);
}

// ── 6. 다시 두기와 무작위 대국 불변식
{
  const rng = rngOf(7);
  for (let n = 0; n < 300; n += 1) {
    let g = newGame();
    while (g.status === 'PLAYING') {
      const ms = legalMoves(g.board, g.turn);
      const forced = ms.some((m) => m.captured.length);
      check('잡기 의무: 섞이지 않음', !forced || ms.every((m) => m.captured.length));
      const m = ms[Math.floor(rng() * ms.length)];
      const before = countOf(g.board);
      const next = playMove(g, m);
      const afterC = countOf(next.board);
      check('잡힌 수만큼 줄어듦', before[3 - g.turn] - afterC[3 - g.turn] === m.captured.length && before[g.turn] === afterC[g.turn]);
      check('말은 어두운 칸에만', Array.from(next.board).every((p, i) => !p || isDark(i)));
      g = next;
    }
    if (n < 20) eq(`다시 두기 일치 ${n}`, Array.from(replay(g.moves).board), Array.from(g.board));
    check('끝난 이유', ['captured', 'blocked', 'quiet'].includes(g.reason));
  }
}

// ── 7. AI
{
  // 공짜로 잡을 수 있으면 잡음 (잡기 의무라 당연) / 연속 잡기 중 더 많이 잡는 갈래 선택
  const g = gameWith({ a1: B_MAN, b2: W_MAN, b4: W_MAN, d4: W_MAN, f6: W_MAN, h6: W_MAN });
  for (const level of ['normal', 'hard']) {
    const { move } = chooseMove(g.board, BLACK, level, { rng: rngOf(3), time: 300 });
    eq(`${level}: 많이 잡는 갈래`, move.captured.length, 3);
  }
  // 말을 공짜로 내주지 않음: c3-d4 는 e5 백에게 잡히고, g3-h4 는 안전
  const safe = gameWith({ c3: B_MAN, g3: B_MAN, e5: W_MAN, f6: W_MAN, a7: W_MAN });
  for (const level of ['normal', 'hard']) {
    const { move } = chooseMove(safe.board, BLACK, level, { rng: rngOf(5), time: 300 });
    check(`${level}: 공짜로 안 내줌 (${moveName(move)})`, !['c3-d4'].includes(moveName(move)));
  }
  // 왕 2 대 1 끝내기를 이김
  let e = gameWith({ c3: B_KING, e3: B_KING, f6: W_KING });
  let plies = 0;
  while (e.status === 'PLAYING' && plies < 120) {
    const lv = e.turn === BLACK ? 'hard' : 'hard';
    const { move } = chooseMove(e.board, e.turn, lv, { rng: rngOf(plies + 1), time: 250 });
    e = playMove(e, move);
    plies += 1;
  }
  console.log(`  왕 2:1 끝내기 → ${e.status} ${e.winner === BLACK ? '흑 승' : e.winner ? '백 승' : '무승부'} (${plies}수)`);
  check('왕 2:1 은 지지 않음', e.winner !== WHITE);
}

// ── 8. AI 자동 대전 (어려움이 쉬움을 이기는지)
if (!process.argv.includes('--quick')) {
  const match = (strong, weak, games) => {
    let w = 0; let d = 0; let l = 0;
    for (let n = 0; n < games; n += 1) {
      const strongColor = n % 2 ? WHITE : BLACK;
      let g = newGame();
      let k = 0;
      while (g.status === 'PLAYING' && k < 300) {
        const lv = g.turn === strongColor ? strong : weak;
        const { move } = chooseMove(g.board, g.turn, lv, { rng: rngOf(n * 1000 + k + 1), time: strong === 'hard' && g.turn === strongColor ? 150 : undefined });
        g = playMove(g, move);
        k += 1;
      }
      if (g.winner === strongColor) w += 1; else if (g.winner == null) d += 1; else l += 1;
    }
    console.log(`  ${strong} vs ${weak}: ${w}승 ${d}무 ${l}패`);
    return { w, d, l };
  };
  const a = match('normal', 'easy', 10);
  check('보통 > 쉬움', a.w > a.l * 2);
  const b = match('hard', 'normal', 6);
  check('어려움 ≥ 보통', b.w >= b.l);
}

check('colorOf', colorOf(B_KING) === BLACK && colorOf(W_MAN) === WHITE && colorOf(EMPTY) === 0);
console.log(`체커 시험: 통과 ${passed}, 실패 ${failed}`);
if (failed) process.exit(1);
