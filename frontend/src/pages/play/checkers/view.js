// 체커 화면 도우미 (AI·2인 대국과 온라인 대국이 함께 씀)
import { BLACK, EMPTY } from './engine.js';

export const colorKey = (c) => (c === BLACK ? 'black' : 'white');

/** 연속 잡기 중간 모습: 고른 말을 prefix 끝으로 옮기고, 지금까지 잡힌 말은 흐리게 */
export const partialView = (board, sel) => {
  if (!sel || !sel.prefix.length) return { board, ghosts: new Set() };
  const b = Int8Array.from(board);
  const to = sel.prefix[sel.prefix.length - 1];
  const p = b[sel.from];
  b[sel.from] = EMPTY;
  b[to] = p;
  return { board: b, ghosts: new Set(sel.captured) };
};
