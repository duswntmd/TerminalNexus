// 주식 차트에 넣는 봉 정리: node scripts/stockchart-test.mjs
import process from 'node:process';
import { ascending } from '../src/pages/play/stock/candles.js';

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) pass += 1; else { fail += 1; console.error('실패:', name); } };
const c = (time, open, high, low, close, volume) => ({ time, open, high, low, close, volume });

const src = [c(60, 10, 12, 9, 11, 5), c(60, 11, 15, 8, 14, 7), c(120, 14, 14, 13, 13, 1)];
const out = ascending(src);
ok(out.length === 2, '같은 시각은 하나로');
ok(JSON.stringify(out[0]) === JSON.stringify(c(60, 10, 15, 8, 14, 12)), '시가는 앞, 종가는 뒤, 고가·저가·거래량 합침');
ok(src.length === 3 && src[0].high === 12, '받은 값은 바꾸지 않음');
ok(ascending([c(180, 1, 1, 1, 1, 1), c(60, 1, 1, 1, 1, 1)]).map((x) => x.time).join() === '60,180', '거꾸로 와도 차례대로');
ok(ascending([]).length === 0, '빈 목록');

console.log(`stockchart-test: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
