// PortOne V1 IMP.request_pay 값을 결제 회사(PG)마다 맞게 만든다 (근거: PortOne V1 PG별 연동 문서)
//   pgSpec: 'kakaopay' | 'tosspay' | 'naverpay' | 'html5_inicis' 또는 상점아이디를 붙인 'html5_inicis.상점아이디'
// 모바일은 결제 뒤 m_redirect_url(/donation/complete)로 돌아오고, PC 는 콜백으로 결과를 받는다
export const pgBase = (pgSpec) => String(pgSpec || '').split('.')[0];

export const DONATION_NAME = 'TerminalNexus 후원';

export const buildPayRequest = ({ pgSpec, merchantUid, amount, buyerName = '', buyerEmail = '', buyerTel = '', origin }) => {
  const base = pgBase(pgSpec);
  const req = {
    pg: pgSpec,
    merchant_uid: merchantUid,
    name: DONATION_NAME,
    amount: Number(amount),
    buyer_name: buyerName,
    buyer_email: buyerEmail,
    m_redirect_url: `${origin}/donation/complete`,
  };
  if (base === 'kakaopay') {
    req.pay_method = 'card'; // 카카오페이는 앱에서 카드·머니를 고르고, 이 값은 무시됨
  } else if (base === 'tosspay') {
    req.pay_method = 'card'; // 토스페이는 card 만 받음, 결제창에서 토스머니·카드 선택
  } else if (base === 'html5_inicis') {
    req.pay_method = 'card';
    req.buyer_tel = buyerTel; // KG이니시스 필수
  } else if (base === 'naverpay') {
    // 상품 정보가 없으면 네이버페이 검수를 통과하지 못함. 후원은 실물 상품이 없어 기타로 보냄 (검수 때 분류 확인)
    req.naverProducts = [{ categoryType: 'ETC', categoryId: 'ETC', uid: 'donation', name: DONATION_NAME, count: 1 }];
    req.naverPopupMode = true;
  }
  return req;
};

/** 결제 전에 막을 것: 금액 범위, PG 별 필수값 */
export const payRequestError = (req) => {
  if (!Number.isInteger(req.amount) || req.amount < 100 || req.amount > 1_000_000) return 'amount';
  if (pgBase(req.pg) === 'naverpay' && req.amount < 10) return 'amount';
  if (pgBase(req.pg) === 'html5_inicis' && !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(req.buyer_tel || '')) return 'tel';
  return null;
};

/** 모바일 복귀 주소의 쿼리를 결과로 바꾼다 (imp_success 또는 success) */
export const readRedirect = (search) => {
  const q = new URLSearchParams(search);
  const flag = q.get('imp_success') ?? q.get('success');
  return {
    ok: flag === 'true',
    impUid: q.get('imp_uid'),
    merchantUid: q.get('merchant_uid'),
    errorMsg: q.get('error_msg') || '',
  };
};
