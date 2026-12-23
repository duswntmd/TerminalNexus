// 스도쿠 엔진: 풀이, 답 개수 세기, 시드로 같은 문제를 만드는 생성기, 난이도 판정.
// 판은 길이 81 배열(0 = 빈칸), 문자열로 주고받을 때는 '.' 또는 '0' 이 빈칸.

export const LEVELS = ['easy', 'normal', 'hard', 'expert'];

// 칸마다 같은 줄·열·3x3 상자에 속한 다른 칸 20개
const ROW = (i) => Math.floor(i / 9);
const COL = (i) => i % 9;
const BOX = (i) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);
export const PEERS = Array.from({ length: 81 }, (_, i) => {
  const s = new Set();
  for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) s.add(j);
  return [...s];
});
export const UNITS = [
  ...Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3))),
];
export const rowOf = ROW;
export const colOf = COL;
export const boxOf = BOX;

const bit = (d) => 1 << d;
const popcount = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const ALL = 0b1111111110; // 1~9

export const parse = (s) => [...s.replace(/\s/g, '')].map((ch) => (ch >= '1' && ch <= '9' ? Number(ch) : 0));
export const stringify = (b) => b.map((d) => (d ? String(d) : '.')).join('');

/** 넣을 수 있는 숫자 비트 (이미 채워진 칸은 0) */
export const candidates = (b, i) => {
  if (b[i]) return 0;
  let used = 0;
  for (const p of PEERS[i]) used |= bit(b[p]);
  return ALL & ~used;
};

/** 규칙 위반 칸 목록 (같은 줄·열·상자에 같은 숫자) */
export const conflicts = (b) => {
  const bad = new Set();
  for (let i = 0; i < 81; i++) {
    if (!b[i]) continue;
    for (const p of PEERS[i]) if (b[p] === b[i]) { bad.add(i); bad.add(p); }
  }
  return bad;
};

/** 답을 limit 개까지 센다. 첫 답은 first 로 돌려준다 */
export const countSolutions = (board, limit = 2) => {
  const b = board.slice();
  if (conflicts(b).size) return { count: 0, first: null };
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) if (b[i]) { const m = bit(b[i]); rows[ROW(i)] |= m; cols[COL(i)] |= m; boxes[BOX(i)] |= m; }
  let count = 0;
  let first = null;
  const rec = () => {
    // 후보가 가장 적은 빈칸부터
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (b[i]) continue;
      const m = ALL & ~(rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]);
      const n = popcount(m);
      if (n < bestN) { best = i; bestMask = m; bestN = n; if (n <= 1) break; }
    }
    if (best < 0) { count++; if (!first) first = b.slice(); return count >= limit; }
    if (bestN === 0) return false;
    const r = ROW(best); const c = COL(best); const x = BOX(best);
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      if (!(bestMask & m)) continue;
      b[best] = d; rows[r] |= m; cols[c] |= m; boxes[x] |= m;
      const stop = rec();
      b[best] = 0; rows[r] &= ~m; cols[c] &= ~m; boxes[x] &= ~m;
      if (stop) return true;
    }
    return false;
  };
  rec();
  return { count, first };
};

export const solve = (board) => {
  const { count, first } = countSolutions(board, 2);
  return count === 1 ? first : null;
};

/**
 * 사람이 쓰는 기본 기법(네이키드 싱글, 히든 싱글)만으로 풀어 본다.
 * 반환: { solved, steps } — steps 는 채운 칸 수
 */
export const solveWithSingles = (board) => {
  const b = board.slice();
  let progress = true;
  let steps = 0;
  while (progress) {
    progress = false;
    for (let i = 0; i < 81; i++) {
      const m = candidates(b, i);
      if (!b[i] && popcount(m) === 1) { b[i] = Math.log2(m); steps++; progress = true; }
    }
    for (const unit of UNITS) {
      for (let d = 1; d <= 9; d++) {
        let where = -1;
        let n = 0;
        for (const i of unit) {
          if (b[i] === d) { n = -1; break; }
          if (!b[i] && candidates(b, i) & bit(d)) { where = i; n++; }
        }
        if (n === 1) { b[where] = d; steps++; progress = true; }
      }
    }
  }
  return { solved: b.every((d) => d), steps, board: b };
};

/** 시드 난수 (mulberry32) */
export const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const shuffle = (arr, rand) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

/** 꽉 찬 정답판을 무작위로 만든다 */
export const randomSolution = (rand) => {
  const b = new Array(81).fill(0);
  const fill = (i) => {
    if (i === 81) return true;
    const m = candidates(b, i);
    for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rand)) {
      if (!(m & bit(d))) continue;
      b[i] = d;
      if (fill(i + 1)) return true;
    }
    b[i] = 0;
    return false;
  };
  fill(0);
  return b;
};

// 난이도별 목표 힌트(주어진 숫자) 수와 풀이 조건
const SPEC = {
  easy: { clues: 40, singles: true },
  normal: { clues: 32, singles: true },
  hard: { clues: 28, singles: false },
  expert: { clues: 22, singles: false },
};

/** 빈칸을 뚫으며 답이 하나뿐인지 유지한다 */
const carve = (solution, target, rand, symmetric) => {
  const b = solution.slice();
  let clues = 81;
  const order = shuffle(Array.from({ length: 81 }, (_, i) => i), rand);
  for (const i of order) {
    if (clues <= target) break;
    if (!b[i]) continue;
    const j = 80 - i;
    const cells = symmetric && j !== i && b[j] ? [i, j] : [i];
    if (clues - cells.length < target - 1) continue;
    const keep = cells.map((k) => b[k]);
    for (const k of cells) b[k] = 0;
    if (countSolutions(b, 2).count === 1) clues -= cells.length;
    else cells.forEach((k, n) => { b[k] = keep[n]; });
  }
  return { puzzle: b, clues };
};

/** 시드와 난이도로 문제를 만든다. 같은 입력이면 항상 같은 문제 */
export const generate = (level = 'normal', seed = Date.now()) => {
  const spec = SPEC[level] || SPEC.normal;
  const rand = rng(seed);
  let fallback = null;
  for (let attempt = 0; attempt < 30; attempt++) {
    const solution = randomSolution(rand);
    const { puzzle, clues } = carve(solution, spec.clues, rand, level !== 'expert');
    const singles = solveWithSingles(puzzle).solved;
    const ok = (spec.singles == null || spec.singles === singles) && clues <= spec.clues + (level === 'expert' ? 4 : 2);
    const result = { puzzle, solution, clues, level, seed, singles };
    if (ok) return result;
    if (!fallback || (spec.singles === singles)) fallback = result;
  }
  return fallback;
};

/** 날짜 문자열(2026-12-23) → 오늘의 문제 시드 */
export const dailySeed = (dateStr, level) => {
  let h = 2166136261;
  for (const ch of `${dateStr}:${level}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
