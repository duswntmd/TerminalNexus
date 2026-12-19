import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { fmt, tone, signed, pct } from './stockUtils.js';

const TABS = ['holdings', 'pending', 'trades', 'news', 'rank'];

const time = (v) => (v ? new Date(v).toLocaleTimeString(i18n.language?.startsWith('en') ? 'en-US' : 'ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '');

/** 하단 계좌·정보 탭 (잔고 평가는 실시간 시세로 계산) */
const AccountPanel = ({ isLoggedIn, wallet, holdings, pending, trades, news, leaderboard, priceOf, onCancel, onSelect, onReset, me }) => {
  const { t: tr } = useTranslation();
  const [tab, setTab] = useState('holdings');
  const needLogin = ['holdings', 'pending', 'trades'].includes(tab) && !isLoggedIn;

  return (
    <div className="st-panel st-account">
      <div className="st-tabs" role="tablist">
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>
            {tr(`stock.acct.tabs.${k}`)}{k === 'pending' && pending.length > 0 ? ` ${pending.length}` : ''}
          </button>
        ))}
      </div>

      <div className="st-table-wrap">
        {needLogin && <p className="st-empty">{tr('stock.acct.need_login')}</p>}

        {!needLogin && tab === 'holdings' && (holdings.length === 0 ? <p className="st-empty">{tr('stock.acct.no_holdings')}</p> : (
          <table className="st-table">
            <thead><tr>{tr('stock.acct.h_head', { returnObjects: true }).map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {holdings.map((h) => {
                const cur = priceOf(h.ticker) ?? h.currentPrice;
                const evalAmt = cur * h.quantity;
                const profit = evalAmt - h.avgPrice * h.quantity;
                const rate = h.avgPrice ? (profit / (h.avgPrice * h.quantity)) * 100 : 0;
                return (
                  <tr key={h.ticker} onClick={() => onSelect(h.ticker)} className="clickable">
                    <td className="name">{h.stockName}</td>
                    <td>{fmt(h.quantity)}{h.sellableQuantity < h.quantity && <small>{tr('stock.acct.sellable', { n: fmt(h.sellableQuantity) })}</small>}</td>
                    <td>{fmt(h.avgPrice)}</td>
                    <td className={tone(cur - h.avgPrice)}>{fmt(cur)}</td>
                    <td>{fmt(evalAmt)}</td>
                    <td className={tone(profit)}>{signed(profit)}</td>
                    <td className={tone(profit)}>{pct(rate)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}

        {!needLogin && tab === 'pending' && (pending.length === 0 ? <p className="st-empty">{tr('stock.acct.no_pending')}</p> : (
          <table className="st-table">
            <thead><tr>{tr('stock.acct.p_head', { returnObjects: true }).map((h) => <th key={h}>{h}</th>)}<th /></tr></thead>
            <tbody>
              {pending.map((o) => (
                <tr key={o.orderId}>
                  <td>{time(o.createdAt)}</td>
                  <td className="name">{o.stockName}</td>
                  <td className={o.tradeType === 'BUY' ? 'up' : 'down'}>{tr(o.tradeType === 'BUY' ? 'stock.order.buy' : 'stock.order.sell')}</td>
                  <td>{fmt(o.price)}</td>
                  <td>{fmt(o.quantity)}</td>
                  <td><button type="button" className="st-mini-btn" onClick={() => onCancel(o.orderId)}>{tr('stock.acct.cancel')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}

        {!needLogin && tab === 'trades' && (trades.length === 0 ? <p className="st-empty">{tr('stock.acct.no_trades')}</p> : (
          <table className="st-table">
            <thead><tr>{tr('stock.acct.t_head', { returnObjects: true }).map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {trades.map((t) => (
                <tr key={t.id}>
                  <td>{time(t.tradedAt)}</td>
                  <td className="name">{t.stockName}</td>
                  <td className={t.tradeType === 'BUY' ? 'up' : 'down'}>{tr(t.tradeType === 'BUY' ? 'stock.order.buy' : 'stock.order.sell')}</td>
                  <td>{fmt(t.price)}</td>
                  <td>{fmt(t.quantity)}</td>
                  <td>{fmt(t.amount)}</td>
                  <td>{fmt(t.fee)}</td>
                  <td className={t.realizedProfit != null ? tone(t.realizedProfit) : ''}>{t.realizedProfit != null ? signed(t.realizedProfit) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}

        {!needLogin && (tab === 'trades' || tab === 'holdings') && wallet && (
          <div className="st-account-foot">
            <span>{tr('stock.acct.realized_sum')} <b className={tone(wallet.realizedProfit)}>{tr('stock.won', { v: signed(wallet.realizedProfit) })}</b></span>
            <button type="button" className="st-mini-btn" onClick={onReset}>{tr('stock.acct.reset')}</button>
          </div>
        )}

        {tab === 'news' && (news.length === 0 ? <p className="st-empty">{tr('stock.acct.no_news')}</p> : (
          <ul className="st-news">
            {news.map((n) => (
              <li key={n.id} onClick={() => n.ticker && onSelect(n.ticker)} className={n.ticker ? 'clickable' : ''}>
                <span className="st-news-time">{time(n.createdAt)}</span>
                <span className={`st-news-badge ${n.newsType === 'GOOD' ? 'up' : n.newsType === 'BAD' ? 'down' : 'flat'}`}>
                  {tr(`stock.acct.news.${n.newsType === 'GOOD' || n.newsType === 'BAD' ? n.newsType : 'MARKET'}`)}
                </span>
                <span className="st-news-title">{n.title}</span>
              </li>
            ))}
          </ul>
        ))}

        {tab === 'rank' && (leaderboard.length === 0 ? <p className="st-empty">{tr('stock.acct.no_rank')}</p> : (
          <table className="st-table">
            <thead><tr>{tr('stock.acct.r_head', { returnObjects: true }).map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {leaderboard.map((r, i) => (
                <tr key={r.userId} className={r.nickname === me ? 'is-me' : ''}>
                  <td>{i + 1}</td>
                  <td className="name">{r.nickname}</td>
                  <td>{fmt(r.totalAsset)}</td>
                  <td className={tone(r.returnRate)}>{pct(r.returnRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </div>
  );
};

export default AccountPanel;
