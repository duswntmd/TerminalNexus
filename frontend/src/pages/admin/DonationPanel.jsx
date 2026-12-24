import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchWithAccessRaw } from '../../util/fetchUtil';
import { pgEnabled, pgList, testMode, transferLinks } from '../../lib/donateConfig';

const API = import.meta.env.VITE_BACKEND_API_BASE_URL;
const STATUS = { READY: '대기', PAID: '완료', FAILED: '실패', CANCELLED: '환불' };
const PG = { kakaopay: '카카오페이', tosspay: '토스페이', naverpay: '네이버페이', html5_inicis: '카드(이니시스)' };
const fmt = (d) => (d ? String(d).replace('T', ' ').slice(0, 16) : '-');

/** 관리자 후원 탭: 최근 200건, 수단별 합계, 전액 환불. 송금 링크로 받은 돈은 여기 안 나옴(앱에서 확인) */
export const DonationPanel = () => {
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(async () => {
    const r = await fetchWithAccessRaw(`${API}/admin/donations`);
    setList(r.ok ? await r.json() : []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const sum = useMemo(() => {
    const by = {};
    (list || []).filter((d) => d.status === 'PAID').forEach((d) => {
      const k = d.pgProvider || '기타';
      by[k] = (by[k] || 0) + d.amount;
    });
    return by;
  }, [list]);

  const refund = async (d) => {
    const reason = window.prompt(`${d.donorNickname} 님의 ${d.amount.toLocaleString()}원을 전액 환불합니다. 되돌릴 수 없어요.\n환불 사유를 적어 주세요.`, '요청에 따른 환불');
    if (reason === null) return;
    const r = await fetchWithAccessRaw(`${API}/admin/donations/${d.id}/cancel`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }),
    });
    const body = await r.json().catch(() => ({}));
    setMsg(r.ok ? '환불했어요.' : (body.message || body.error || '환불하지 못했어요.'));
    load();
  };

  return (
    <>
      {msg && <p className="ad-flash">{msg}</p>}
      <div className="ad-stats">
        <div className="ad-stat"><b>{pgEnabled ? '켜짐' : '꺼짐'}</b><span>카드·간편결제{testMode ? ' (테스트)' : ''}</span></div>
        <div className="ad-stat"><b>{pgEnabled ? pgList.length : 0}</b><span>연결한 결제 회사</span></div>
        <div className="ad-stat"><b>{transferLinks.length}</b><span>송금 링크</span></div>
        {Object.entries(sum).map(([k, v]) => <div key={k} className="ad-stat"><b>{v.toLocaleString()}</b><span>{PG[k] || k} 완료 합계(원)</span></div>)}
      </div>
      <section className="ad-panel">
        <h2>최근 후원 <small>{list ? `${list.length}건` : ''}</small></h2>
        {!list ? <p className="ad-empty">불러오는 중…</p> : list.length === 0 ? <p className="ad-empty">아직 후원이 없습니다.</p> : (
          <table className="ad-table ad-table-left">
            <thead><tr><th>시각</th><th>후원자</th><th>금액</th><th>수단</th><th>상태</th><th /></tr></thead>
            <tbody>
              {list.map((d) => (
                <tr key={d.id}>
                  <td>{fmt(d.paidDate || d.createdDate)}</td>
                  <td>{d.donorNickname}</td>
                  <td>{d.amount.toLocaleString()}원</td>
                  <td>{PG[d.pgProvider] || d.pgProvider || '-'}</td>
                  <td>{STATUS[d.status] || d.status}</td>
                  <td>{d.status === 'PAID' && <button type="button" className="ad-del" onClick={() => refund(d)}>환불</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="ad-note">대기는 결제창을 열고 끝내지 않은 것입니다. 결제 회사에서 끝났는데 대기로 남으면 PortOne 웹훅(https://tnhub.kr/api/donation/webhook)이 콘솔에 등록됐는지 확인하세요. PortOne 콘솔에서 직접 취소해도 웹훅으로 환불 상태가 반영됩니다. 송금 링크로 받은 돈은 토스·카카오페이 앱에서 확인합니다.</p>
      </section>
    </>
  );
};
