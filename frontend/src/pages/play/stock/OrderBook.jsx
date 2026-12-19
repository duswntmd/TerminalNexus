import React from 'react';
import { useTranslation } from 'react-i18next';
import { fmt, tone } from './stockUtils.js';

/**
 * 10단 호가창: 위쪽 매도호가(높은 가격부터), 아래쪽 매수호가
 * 가격을 누르면 주문창 가격으로 설정
 */
const OrderBook = ({ book, onPick, upperLimit, lowerLimit }) => {
  const { t: tr } = useTranslation();
  if (!book) return <div className="st-panel st-empty">{tr('stock.book.loading')}</div>;
  const max = Math.max(1, ...book.asks.map((a) => a.quantity), ...book.bids.map((b) => b.quantity));
  const base = book.previousClose;

  const row = (item, side) => {
    const diff = item.price - base;
    const rate = base ? (diff / base) * 100 : 0;
    const isCur = item.price === book.currentPrice;
    return (
      <button
        key={`${side}${item.price}`}
        type="button"
        className={`st-ob-row ${side}${isCur ? ' is-current' : ''}`}
        onClick={() => onPick(item.price)}
        title={tr('stock.book.pick')}
      >
        <span className="st-ob-qty ask-side">
          {side === 'ask' && (
            <>
              <i style={{ width: `${(item.quantity / max) * 100}%` }} />
              <b>{fmt(item.quantity)}</b>
              {item.myQuantity > 0 && <em>{tr('stock.book.mine', { n: fmt(item.myQuantity) })}</em>}
            </>
          )}
        </span>
        <span className={`st-ob-price ${tone(diff)}`}>
          {fmt(item.price)}
          <small>{rate > 0 ? '+' : ''}{rate.toFixed(2)}%</small>
          {item.price === upperLimit && <small className="st-limit-tag up">{tr('stock.book.up')}</small>}
          {item.price === lowerLimit && <small className="st-limit-tag down">{tr('stock.book.down')}</small>}
        </span>
        <span className="st-ob-qty bid-side">
          {side === 'bid' && (
            <>
              <i style={{ width: `${(item.quantity / max) * 100}%` }} />
              <b>{fmt(item.quantity)}</b>
              {item.myQuantity > 0 && <em>{tr('stock.book.mine', { n: fmt(item.myQuantity) })}</em>}
            </>
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="st-panel st-orderbook">
      <div className="st-panel-title">{tr('stock.book.title')}</div>
      <div className="st-ob-head">{tr('stock.book.head', { returnObjects: true }).map((h) => <span key={h}>{h}</span>)}</div>
      {book.asks.length === 0 && <p className="st-ob-note">{tr('stock.book.no_asks')}</p>}
      {book.asks.map((a) => row(a, 'ask'))}
      {book.bids.map((b) => row(b, 'bid'))}
      {book.bids.length === 0 && <p className="st-ob-note">{tr('stock.book.no_bids')}</p>}
      <div className="st-ob-total">
        <span>{fmt(book.totalAsk)}</span>
        <span>{tr('stock.book.total')}</span>
        <span>{fmt(book.totalBid)}</span>
      </div>
    </div>
  );
};

export default OrderBook;
