/**
 * 장기 AI: 알파-베타(PVS) 네가맥스 + 반복 심화(시간 제한) + 잡는 수 정지 탐색
 *  - 판 하나를 두고 수를 놓았다 되돌리며(make/unmake) 탐색해 복사 비용을 없앴다
 *  - 조브리스트 해시 치환표, 킬러 수·히스토리로 수 순서, 늦은 조용한 수 깊이 줄이기(LMR)
 *  - 빅장: 빅장이 걸린 판에서 상대가 풀지 않으면 점수 판정으로 끝나는 것을 탐색에 반영
 * 탐색 중에는 의사 합법수를 쓰고 "궁을 잡는 수"를 최고점으로 처리한다 (루트에서만 엄밀한 합법수 사용)
 */
import {
  CHO, HAN, KING, GUARD, ROOK, CANNON, KNIGHT, ELEPHANT, PAWN, PASS, HAN_BONUS, PIECE_SCORE,
  typeOf, teamOf, enemyOf, pseudoMoves, allLegalMoves,
} from './engine.js';

const VALUE = { [KING]: 0, [ROOK]: 1300, [CANNON]: 700, [KNIGHT]: 500, [ELEPHANT]: 300, [GUARD]: 300, [PAWN]: 200 };
const MATE = 100000;
const INF = MATE + 1;

export const LEVELS = {
  easy: { label: '쉬움', timeMs: 250, maxDepth: 2, noise: 120 },
  normal: { label: '보통', timeMs: 1200, maxDepth: 5, noise: 15 },
  hard: { label: '어려움', timeMs: 3000, maxDepth: 30, noise: 0 },
};

/** 위치 점수 (초 시점 기준, 한은 위아래 뒤집어 적용) */
const positional = (type, x, y) => {
  const center = 4 - Math.abs(x - 4);
  switch (type) {
    case PAWN: {
      const adv = 6 - y; // 앞으로 나간 칸 수
      let v = adv > 0 ? adv * 12 : 0;
      if (y <= 2 && x >= 3 && x <= 5) v += 30; // 상대 궁성 침투
      if (y === 0) v -= 25; // 끝줄은 활용도 낮음
      return v + center * 3;
    }
    case KNIGHT: return center * 8 + (y < 9 ? 10 : 0);
    case ELEPHANT: return center * 4 + (y < 9 ? 6 : 0);
    case CANNON: return center * 3 + (y <= 6 ? 8 : 0);
    case ROOK: return (y < 9 ? 10 : 0) + center * 2;
    default: return 0;
  }
};

// 기물(0~15) × 칸(90) 점수표를 미리 계산 (초는 +, 한은 −)
const PST = new Int32Array(16 * 90);
for (const team of [CHO, HAN]) {
  for (const t of [KING, GUARD, ROOK, CANNON, KNIGHT, ELEPHANT, PAWN]) {
    for (let i = 0; i < 90; i++) {
      const x = i % 9;
      const y = (i - x) / 9;
      const v = VALUE[t] + positional(t, x, team === CHO ? y : 9 - y) + (t === GUARD ? 25 : 0);
      PST[((t | team) * 90) + i] = team === CHO ? v : -v;
    }
  }
}

// 조브리스트 키 (32비트 두 개)
const rand32 = (() => {
  let s = 0x9e3779b9;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return s | 0;
  };
})();
const ZA = new Int32Array(16 * 90).map(() => rand32());
const ZB = new Int32Array(16 * 90).map(() => rand32());
const SIDE_A = rand32();
const SIDE_B = rand32();
const FACE_A = rand32();

// 치환표
const TT_BITS = 19;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const ttKey = new Int32Array(TT_SIZE);
const ttMove = new Int32Array(TT_SIZE);
const ttScore = new Int32Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE);
const ttFlag = new Int8Array(TT_SIZE); // 0 없음, 1 정확, 2 하한, 3 상한
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;

const MAX_PLY = 64;
const killers = new Int32Array(MAX_PLY * 2);
const history = new Int32Array(90 * 90);

class Timeout extends Error {}

/** 두 궁이 같은 세로줄에서 사이에 아무것도 없이 마주보는지 */
const facing = (b) => {
  let c = -1;
  let h = -1;
  for (let i = 0; i < 90; i++) {
    if (b[i] === KING) c = i;
    else if (b[i] === (KING | HAN)) h = i;
  }
  if (c < 0 || h < 0 || c % 9 !== h % 9) return false;
  for (let i = Math.min(c, h) + 9; i < Math.max(c, h); i += 9) if (b[i]) return false;
  return true;
};

/** 점수 판정 결과 (team 기준): 이기면 +, 지면 − */
const scoreVerdict = (b, team) => {
  let cho = 0;
  let han = HAN_BONUS;
  for (let i = 0; i < 90; i++) {
    const p = b[i];
    if (!p) continue;
    if (teamOf(p) === CHO) cho += PIECE_SCORE[typeOf(p)];
    else han += PIECE_SCORE[typeOf(p)];
  }
  const winner = cho > han ? CHO : HAN;
  return winner === team ? MATE - 1000 : -(MATE - 1000);
};

