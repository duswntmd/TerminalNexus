// 학습 글 형식과 사이트 검색을 확인한다.
// 실행: node scripts/content-test.mjs
import { PATHS, pathsWith } from '../src/content/paths.js';
import fs from 'fs';
import { auditContent } from '../src/pages/admin/contentAudit.js';
import { ARTICLES, ARTICLE_CATS } from '../src/content/articles.js';
import { buildIndex, search, terms, highlight, snippet, TOOL_IDS } from '../src/content/searchIndex.js';

const ko = JSON.parse(fs.readFileSync(new URL('../src/locales/ko.json', import.meta.url), 'utf8'));
const t = (key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ko) ?? key;

let pass = 0;
let fail = 0;
const check = (ok, label) => {
  if (ok) pass++;
  else { fail++; console.log('실패:', label); }
};

// ── 글 형식
// 오류 → 실전 연결표: 오류 slug 와 상황 제목이 맞는지
{
  const { INCIDENT_BY_ERROR } = await import('../src/content/incidentErrors.js');
  const { INCIDENT_TITLES } = await import('../src/lib/rocky/incident.js');
  const { ERRORS: ERRS } = await import('../src/content/errors.js');
  for (const [slug, [k, title]] of Object.entries(INCIDENT_BY_ERROR)) {
    check(ERRS.some((x) => x.slug === slug), `실전 연결 오류 slug: ${slug}`);
    check(INCIDENT_TITLES[k] === title, `실전 연결 제목: ${slug} → ${k}`);
  }
}
const slugs = new Set();
for (const a of ARTICLES) {
  check(/^[a-z0-9-]+$/.test(a.slug), `slug 형식: ${a.slug}`);
  check(!slugs.has(a.slug), `slug 중복: ${a.slug}`);
  slugs.add(a.slug);
  check(a.title && a.desc && /^\d{4}-\d{2}-\d{2}$/.test(a.date), `제목·설명·날짜: ${a.slug}`);
  check(ARTICLE_CATS.includes(a.cat), `분류: ${a.slug}`);
  check(!a.tool || TOOL_IDS.includes(a.tool), `도구 이름: ${a.slug} → ${a.tool}`);
  check(a.body.every((b) => ['h', 'p', 'code', 'list'].some((k) => k in b) || (typeof b.q === 'string' && typeof b.a === 'string' && b.a.length > 20)), `본문 블록 형식: ${a.slug}`);
  const text = a.body.map((b) => b.h || b.p || b.code || (b.q ? b.q + b.a : '') || (b.list || []).join(' ')).join('');
  if (a.updated) check(/^\d{4}-\d{2}-\d{2}$/.test(a.updated) && a.updated >= a.date, `수정일 형식·순서: ${a.slug}`);
  if (a.cat === 'ops' || a.date >= '2026-12-13') check(text.length >= 1500, `긴 글 분량 1500자 이상: ${a.slug} (${text.length}자)`);
  // 공개 글에 내부 주소를 쓰지 않는다 (127.0.0.1, 예시 도메인은 허용)
  if (a.cat === 'ops') check(!/\b(10\.\d+\.\d+\.\d+|192\.168\.(?!0\.)\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)\b/.test(text), `내부 IP 없음: ${a.slug}`);
  check(!/tnhub\.kr\/api/.test(text), `운영 API 주소 직접 노출 없음: ${a.slug}`);
}
check(ARTICLES.filter((a) => a.cat === 'ops').length >= 10, '운영기 글 10편 이상');

// ── 검색
const index = buildIndex(t);
check(index.every((i) => i.title && !i.title.startsWith('nav.') && !i.title.startsWith('tools.')), '모든 항목에 제목 번역이 있음');
check(new Set(index.map((i) => i.path)).size === index.length, '검색 항목 주소 중복 없음');

const top = (q) => search(index, q)[0]?.path;
check(!search(index, '섯다 족보').some((r) => r.path.startsWith('/rules/seotda')), '숨긴 섯다 족보 글은 사이트 검색에 안 나옴');
check(Boolean(top('체스')), '"체스" 검색 결과 있음');
check(top('서브넷') === '/tools/subnet' || top('서브넷') === '/learn/subnet-mask-basics', `"서브넷" 첫 결과 (${top('서브넷')})`);
check(search(index, 'swap').some((r) => r.path === '/learn/jenkins-fork-failed-swap'), '"swap"으로 운영기 글을 찾음');
check(search(index, 'NGINX').length >= 3, '대소문자 무시');
check(search(index, 'mysqldump 복원').some((r) => r.path === '/learn/mysql-backup-cron'), '여러 낱말 모두 포함');
check(search(index, 'mysqldump 체커').length === 0, '한 낱말이라도 없으면 제외');
check(search(index, '   ').length === 0, '빈 검색어는 결과 없음');
check(search(index, '(').length >= 0 && highlight('a(b', ['(']).some((p) => p.hit), '정규식 특수문자 안전');
check(terms('a b c d e f g h i j').length === 8, '낱말은 8개까지');

const sn = snippet(index.find((i) => i.path === '/learn/mysql-backup-cron'), ['pipefail']);
check(sn.toLowerCase().includes('pipefail') && sn.length <= 95, `요약에 찾은 낱말 포함 (${sn})`);
const hl = highlight('Nginx와 nginx', ['nginx']);
check(hl.filter((p) => p.hit).length === 2, '강조 표시는 대소문자 무시');

// 절차서·연습이 가리키는 글·도구·절차서가 모두 있어야 한다 (관리자 콘텐츠 탭과 같은 검사)
for (const p of PATHS) p.steps.forEach(([k, s], i) => {
  const hit = pathsWith(k, s).find((x) => x.path === p);
  check(hit?.index === i && hit.next === (p.steps[i + 1] || null), `경로 다음 단계: ${p.slug} ${i + 1}`);
});
check(pathsWith('learn', '없는-글').length === 0, '경로에 없는 글은 다음 단계 없음');
const broken = auditContent().issues.filter((x) => x.what.startsWith('없는'));
check(broken.length === 0, `끊긴 연결 없음 ${broken.map((x) => x.path + ' ' + x.what).join(', ')}`);
console.log(`글 ${ARTICLES.length}편 (운영기 ${ARTICLES.filter((a) => a.cat === 'ops').length}), 검색 항목 ${index.length}개`);
console.log(`통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
