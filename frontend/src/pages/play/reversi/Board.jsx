import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { N, coordOf, legalMoves, flipsFor } from './engine.js';

const colorKey = (c) => (c === 1 ? 'black' : 'white');

/** 8×8 판. 둘 수 있는 자리에 점, 마지막 수에 표시, 뒤집힌 돌은 뒤집는 움직임 */
const Board = ({ game, canPlay, hints, onPlay, preview, setPreview }) => {
  const { t } = useTranslation();
  const legal = useMemo(() => (canPlay ? new Set(legalMoves(game.board, game.turn)) : new Set()), [game, canPlay]);
  const flipped = useMemo(() => new Set(game.flipped), [game.flipped]);
  const previewSet = useMemo(() => new Set(preview != null ? flipsFor(game.board, preview, game.turn) : []), [preview, game]);
  return (
    <div className="rv-board" role="grid" aria-label={t('reversi.board_label')}>
      <div className="rv-cols" aria-hidden="true">{'abcdefgh'.split('').map((c) => <span key={c}>{c}</span>)}</div>
      <div className="rv-rows" aria-hidden="true">{Array.from({ length: N }, (_, i) => <span key={i}>{i + 1}</span>)}</div>
      <div className="rv-grid">
        {Array.from(game.board).map((v, i) => {
          const isLegal = legal.has(i);
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              className={`rv-cell${isLegal ? ' is-legal' : ''}${game.last === i ? ' is-last' : ''}`}
              aria-label={`${coordOf(i)} ${v ? t(`reversi.${colorKey(v)}`) : isLegal ? t('reversi.can_place') : ''}`}
              disabled={!isLegal}
              onClick={() => onPlay(i)}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse' && isLegal) setPreview(i); }}
              onPointerLeave={() => setPreview(null)}
            >
              {v !== 0 && (
                <span
                  key={flipped.has(i) || game.last === i ? `${i}-${game.moves.length}` : i}
                  className={`rv-disc ${colorKey(v)}${flipped.has(i) ? ' is-flip' : ''}${game.last === i ? ' is-new' : ''}${previewSet.has(i) ? ' is-preview' : ''}`}
                />
              )}
              {v === 0 && isLegal && hints && <span className={`rv-hint ${colorKey(game.turn)}`} />}
              {v === 0 && preview === i && <span className={`rv-disc ${colorKey(game.turn)} is-ghost`} />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default Board;
