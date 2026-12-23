// 스도쿠 엔진(src/pages/play/sudoku/engine.js) 확인. 실행: node scripts/sudoku-test.mjs [--quick]
import { LEVELS, conflicts, countSolutions, dailySeed, generate, parse, solve, solveWithSingles, stringify, candidates } from '../src/pages/play/sudoku/engine.js';

const quick = process.argv.includes('--quick');
let pass = 0;
let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };

const valid = (b) => b.every((d) => d >= 1 && d <= 9) && conflicts(b).size === 0;

// 잘 알려진 문제와 답
const P = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const S = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const s = solve(parse(P));
check(s && stringify(s) === S, '기본 문제 풀이');
check(solveWithSingles(parse(P)).solved, '싱글로 풀림');
check(countSolutions(parse('.'.repeat(81)), 2).count === 2, '빈 판은 답 여럿');
check(countSolutions(parse('55' + '.'.repeat(79)), 2).count === 0, '충돌 판은 답 없음');
check(candidates(parse(P), 2) === ((1 << 1) | (1 << 2) | (1 << 4)), '후보 비트 (1,2,4)');
// 답이 둘인 문제: 답에서 서로 바꿔도 되는 네 칸을 비움 (첫 줄 3·4, 둘째 줄 ... 대신 간단히 많이 비움)
check(countSolutions(parse(S.slice(0, 20) + '.'.repeat(61)), 2).count === 2, '힌트 적으면 답 여럿');

// 생성기: 난이도마다 여러 시드
const per = quick ? 3 : 12;
for (const level of LEVELS) {
  let total = 0;
  let maxMs = 0;
  let clueSum = 0;
  for (let k = 0; k < per; k++) {
    const t0 = Date.now();
    const g = generate(level, 1000 + k * 7919);
    const ms = Date.now() - t0;
    maxMs = Math.max(maxMs, ms);
    total++;
    clueSum += g.clues;
    check(valid(g.solution), `${level} 정답판 유효`);
    check(g.puzzle.every((d, i) => !d || d === g.solution[i]), `${level} 문제가 정답과 일치`);
    check(countSolutions(g.puzzle, 2).count === 1, `${level} 답 하나`);
    check(g.puzzle.filter(Boolean).length === g.clues, `${level} 힌트 수`);
    if (level === 'easy' || level === 'normal') check(solveWithSingles(g.puzzle).solved, `${level} 싱글로 풀림`);
    if (level === 'easy') check(g.clues >= 38, `easy 힌트 ${g.clues}`);
    if (level === 'expert') check(g.clues <= 27, `expert 힌트 ${g.clues}`);
    if (level === 'hard' || level === 'expert') check(!solveWithSingles(g.puzzle).solved, `${level} 은 싱글만으로 안 풀림`);
  }
  console.log(`${level}: 평균 힌트 ${(clueSum / total).toFixed(1)}, 가장 오래 ${maxMs}ms`);
  check(maxMs < 4000, `${level} 생성 시간 ${maxMs}ms`);
}

// 같은 시드면 같은 문제
check(stringify(generate('hard', 42).puzzle) === stringify(generate('hard', 42).puzzle), '시드 재현');
check(dailySeed('2026-12-23', 'easy') === dailySeed('2026-12-23', 'easy') && dailySeed('2026-12-23', 'easy') !== dailySeed('2026-12-24', 'easy'), '오늘의 시드');

console.log(`sudoku-test: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
