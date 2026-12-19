import { useMemo } from 'react';
import { CHO, HAN, PASS, PAWN, KING, GUARD, ROOK, CANNON, KNIGHT, ELEPHANT, createBoard, applyToBoard, typeOf } from './engine.js';

export const PIECE_KEY = { [KING]: 'king', [GUARD]: 'guard', [ROOK]: 'rook', [CANNON]: 'cannon', [KNIGHT]: 'knight', [ELEPHANT]: 'elephant', [PAWN]: 'pawn' };

/** 진영 이름 (초(楚)·한(漢), 영어 Cho·Han) */
export const teamLabel = (t, team) => t(team === CHO ? 'janggi.team.cho' : 'janggi.team.han');

/** 서버·엔진이 주는 종료 사유(한국어)를 화면 언어로 */
export const reasonText = (t, reason) => {
  if (!reason) return '';
  const known = { 기권승: 'resign', '상대 퇴장 · 기권승': 'leave', '양측 한수쉼 · 점수 판정': 'double_pass', '빅장 · 점수 판정': 'bikjang', '외통 승': 'checkmate' };
  if (known[reason]) return t(`janggi.reason.${known[reason]}`);
  const m = /^(\d+)수 도달/.exec(reason);
  return m ? t('janggi.reason.max_plies', { n: m[1] }) : reason;
};

/** 기보 한 줄: 초 차 1·9 → 1·5 (세로줄 1~9, 가로줄 0~9) */
const moveText = (t, [from, to, captured], mover, board) => {
  const side = t(mover === CHO ? 'janggi.team.cho_short' : 'janggi.team.han_short');
  if (from === PASS) return t('janggi.move_pass', { side });
  const type = typeOf(board[from]);
  const sq = (i) => `${(i % 9) + 1}·${Math.floor(i / 9)}`;
  const piece = t(`janggi.pieces.${type === PAWN && mover === HAN ? 'pawn_han' : PIECE_KEY[type]}`);
  const took = captured ? t('janggi.took', { piece: t(`janggi.pieces.${PIECE_KEY[typeOf(captured)]}`) }) : '';
  return t('janggi.move', { side, piece, from: sq(from), to: sq(to) }) + took;
};

/** 상차림 + 기보로 각 수 직전 판을 재구성해 기보 표기 생성 */
export const useNotations = (choFormation, hanFormation, moves, t) => useMemo(() => {
  let b = createBoard(choFormation, hanFormation);
  return moves.map(([from, to, cap], i) => {
    const mover = i % 2 === 0 ? CHO : HAN;
    const captured = cap ?? (from === PASS ? 0 : b[to]);
    const text = moveText(t, [from, to, captured], mover, b);
    b = applyToBoard(b, from, to);
    return text;
  });
}, [choFormation, hanFormation, moves, t]);

/** 진영별 잡은 기물 */
export const capturedBy = (choFormation, hanFormation, moves) => {
  const res = { [CHO]: [], [HAN]: [] };
  let b = createBoard(choFormation, hanFormation);
  moves.forEach(([from, to], i) => {
    if (from !== PASS && b[to]) res[i % 2 === 0 ? CHO : HAN].push(b[to]);
    b = applyToBoard(b, from, to);
  });
  return res;
};
