// 결제 요청값 시험: node scripts/donate-pay-test.mjs
import { buildPayRequest, payRequestError, pgBase, readRedirect } from '../src/lib/payParams.js';

let pass = 0; let fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.error('실패:', name); } };
const base = { merchantUid: 'donation_1_1', amount: 5000, buyerName: '홍길동', buyerEmail: 'a@example.com', origin: 'https://example.com' };

ok(pgBase('html5_inicis.INIpayTest') === 'html5_inicis', 'PG 이름 분리');
const k = buildPayRequest({ ...base, pgSpec: 'kakaopay' });
ok(k.pg === 'kakaopay' && k.pay_method === 'card' && k.amount === 5000, '카카오페이');
ok(k.m_redirect_url === 'https://example.com/donation/complete', '모바일 복귀 주소');
const t = buildPayRequest({ ...base, pgSpec: 'tosspay' });
ok(t.pay_method === 'card' && !t.naverProducts, '토스페이 card');
const n = buildPayRequest({ ...base, pgSpec: 'naverpay' });
ok(Array.isArray(n.naverProducts) && n.naverProducts[0].count === 1 && n.naverProducts[0].name === n.name, '네이버페이 상품 정보');
const i = buildPayRequest({ ...base, pgSpec: 'html5_inicis.INIpayTest', buyerTel: '010-1234-5678' });
ok(i.pg === 'html5_inicis.INIpayTest' && i.buyer_tel === '010-1234-5678' && i.pay_method === 'card', '이니시스 상점아이디·전화');

ok(payRequestError(i) === null, '이니시스 정상');
ok(payRequestError(buildPayRequest({ ...base, pgSpec: 'html5_inicis' })) === 'tel', '이니시스 전화 없음');
ok(payRequestError(buildPayRequest({ ...base, pgSpec: 'html5_inicis', buyerTel: '12345' })) === 'tel', '이니시스 전화 형식');
ok(payRequestError({ ...k, amount: 50 }) === 'amount', '100원 미만');
ok(payRequestError({ ...k, amount: 2_000_000 }) === 'amount', '100만원 초과');
ok(payRequestError(k) === null, '카카오페이 정상');

const r = readRedirect('?imp_uid=imp_1&merchant_uid=donation_1_1&imp_success=true');
ok(r.ok && r.impUid === 'imp_1' && r.merchantUid === 'donation_1_1', '모바일 복귀 성공');
const r2 = readRedirect('?merchant_uid=donation_1_1&imp_success=false&error_msg=%EC%B7%A8%EC%86%8C');
ok(!r2.ok && r2.errorMsg === '취소', '모바일 복귀 실패');
ok(readRedirect('?success=true&merchant_uid=x').ok, 'success 파라미터도 인정');

console.log(`donate-pay-test: 통과 ${pass}, 실패 ${fail}`);
if (fail) process.exit(1);
