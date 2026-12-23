// 규칙 가이드(src/content/rules.js)의 그림·숫자가 게임 엔진과 맞는지 확인한다.
// 실행: node scripts/rules-test.mjs
import { RULE_GUIDES } from '../src/content/rules.js';
import { newGame as ckNew, legalMoves as ckMoves, BLACK as CK_BLACK } from '../src/pages/play/checkers/engine.js';
import { SIZE, CELLS, BLACK, WHITE, toIdx, forbiddenReason, winLineAt } from '../src/pages/play/omok/engine.js';
import { fivePoints } from '../src/pages/play/omok/puzzle.js';
import { parse as sdParse, candidates as sdCand, countSolutions, solveWithSingles, UNITS as SD_UNITS } from '../src/pages/play/sudoku/engine.js';

let pass = 0;
let fail = 0;
const check = (ok, label) => {
  if (ok) pass++;
  else { fail++; console.log('실패:', label); }
};

// 오목 그림: 15×15 판 가운데에 놓고 * 자리의 흑 금수 여부를 엔진으로 확인
const VERDICT_RE = { three3: 'three3', four4: 'four4', overline: 'overline' };
for (const g of RULE_GUIDES) {
  for (const b of g.body.filter((x) => x.omok)) {
    const { rows, verdict, note, fives } = b.omok;
    const board = new Array(CELLS).fill(0);
    const ox = Math.floor((SIZE - rows[0].length) / 2);
    const oy = Math.floor((SIZE - rows.length) / 2);
    let target = -1;
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const i = toIdx(ox + x, oy + y);
      if (ch === 'X') board[i] = BLACK;
      else if (ch === 'O') board[i] = WHITE;
      else if (ch === '*') target = i;
    }));
    const black = forbiddenReason(board, target, BLACK, 'renju');
    check(black === (verdict ? VERDICT_RE[verdict] : null), `${note}: 흑 렌주룰 결과 ${black}`);
    check(forbiddenReason(board, target, WHITE, 'renju') == null, `${note}: 백은 금수 없음`);
    if (fives != null) {
      const b3 = board.slice();
      b3[target] = BLACK;
      check(fivePoints(b3, BLACK, 'free').length === fives, `${note}: 5목 자리 ${fives}개`);
    }
    if (verdict === 'overline') {
      const b2 = board.slice();
      b2[target] = WHITE;
      rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'X') b2[toIdx(ox + x, oy + y)] = WHITE; }));
      check(winLineAt(b2, target, WHITE, 'renju') != null, `${note}: 백 장목은 승리`);
    }
  }
}

// 섯다 확률 표: 경우의 수 합이 190, 확률 합이 100%
const seotda = RULE_GUIDES.find((g) => g.slug === 'seotda-jokbo');
const odds = seotda.body.find((b) => b.table && b.table.head[1] === '2장 경우의 수').table.rows;
check(odds.reduce((n, r) => n + Number(r[1].split(' / ')[0]), 0) === 190, '섯다 2장 경우의 수 합 190');
for (const col of [2, 3]) {
  const sum = odds.reduce((n, r) => n + parseFloat(r[col]), 0);
  check(Math.abs(sum - 100) < 0.1, `섯다 확률 ${col}열 합 ${sum}`);
}
console.log(odds.map((r) => r.join(' | ')).join('\n'));

// 체커 가이드: 흑 첫 수 개수가 엔진과 같은지
const ckGuide = RULE_GUIDES.find((g) => g.slug === 'checkers-guide');
check(JSON.stringify(ckGuide.body).includes(`${ckMoves(ckNew().board, CK_BLACK).length}가지`), '체커 첫 수 개수');

// 체스 체크메이트 패턴: 엔진으로 끝까지 두어 결과 확인
{
  const { CHESS_MATES } = await import('../src/content/rules.js');
  const { replay } = await import('../src/pages/play/chess/engine.js');
  for (const [name, fen, ucis, san, result] of CHESS_MATES) {
    const g = replay(fen, ucis);
    check(g.reason === (result === 'mate' ? 'checkmate' : 'stalemate'), `체스 ${name}: ${g.reason}`);
    const last = g.moves[g.moves.length - 1].san;
    check(san.includes(last.replace('#', '')), `체스 ${name}: 기보 ${last}`);
  }
}

// 스도쿠 그림: 답이 하나뿐, target 칸의 답이 digit, 적힌 기법으로 실제로 그 숫자가 정해지는지
const SD_UNIT_OF = { 'hidden-row': (i) => SD_UNITS[Math.floor(i / 9)], 'hidden-col': (i) => SD_UNITS[9 + (i % 9)], 'hidden-box': (i) => SD_UNITS[18 + Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3)] };
for (const g of RULE_GUIDES) {
  for (const b of g.body.filter((x) => x.sudoku)) {
    const { grid, target, digit, technique, note } = b.sudoku;
    const board = sdParse(grid);
    const bit = 1 << digit;
    check(board.length === 81 && board[target] === 0, `${note}: 81칸, 목표 칸은 빈칸`);
    const sol = countSolutions(board, 2);
    check(sol.count === 1 && sol.first[target] === digit, `${note}: 답 하나뿐, 답은 ${digit}`);
    const cand = sdCand(board, target);
    if (technique === 'naked') check(cand === bit, `${note}: 후보가 ${digit} 하나`);
    else if (SD_UNIT_OF[technique]) {
      const unit = SD_UNIT_OF[technique](target);
      check(unit.every((j) => j === target || board[j] || !(sdCand(board, j) & bit)), `${note}: 묶음에서 ${digit} 자리는 하나`);
      check(cand !== bit, `${note}: 네이키드 싱글은 아님 (히든 싱글 예시)`);
    } else check(false, `${note}: 모르는 기법 ${technique}`);
    if (g.slug === 'sudoku-guide') check(solveWithSingles(board).solved, `${note}: 싱글만으로 끝까지 풀림 (글의 설명)`);
  }
}

console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
