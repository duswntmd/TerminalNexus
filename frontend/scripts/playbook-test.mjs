// 실무 절차서(src/content/playbooks.js) 형식 검사
// 실행: node scripts/playbook-test.mjs
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { PLAYBOOKS, PLAYBOOK_AREAS } from '../src/content/playbooks.js';
import { ARTICLES } from '../src/content/articles.js';
import { TOOL_IDS } from '../src/content/searchIndex.js';

let pass = 0;
let fail = 0;
const check = (ok, label) => {
  if (ok) pass++;
  else { fail++; console.log('실패:', label); }
};

const ko = JSON.parse(readFileSync(new URL('../src/locales/ko.json', import.meta.url), 'utf8'));
const PRIVATE_IP = /\b(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)\b/;
const nonEmpty = (s) => typeof s === 'string' && s.trim().length > 0;
const items = (list) => Array.isArray(list) && list.length > 0 && list.every((x) => nonEmpty(x.text) && (x.code == null || nonEmpty(x.code)));

check(new Set(PLAYBOOKS.map((p) => p.slug)).size === PLAYBOOKS.length, 'slug 중복 없음');
for (const p of PLAYBOOKS) {
  const id = p.slug;
  check(/^[a-z0-9-]+$/.test(id), `${id}: slug 형식`);
  check(nonEmpty(p.title) && p.desc?.length >= 40, `${id}: 제목·설명(40자 이상)`);
  check(/^\d{4}-\d{2}-\d{2}$/.test(p.date), `${id}: 날짜 형식`);
  check(PLAYBOOK_AREAS.includes(p.area) && ko.playbook.areas[p.area], `${id}: 분야 ${p.area}`);
  check(['low', 'mid', 'high'].includes(p.risk), `${id}: 위험도`);
  check(Number.isInteger(p.minutes) && p.minutes > 0 && p.minutes <= 240, `${id}: 소요 시간`);
  check(nonEmpty(p.env), `${id}: 환경`);
  check(p.when?.length > 0 && p.when.every(nonEmpty), `${id}: 이럴 때`);
  check(items(p.before), `${id}: 사전 점검`);
  check(p.steps?.length >= 3, `${id}: 단계 3개 이상`);
  for (const s of p.steps || []) check(nonEmpty(s.title) && nonEmpty(s.why) && nonEmpty(s.code), `${id}: 단계 "${s.title}"에 제목·이유·명령`);
  check(new Set((p.steps || []).map((s) => s.title)).size === p.steps.length, `${id}: 단계 제목 중복 없음`);
  check(items(p.verify), `${id}: 확인`);
  check(items(p.rollback), `${id}: 되돌리기`);
  check(p.pitfalls?.length >= 2 && p.pitfalls.every(nonEmpty), `${id}: 자주 막히는 곳 2개 이상`);
  for (const s of p.related?.learn || []) check(ARTICLES.some((a) => a.slug === s), `${id}: 관련 글 ${s} 있음`);
  for (const t of p.related?.tools || []) check(TOOL_IDS.includes(t), `${id}: 관련 도구 ${t} 있음`);
  const all = JSON.stringify(p);
  check(!PRIVATE_IP.test(all), `${id}: 내부 IP 없음`);
  check(!/tnhub\.kr/.test(all), `${id}: 실제 운영 주소 대신 example.com`);
  // 위험한 명령은 되돌리기·경고 없이 쓰지 않는다
  check(!/rm -rf \/(\s|$)/.test(all), `${id}: rm -rf / 없음`);
  // 포맷·디스크 덮어쓰기는 위험도 high 절차서에서만
  check(p.risk === 'high' || !/mkfs|dd if=/.test(all), `${id}: 파괴적인 명령은 high 에서만`);
  check(p.source == null || p.source === 'field', `${id}: source 값`);
  const heredocs = (all.match(/<<\\?'EOF\\?'/g) || []).length;
  const ends = (all.match(/\\nEOF(\\n|")/g) || []).length;
  check(heredocs === ends, `${id}: heredoc 시작(${heredocs})과 끝(${ends}) 짝`);
}

console.log(`\n절차서 ${PLAYBOOKS.length}편: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
