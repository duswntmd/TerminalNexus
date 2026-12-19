import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { fetchWithAccessRaw } from '../../../util/fetchUtil';
import { FEE_RATE, fee, tax, fmt, tickUp, tickDown, tickSize, floorToTick, estimateFill } from './stockUtils.js';

/**
 * 주문창: 매수/매도 · 지정가/시장가
 * picked: 호가창에서 고른 가격 { price, at }
 */
const OrderPanel = ({ stock, book, wallet, holding, isLoggedIn, picked, onOrdered }) => {
  const { t: tr, i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const [side, setSide] = useState('BUY');
  const [type, setType] = useState('LIMIT');
  const [price, setPrice] = useState(0);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  // 종목이 바뀌면 현재가로 초기화
  useEffect(() => {
    if (stock) setPrice(stock.currentPrice);
    setMsg(null);
  }, [stock?.ticker]); // eslint-disable-line react-hooks/exhaustive-deps

  // 호가창 클릭
  useEffect(() => {
    if (picked) {
      setPrice(picked.price);
      setType('LIMIT');
    }
  }, [picked]);

  if (!stock) return null;

  const bestAsk = book?.asks.length ? book.asks[book.asks.length - 1].price : null;
  const bestBid = book?.bids.length ? book.bids[0].price : null;
  const execPrice = type === 'MARKET' ? (side === 'BUY' ? bestAsk : bestBid) : price;

  const cash = wallet?.cash ?? 0;
  const sellable = holding?.sellableQuantity ?? 0;
  const maxQty = side === 'BUY'
    ? (execPrice ? Math.floor(cash / (execPrice * (1 + FEE_RATE))) : 0)
    : sellable;

  // 호가 잔량으로 예상 체결: 1호가 잔량보다 많이 사면 다음 호가로 넘어가 평균가가 달라진다
  const levels = side === 'BUY' ? [...(book?.asks || [])].reverse() : (book?.bids || []);
  const crosses = type === 'MARKET' || (side === 'BUY' ? bestAsk != null && price >= bestAsk : bestBid != null && price <= bestBid);
  const est = crosses && qty > 0 ? estimateFill(levels, qty, side === 'BUY', type === 'MARKET' ? null : price) : null;
  const amount = est && est.filled ? Math.round(est.amount + (type === 'LIMIT' ? est.short * price : est.short * (est.avg || 0))) : (execPrice || 0) * qty;
  const f = fee(amount);
  const t = side === 'SELL' ? tax(amount) : 0;
  const total = side === 'BUY' ? amount + f : amount - f - t;

  const clampPrice = (p) => Math.min(stock.upperLimit, Math.max(stock.lowerLimit, floorToTick(p)));

  const submit = async (e) => {
    e.preventDefault();
    if (!qty || qty < 1) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetchWithAccessRaw('/api/stock/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker: stock.ticker, tradeType: side, orderType: type, price: type === 'LIMIT' ? price : null, quantity: qty }),
      });
      const data = await res.json().catch(() => ({}));
      setMsg({ ok: res.ok, text: (res.ok && isEn ? '' : data.message) || tr(res.ok ? 'stock.order.done' : 'stock.order.failed') });
      if (res.ok) onOrdered?.();
    } catch {
      setMsg({ ok: false, text: tr('stock.order.network') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="st-panel st-order" onSubmit={submit}>
      <div className="st-order-tabs">
        <button type="button" className={`buy${side === 'BUY' ? ' is-active' : ''}`} onClick={() => setSide('BUY')}>{tr('stock.order.buy')}</button>
        <button type="button" className={`sell${side === 'SELL' ? ' is-active' : ''}`} onClick={() => setSide('SELL')}>{tr('stock.order.sell')}</button>
      </div>

      <div className="st-seg">
        <button type="button" className={type === 'LIMIT' ? 'is-active' : ''} onClick={() => setType('LIMIT')}>{tr('stock.order.limit')}</button>
        <button type="button" className={type === 'MARKET' ? 'is-active' : ''} onClick={() => setType('MARKET')}>{tr('stock.order.market')}</button>
      </div>

      <label className="st-field">
        <span>{tr('stock.order.price')}</span>
        <div className="st-stepper">
          <button type="button" disabled={type === 'MARKET'} onClick={() => setPrice((p) => clampPrice(tickDown(p)))} aria-label={tr('stock.order.price_down')}>−</button>
          <input
            type="text"
            inputMode="numeric"
            value={type === 'MARKET' ? tr('stock.order.market') : fmt(price)}
            disabled={type === 'MARKET'}
            onChange={(e) => setPrice(Number(e.target.value.replace(/[^0-9]/g, '')) || 0)}
            onBlur={() => setPrice((p) => clampPrice(p || stock.currentPrice))}
          />
          <button type="button" disabled={type === 'MARKET'} onClick={() => setPrice((p) => clampPrice(tickUp(p)))} aria-label={tr('stock.order.price_up')}>+</button>
        </div>
        {type === 'LIMIT' && <small className="st-hint">{tr('stock.order.tick_hint', { tick: fmt(tickSize(price || stock.currentPrice)), low: fmt(stock.lowerLimit), high: fmt(stock.upperLimit) })}</small>}
        {type === 'MARKET' && <small className="st-hint">{side === 'BUY' ? tr('stock.order.market_hint_buy', { p: fmt(bestAsk) }) : tr('stock.order.market_hint_sell', { p: fmt(bestBid) })}</small>}
      </label>

      <label className="st-field">
        <span>{tr('stock.order.qty')}</span>
        <div className="st-stepper">
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label={tr('stock.order.qty_down')}>−</button>
          <input type="text" inputMode="numeric" value={fmt(qty)} onChange={(e) => setQty(Number(e.target.value.replace(/[^0-9]/g, '')) || 0)} />
          <button type="button" onClick={() => setQty((q) => q + 1)} aria-label={tr('stock.order.qty_up')}>+</button>
        </div>
        <div className="st-pct">
          {[0.1, 0.25, 0.5, 1].map((r) => (
            <button key={r} type="button" disabled={!isLoggedIn || maxQty < 1} onClick={() => setQty(Math.max(1, Math.floor(maxQty * r)))}>
              {r === 1 ? tr('stock.order.max') : `${r * 100}%`}
            </button>
          ))}
        </div>
      </label>

      <dl className="st-order-info">
        <div><dt>{tr(side === 'BUY' ? 'stock.order.cash' : 'stock.order.sellable')}</dt><dd>{isLoggedIn ? (side === 'BUY' ? tr('stock.won', { v: fmt(cash) }) : tr('stock.shares', { v: fmt(sellable) })) : '-'}</dd></div>
        <div><dt>{tr(side === 'BUY' ? 'stock.order.max_buy' : 'stock.order.avg_price')}</dt><dd>{isLoggedIn ? (side === 'BUY' ? tr('stock.shares', { v: fmt(maxQty) }) : holding ? tr('stock.won', { v: fmt(holding.avgPrice) }) : '-') : '-'}</dd></div>
        {est && est.levels > 1 && (
          <div className="est"><dt>{tr('stock.order.est_avg')}</dt><dd>{tr('stock.won', { v: fmt(est.avg) })} <small>{tr('stock.order.levels', { n: est.levels })}</small></dd></div>
        )}
        {est && est.short > 0 && (
          <div className="est warn"><dt>{tr(type === 'MARKET' ? 'stock.order.over10' : 'stock.order.unfilled')}</dt><dd>{type === 'MARKET' ? tr('stock.order.worse', { q: fmt(est.short) }) : tr('stock.order.waiting', { q: fmt(est.short), p: fmt(price) })}</dd></div>
        )}
        <div><dt>{tr(est && est.levels > 1 ? 'stock.order.est_amount' : 'stock.order.amount')}</dt><dd>{tr('stock.won', { v: fmt(amount) })}</dd></div>
        <div><dt>{tr(side === 'SELL' ? 'stock.order.fee_tax' : 'stock.order.fee')}</dt><dd>{tr('stock.won', { v: fmt(f + t) })}</dd></div>
        <div className="total"><dt>{tr(side === 'BUY' ? 'stock.order.pay' : 'stock.order.receive')}</dt><dd>{tr('stock.won', { v: fmt(total) })}</dd></div>
      </dl>

      {isLoggedIn ? (
        <button type="submit" className={`st-submit ${side === 'BUY' ? 'buy' : 'sell'}`} disabled={busy || qty < 1 || !execPrice}>
          {busy ? tr('stock.order.busy') : `${type === 'MARKET' ? tr('stock.order.market_prefix') : ''}${tr(side === 'BUY' ? 'stock.order.buy' : 'stock.order.sell')}`}
        </button>
      ) : (
        <Link className="st-submit buy" to={`/login?redirect=${encodeURIComponent('/play/stock')}`}>{tr('stock.order.login')}</Link>
      )}
      {msg && <p className={`st-order-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    </form>
  );
};

export default OrderPanel;
