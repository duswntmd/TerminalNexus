/* 체커 규칙 엔진 (화면과 분리된 순수 함수). 규칙은 RULES.md.
 * 판: 8×8 = 64칸, idx = y * 8 + x. 말은 (x + y) 가 홀수인 어두운 칸에만 놓인다.
 * 0 빈칸 / 1 흑 말 / 2 흑 왕 / 3 백 말 / 4 백 왕. 흑은 아래(y 5~7)에서 위로, 백은 위(y 0~2)에서 아래로 간다.
 * 좌표 이름은 a8(왼쪽 위) ~ h1(오른쪽 아래), 체스판과 같은 방식.
 */
export const N = 8;
export const CELLS = 64;
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;
export const B_MAN = 1;
export const B_KING = 2;
export const W_MAN = 3;
export const W_KING = 4;
/** 잡지도 말을 전진하지도 않은 수가 이만큼(양쪽 합) 이어지면 무승부 */
export const DRAW_PLIES = 80;

export const xOf = (i) => i % N;
export const yOf = (i) => (i - (i % N)) / N;
export const coordOf = (i) => `${'abcdefgh'[xOf(i)]}${N - yOf(i)}`;
export const isDark = (i) => (xOf(i) + yOf(i)) % 2 === 1;

export const colorOf = (p) => (p === B_MAN || p === B_KING ? BLACK : p === W_MAN || p === W_KING ? WHITE : 0);
export const isKing = (p) => p === B_KING || p === W_KING;
const crowned = (p) => (p === B_MAN ? B_KING : p === W_MAN ? W_KING : p);
/** 말이 이 칸에 닿으면 왕이 되는가 */
const crownRow = (p, i) => (p === B_MAN && yOf(i) === 0) || (p === W_MAN && yOf(i) === N - 1);

const DIRS_ALL = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const dirsOf = (p) => {
  if (isKing(p)) return DIRS_ALL;
  return p === B_MAN ? [[1, -1], [-1, -1]] : [[1, 1], [-1, 1]];
};
const step = (i, dx, dy, k = 1) => {
  const x = xOf(i) + dx * k;
  const y = yOf(i) + dy * k;
  return x >= 0 && y >= 0 && x < N && y < N ? y * N + x : -1;
};

/** 한 말이 잡을 수 있는 모든 연속 잡기 (끝까지). 왕이 되면 그 자리에서 멈춘다. */
const jumpsFrom = (board, from, piece, out) => {
  const me = colorOf(piece);
  const walk = (at, path, captured) => {
    let extended = false;
    for (const [dx, dy] of dirsOf(piece)) {
      const mid = step(at, dx, dy);
      const to = step(at, dx, dy, 2);
      if (mid < 0 || to < 0) continue;
      const midColor = colorOf(board[mid]);
      if (!midColor || midColor === me || captured.includes(mid)) continue;
      if (board[to] !== EMPTY && to !== from) continue;
      extended = true;
      const nextPath = [...path, to];
      const nextCap = [...captured, mid];
      if (crownRow(piece, to)) out.push({ from, path: nextPath, captured: nextCap });
      else walk(to, nextPath, nextCap);
    }
    if (!extended && path.length) out.push({ from, path, captured });
  };
  walk(from, [], []);
};

/**
 * color 가 둘 수 있는 모든 수. 잡을 수 있으면 잡는 수만 (잡기 의무).
 * 수 = { from, path: [도착 칸들], captured: [잡힌 칸들] }
 */
export const legalMoves = (board, color) => {
  const jumps = [];
  for (let i = 0; i < CELLS; i += 1) {
    if (colorOf(board[i]) === color) jumpsFrom(board, i, board[i], jumps);
  }
  if (jumps.length) return jumps;
  const out = [];
  for (let i = 0; i < CELLS; i += 1) {
    const p = board[i];
    if (colorOf(p) !== color) continue;
    for (const [dx, dy] of dirsOf(p)) {
      const to = step(i, dx, dy);
      if (to >= 0 && board[to] === EMPTY) out.push({ from: i, path: [to], captured: [] });
    }
  }
  return out;
};

export const sameMove = (a, b) => a.from === b.from && a.path.length === b.path.length && a.path.every((v, k) => v === b.path[k]);
export const moveName = (m) => [m.from, ...m.path].map(coordOf).join(m.captured.length ? '×' : '-');

/** 판에 수를 적용한 새 판 */
export const applyMove = (board, m) => {
  const b = Int8Array.from(board);
  const p = b[m.from];
  const to = m.path[m.path.length - 1];
  b[m.from] = EMPTY;
  for (const c of m.captured) b[c] = EMPTY;
  b[to] = crownRow(p, to) ? crowned(p) : p;
  return b;
};

export const countOf = (board) => {
  const c = { [BLACK]: 0, [WHITE]: 0, kings: { [BLACK]: 0, [WHITE]: 0 } };
  for (let i = 0; i < CELLS; i += 1) {
    const col = colorOf(board[i]);
    if (!col) continue;
    c[col] += 1;
    if (isKing(board[i])) c.kings[col] += 1;
  }
  return c;
};

export const initialBoard = () => {
  const b = new Int8Array(CELLS);
  for (let i = 0; i < CELLS; i += 1) {
    if (!isDark(i)) continue;
    if (yOf(i) <= 2) b[i] = W_MAN;
    else if (yOf(i) >= 5) b[i] = B_MAN;
  }
  return b;
};

/** 대국 상태. moves 는 수 목록, quiet 는 잡지도 말을 움직이지도 않은 연속 수 */
export const newGame = () => ({
  board: initialBoard(),
  turn: BLACK,
  moves: [],
  last: null,
  quiet: 0,
  status: 'PLAYING',
  winner: null,
  reason: null,
  resigned: null,
});

/** 수를 두어 새 상태를 돌려준다. 둘 수 없는 수면 null. */
export const playMove = (game, move) => {
  if (game.status !== 'PLAYING') return null;
  const legal = legalMoves(game.board, game.turn).find((m) => sameMove(m, move));
  if (!legal) return null;
  const piece = game.board[legal.from];
  const board = applyMove(game.board, legal);
  const quiet = legal.captured.length || !isKing(piece) ? 0 : game.quiet + 1;
  const turn = 3 - game.turn;
  const next = { ...game, board, turn, moves: [...game.moves, legal], last: legal, quiet };
  if (!legalMoves(board, turn).length) {
    // 말이 다 잡혔거나 움직일 수 없으면 진다
    return { ...next, status: 'FINISHED', winner: game.turn, reason: countOf(board)[turn] ? 'blocked' : 'captured' };
  }
  if (quiet >= DRAW_PLIES) return { ...next, status: 'FINISHED', winner: null, reason: 'quiet' };
  return next;
};

/** 처음부터 moves[0..upto) 를 다시 둔 상태 */
export const replay = (moves, upto = moves.length) => {
  let g = newGame();
  for (let k = 0; k < upto; k += 1) g = playMove(g, moves[k]) || g;
  return g;
};

export const resignGame = (game, loser) => ({ ...game, status: 'FINISHED', winner: 3 - loser, reason: 'resign', resigned: loser });
