import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { N, coordOf, colorOf, isKing, isDark } from './engine.js';
import { colorKey } from './view.js';

// 체커 판 그리기 (AI·2인 대국과 온라인 대국이 함께 씀)
const Board = ({ game, view, ghosts, flip, movable, pickable, targets, sel, onCell }) => {
  const { t } = useTranslation();
  const last = game.last;
  const lastSquares = useMemo(() => new Set(last ? [last.from, ...last.path] : []), [last]);
  const order = useMemo(() => {
    const ids = Array.from({ length: N * N }, (_, i) => i);
    return flip ? ids.reverse() : ids;
  }, [flip]);
  const files = flip ? 'hgfedcba' : 'abcdefgh';
  const ranks = Array.from({ length: N }, (_, i) => (flip ? i + 1 : N - i));
  const selAt = sel ? (sel.prefix.length ? sel.prefix[sel.prefix.length - 1] : sel.from) : null;
  return (
    <div className="ck-board" role="grid" aria-label={t('checkers.board_label')}>
      <div className="ck-cols" aria-hidden="true">{files.split('').map((c) => <span key={c}>{c}</span>)}</div>
      <div className="ck-rows" aria-hidden="true">{ranks.map((r) => <span key={r}>{r}</span>)}</div>
      <div className="ck-grid">
        {order.map((i) => {
          const dark = isDark(i);
          const p = view[i];
          const col = colorOf(p);
          const isTarget = targets.has(i);
          const canPick = pickable.has(i);
          const label = `${coordOf(i)} ${col ? `${t(`checkers.${colorKey(col)}`)}${isKing(p) ? ` ${t('checkers.king')}` : ''}` : isTarget ? t('checkers.can_move') : ''}`;
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              className={`ck-cell${dark ? ' dark' : ' light'}${isTarget ? ' is-target' : ''}${movable.has(i) ? ' is-movable' : ''}${selAt === i ? ' is-sel' : ''}${lastSquares.has(i) ? ' is-last' : ''}`}
              aria-label={label}
              disabled={!dark || (!isTarget && !canPick)}
              onClick={() => onCell(i)}
            >
              {ghosts.has(i) && <span className={`ck-piece ${colorKey(colorOf(game.board[i]))} is-ghost`} />}
              {col !== 0 && !ghosts.has(i) && (
                <span key={`${i}-${game.moves.length}`} className={`ck-piece ${colorKey(col)}${isKing(p) ? ' king' : ''}${last && last.path[last.path.length - 1] === i ? ' is-new' : ''}`}>
                  {isKing(p) && <span className="ck-crown" aria-hidden="true">♛</span>}
                </span>
              )}
              {isTarget && <span className="ck-dot" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};


export default Board;
