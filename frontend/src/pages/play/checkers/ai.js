/* 체커 AI: 알파베타 탐색 + 잡기 연장(잡을 수 있는 동안은 깊이를 줄이지 않음).
 * 평가: 말 100 · 왕 165, 전진, 가운데, 뒷줄 지키기, 말이 적을 때 서로 붙는 쪽(이기는 쪽) 가산.
 */
import {
  CELLS, BLACK, WHITE, B_MAN, B_KING, W_MAN, W_KING, legalMoves, applyMove, xOf, yOf,
} from './engine.js';

const WIN = 100000;
const LEVELS = {
  easy: { depth: 2, noise: 90, time: 0 },
  normal: { depth: 5, noise: 12, time: 0 },
  hard: { depth: 30, noise: 0, time: 1200 },
};

const evaluate = (b, me) => {
  let score = 0;
  let mine = 0;
  let theirs = 0;
  const kingsAt = { [BLACK]: [], [WHITE]: [] };
  for (let i = 0; i < CELLS; i += 1) {
    const p = b[i];
    if (!p) continue;
    const x = xOf(i);
    const y = yOf(i);
    const center = x >= 2 && x <= 5 && y >= 2 && y <= 5 ? 6 : 0;
    let v = 0;
    let col;
    if (p === B_MAN) { col = BLACK; v = 100 + (7 - y) * 4 + center + (y === 7 ? 10 : 0); }
    else if (p === W_MAN) { col = WHITE; v = 100 + y * 4 + center + (y === 0 ? 10 : 0); }
    else {
      col = p === B_KING ? BLACK : WHITE;
      v = 165 + center + (x === 0 || x === 7 ? -6 : 0);
      kingsAt[col].push(i);
    }
    if (col === me) { score += v; mine += 1; } else { score -= v; theirs += 1; }
  }
  // 앞선 쪽은 말을 맞바꾸고 상대 왕에게 다가갈수록 좋다 (끝내기)
  const diff = mine - theirs;
  if (diff && mine + theirs <= 10) {
    const lead = diff > 0 ? me : 3 - me;
    let dist = 0;
    for (const k of kingsAt[lead]) {
      for (let i = 0; i < CELLS; i += 1) {
        const p = b[i];
        if (!p) continue;
        const isOpp = lead === BLACK ? (p === W_MAN || p === W_KING) : (p === B_MAN || p === B_KING);
        if (isOpp) dist += Math.max(Math.abs(xOf(k) - xOf(i)), Math.abs(yOf(k) - yOf(i)));
      }
    }
    const bonus = (24 - mine - theirs) * 3 - dist;
    score += lead === me ? bonus : -bonus;
  }
  return score;
};

class Search {
  constructor(deadline) {
    this.deadline = deadline;
    this.nodes = 0;
    this.aborted = false;
  }

  negamax(b, color, depth, alpha, beta, ply) {
    this.nodes += 1;
    if ((this.nodes & 1023) === 0 && this.deadline && Date.now() > this.deadline) this.aborted = true;
    if (this.aborted) return 0;
    const moves = legalMoves(b, color);
    if (!moves.length) return -WIN + ply;
    const forced = moves[0].captured.length > 0;
    if (depth <= 0 && !forced) return evaluate(b, color);
    if (ply > 60) return evaluate(b, color);
    if (moves.length > 1) moves.sort((m1, m2) => m2.captured.length - m1.captured.length);
    let best = -Infinity;
    for (const m of moves) {
      const v = -this.negamax(applyMove(b, m), 3 - color, forced ? depth : depth - 1, -beta, -alpha, ply + 1);
      if (this.aborted) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
}

/**
 * 다음 수 고르기
 * @param {Int8Array|number[]} board
 * @param {number} color 둘 차례
 * @param {'easy'|'normal'|'hard'} level
 * @param {{ rng?: () => number, time?: number }} opts
 * @returns {{ move: object|null, info: string }}
 */
export const chooseMove = (board, color, level = 'normal', opts = {}) => {
  const rng = opts.rng || Math.random;
  const cfg = LEVELS[level] || LEVELS.normal;
  const b = Int8Array.from(board);
  const moves = legalMoves(b, color);
  if (!moves.length) return { move: null, info: 'none' };
  if (moves.length === 1) return { move: moves[0], info: 'only' };

  const time = opts.time ?? cfg.time;
  const s = new Search(time ? Date.now() + time : 0);
  let order = moves.map((m, k) => ({ m, k, v: 0 }));
  let best = null;
  const maxDepth = cfg.depth;
  for (let depth = time ? 1 : maxDepth; depth <= maxDepth; depth += 1) {
    let alpha = -Infinity;
    const scored = [];
    for (const o of order) {
      const v = -s.negamax(applyMove(b, o.m), 3 - color, depth - 1, -Infinity, cfg.noise ? Infinity : -alpha + 1, 1);
      if (s.aborted) break;
      scored.push({ ...o, v });
      if (v > alpha) alpha = v;
    }
    if (s.aborted) break;
    scored.sort((a1, a2) => a2.v - a1.v);
    order = scored;
    best = { depth, scored };
    if (Math.abs(scored[0].v) > WIN - 200) break; // 승패가 정해짐
  }
  if (!best) return { move: order[0].m, info: 'timeout' };

  const top = best.scored[0].v;
  if (cfg.noise && Math.abs(top) < WIN - 200) {
    const pool = best.scored.filter((o) => o.v >= top - cfg.noise);
    const pick = pool[Math.floor(rng() * pool.length)];
    return { move: pick.m, info: `d${best.depth} ${pick.v}` };
  }
  const ties = best.scored.filter((o) => o.v === top);
  const pick = ties[Math.floor(rng() * ties.length)];
  return { move: pick.m, info: `d${best.depth} ${pick.v}` };
};