/**
 * 다음 수 찾기
 * @param {number[]} board
 * @param {number} team 둘 차례
 * @param {'easy'|'normal'|'hard'} levelKey
 * @param {{ bikjang?: boolean, timeMs?: number, maxDepth?: number, rng?: () => number }} opts
 *   bikjang: 직전 수로 빅장이 걸려 있는지 (이번에 풀지 않으면 점수 판정)
 */
export const search = (board, team, levelKey = 'normal', opts = {}) => {
  const level = LEVELS[levelKey] || LEVELS.normal;
  const rng = opts.rng || Math.random;
  const legal = allLegalMoves(board, team);
  if (legal.length === 0) return { from: PASS, to: PASS };

  const timeMs = opts.timeMs ?? level.timeMs;
  const maxDepth = opts.maxDepth ?? level.maxDepth;
  const deadline = Date.now() + timeMs;
  let nodes = 0;
  const checkTime = () => {
    if ((++nodes & 2047) === 0 && Date.now() > deadline) throw new Timeout();
  };

  const b = Int8Array.from(board);
  let hashA = 0;
  let hashB = 0;
  let material = 0; // 초 기준 평가
  for (let i = 0; i < 90; i++) {
    if (!b[i]) continue;
    hashA ^= ZA[b[i] * 90 + i];
    hashB ^= ZB[b[i] * 90 + i];
    material += PST[b[i] * 90 + i];
  }
  if (team === HAN) { hashA ^= SIDE_A; hashB ^= SIDE_B; }
  ttFlag.fill(0);
  killers.fill(0);
  history.fill(0);

  // 수 놓기/되돌리기 (해시·평가 갱신)
  const make = (f, t) => {
    const p = b[f];
    const cap = b[t];
    hashA ^= ZA[p * 90 + f] ^ ZA[p * 90 + t] ^ SIDE_A;
    hashB ^= ZB[p * 90 + f] ^ ZB[p * 90 + t] ^ SIDE_B;
    material += PST[p * 90 + t] - PST[p * 90 + f];
    if (cap) {
      hashA ^= ZA[cap * 90 + t];
      hashB ^= ZB[cap * 90 + t];
      material -= PST[cap * 90 + t];
    }
    b[t] = p;
    b[f] = 0;
    return cap;
  };
  const unmake = (f, t, cap) => {
    const p = b[t];
    b[f] = p;
    b[t] = cap;
    hashA ^= ZA[p * 90 + f] ^ ZA[p * 90 + t] ^ SIDE_A;
    hashB ^= ZB[p * 90 + f] ^ ZB[p * 90 + t] ^ SIDE_B;
    material -= PST[p * 90 + t] - PST[p * 90 + f];
    if (cap) {
      hashA ^= ZA[cap * 90 + t];
      hashB ^= ZB[cap * 90 + t];
      material += PST[cap * 90 + t];
    }
  };
  const evaluate = (tm) => (tm === CHO ? material : -material);

  /** 수 목록 [from, to, 순서점수] (잡는 수: 비싼 기물을 싼 기물로) */
  const genMoves = (tm, capturesOnly, ply, ttBest) => {
    const moves = [];
    for (let i = 0; i < 90; i++) {
      const p = b[i];
      if (!p || teamOf(p) !== tm) continue;
      const tos = pseudoMoves(b, i);
      for (let k = 0; k < tos.length; k++) {
        const to = tos[k];
        const cap = b[to];
        if (capturesOnly && !cap) continue;
        const code = i * 90 + to;
        let order;
        if (code === ttBest) order = 1e8;
        else if (cap) order = typeOf(cap) === KING ? 1e9 : 1e6 + VALUE[typeOf(cap)] * 10 - VALUE[typeOf(p)];
        else if (ply < MAX_PLY && killers[ply * 2] === code) order = 9e5;
        else if (ply < MAX_PLY && killers[ply * 2 + 1] === code) order = 8e5;
        else order = history[code];
        moves.push([i, to, order]);
      }
    }
    moves.sort((a, c) => c[2] - a[2]);
    return moves;
  };

  const quiesce = (tm, alpha, beta, qd) => {
    checkTime();
    const stand = evaluate(tm);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd <= 0) return stand;
    const moves = genMoves(tm, true, MAX_PLY, -1);
    let best = stand;
    for (const [f, t] of moves) {
      if (typeOf(b[t]) === KING) return MATE;
      const cap = make(f, t);
      const v = -quiesce(enemyOf(tm), -beta, -alpha, qd - 1);
      unmake(f, t, cap);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  };

  /** face: 직전 수로 빅장이 걸린 판 (이 차례에 풀지 않으면 점수 판정) */
  const negamax = (tm, depth, alpha, beta, ply, face) => {
    checkTime();
    if (depth <= 0) return quiesce(tm, alpha, beta, 6);

    const keyA = face ? hashA ^ FACE_A : hashA;
    const slot = (keyA ^ (hashB >>> 7)) & TT_MASK;
    let ttBest = -1;
    if (ttFlag[slot] && ttKey[slot] === hashB) {
      ttBest = ttMove[slot];
      if (ttDepth[slot] >= depth) {
        let s = ttScore[slot];
        if (s > MATE - 500) s -= ply; else if (s < -(MATE - 500)) s += ply;
        const fl = ttFlag[slot];
        if (fl === EXACT) return s;
        if (fl === LOWER && s >= beta) return s;
        if (fl === UPPER && s <= alpha) return s;
      }
    }

    const moves = genMoves(tm, false, ply, ttBest);
    if (moves.length && typeOf(b[moves[0][1]]) === KING) return MATE - ply; // 궁을 잡을 수 있음
    const alpha0 = alpha;
    let best = -INF;
    let bestCode = -1;
    let n = 0;
    for (const [f, t] of moves) {
      const cap = make(f, t);
      const nowFace = facing(b);
      let v;
      if (face && nowFace) {
        // 빅장을 풀지 않음 → 점수 판정으로 끝
        v = scoreVerdict(b, tm);
        if (v > 0) v -= ply; else v += ply;
      } else {
        const quiet = !cap;
        let d = depth - 1;
        // 늦게 나온 조용한 수는 한 단계 얕게 먼저 본다
        const reduce = quiet && n >= 4 && depth >= 3 && f * 90 + t !== killers[ply * 2] ? 1 : 0;
        if (n === 0) {
          v = -negamax(enemyOf(tm), d, -beta, -alpha, ply + 1, nowFace);
        } else {
          v = -negamax(enemyOf(tm), d - reduce, -alpha - 1, -alpha, ply + 1, nowFace);
          if (v > alpha && (reduce || v < beta)) v = -negamax(enemyOf(tm), d, -beta, -alpha, ply + 1, nowFace);
        }
      }
      unmake(f, t, cap);
      n++;
      if (v > best) { best = v; bestCode = f * 90 + t; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!cap && ply < MAX_PLY) {
          const code = f * 90 + t;
          if (killers[ply * 2] !== code) {
            killers[ply * 2 + 1] = killers[ply * 2];
            killers[ply * 2] = code;
          }
          history[code] += depth * depth;
        }
        break;
      }
    }
    if (best === -INF) best = -(MATE - ply); // 둘 수 없음 (의사 합법수 기준)

    let stored = best;
    if (stored > MATE - 500) stored += ply; else if (stored < -(MATE - 500)) stored -= ply;
    ttKey[slot] = hashB;
    ttMove[slot] = bestCode;
    ttScore[slot] = stored;
    ttDepth[slot] = depth;
    ttFlag[slot] = best <= alpha0 ? UPPER : best >= beta ? LOWER : EXACT;
    return best;
  };

  // 루트: 엄밀한 합법수, 잡는 수 우선 정렬
  let rootMoves = legal
    .map(([f, t]) => [f, t, board[t] ? VALUE[typeOf(board[t])] * 10 - VALUE[typeOf(board[f])] : 0])
    .sort((a, c) => c[2] - a[2]);
  let bestMove = rootMoves[0];
  let reached = 0;
  const startFace = !!opts.bikjang;

  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      let alpha = -INF;
      const scored = [];
      for (const [f, t] of rootMoves) {
        const cap = make(f, t);
        const nowFace = facing(b);
        let v;
        if (startFace && nowFace) v = scoreVerdict(b, team);
        else if (level.noise) {
          // 쉬움·보통: 비슷한 수를 고루 고르도록 창을 넓게
          v = -negamax(enemyOf(team), depth - 1, -INF, -alpha + level.noise, 1, nowFace);
        } else if (!scored.length) {
          v = -negamax(enemyOf(team), depth - 1, -INF, INF, 1, nowFace);
        } else {
          v = -negamax(enemyOf(team), depth - 1, -alpha - 1, -alpha, 1, nowFace);
          if (v > alpha) v = -negamax(enemyOf(team), depth - 1, -INF, -alpha, 1, nowFace);
        }
        unmake(f, t, cap);
        scored.push([f, t, v]);
        if (v > alpha) alpha = v;
      }
      scored.sort((a, c) => c[2] - a[2]);
      rootMoves = scored;
      bestMove = scored[0];
      reached = depth;
      if (scored[0][2] >= MATE - 100) break; // 외통 발견
    } catch (e) {
      if (!(e instanceof Timeout)) throw e;
      // 시간 초과: 판을 처음 상태로 되돌리고 직전 깊이 결과 사용
      b.set(board);
      break;
    }
  }

  if (level.noise && bestMove[2] < MATE - 100) {
    const top = bestMove[2];
    const pool = rootMoves.filter((m) => m[2] >= top - level.noise);
    bestMove = pool[Math.floor(rng() * pool.length)];
  }
  return { from: bestMove[0], to: bestMove[1], nodes, depth: reached, score: bestMove[2] };
};
