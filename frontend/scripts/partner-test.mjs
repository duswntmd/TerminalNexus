// 제휴 목록 형식과 기간·자리 규칙을 확인한다.
// 실행: node scripts/partner-test.mjs
import { PARTNERS, PARTNER_SLOTS, activePartners, pickPartner } from '../src/content/partners.js';

let pass = 0;
let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
check(new Set(PARTNERS.map((p) => p.id)).size === PARTNERS.length, 'id 중복 없음');
for (const p of PARTNERS) {
  check(/^https:\/\//.test(p.url), `https 주소: ${p.id}`);
  check(DAY.test(p.from) && DAY.test(p.until) && p.from <= p.until, `기간: ${p.id}`);
  check(p.slots.length > 0 && p.slots.every((s) => PARTNER_SLOTS.includes(s)), `자리 이름: ${p.id}`);
  check(['ko', 'en'].every((l) => p[l]?.name && p[l]?.text), `한국어·영어 문구: ${p.id}`);
}

const mk = (id, slots) => ({ id, slots, from: '2027-01-10', until: '2027-01-20' });
const list = [mk('a', ['learn']), mk('b', ['learn', 'home'])];
const at = (s) => Date.parse(s);
const ids = (slot, now) => activePartners(slot, now, list).map((p) => p.id).join();
check(ids('learn', at('2027-01-09T23:59:59+09:00')) === '', '시작 전에는 안 나옴');
check(ids('learn', at('2027-01-10T00:00:00+09:00')) === 'a,b', '시작일 0시부터');
check(ids('learn', at('2027-01-20T23:59:59+09:00')) === 'a,b', '마지막 날 끝까지');
check(ids('learn', at('2027-01-21T00:00:00+09:00')) === '', '끝난 뒤에는 안 나옴');
const mid = at('2027-01-15T12:00:00+09:00');
check(ids('home', mid) === 'b' && ids('tools', mid) === '', '정한 자리에만');
check(pickPartner('learn', mid, 0, list).id === 'a' && pickPartner('learn', mid, 0.999, list).id === 'b', '여럿이면 돌아가며');
check(pickPartner('tools', mid, 0.5, list) === null, '없으면 null');

console.log(`partner-test: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
