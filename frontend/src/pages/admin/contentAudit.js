// 콘텐츠 점검(관리자 콘텐츠 탭, content-test 가 같이 씀): 끊긴 연결, 오래 안 고친 글, 최근 추가
import { ARTICLES } from '../../content/articles.js';
import { PLAYBOOKS } from '../../content/playbooks.js';
import { DRILLS } from '../../content/drills.js';
import { TOOL_IDS } from '../../content/searchIndex.js';
import { PATHS } from '../../content/paths.js';

export const STALE_DAYS = 180;

const daysSince = (d) => Math.floor((Date.now() - new Date(`${d}T00:00:00`).getTime()) / 86400000);

export const auditContent = () => {
  const art = new Set(ARTICLES.map((a) => a.slug));
  const pb = new Set(PLAYBOOKS.map((p) => p.slug));
  const tools = new Set(TOOL_IDS);
  const issues = [];
  const add = (path, title, what) => issues.push({ path, title, what });
  for (const p of PLAYBOOKS) {
    const path = `/playbook/${p.slug}`;
    (p.related?.learn || []).filter((s) => !art.has(s)).forEach((s) => add(path, p.title, `없는 글 연결: ${s}`));
    (p.related?.tools || []).filter((s) => !tools.has(s)).forEach((s) => add(path, p.title, `없는 도구 연결: ${s}`));
    if (!(p.related?.learn || []).length && !(p.related?.tools || []).length && !DRILLS.some((d) => d.related?.playbook === p.slug)) add(path, p.title, '관련 글·도구·연습 없음 (다음 읽을거리가 끊김)');
  }
  for (const d of DRILLS) {
    const path = `/drill/${d.slug}`;
    if (d.related?.playbook && !pb.has(d.related.playbook)) add(path, d.title, `없는 절차서 연결: ${d.related.playbook}`);
    (d.related?.learn || []).filter((s) => !art.has(s)).forEach((s) => add(path, d.title, `없는 글 연결: ${s}`));
  }
  const drs = new Set(DRILLS.map((d) => d.slug));
  const has = { learn: art, playbook: pb, drill: drs };
  for (const p of PATHS) for (const [k, s] of p.steps) if (!has[k]?.has(s)) add(`/paths#${p.slug}`, p.title, `없는 ${k} 연결: ${s}`);
  const all = [
    ...ARTICLES.map((a) => ({ kind: '글', path: `/learn/${a.slug}`, title: a.title, date: a.date, updated: a.updated })),
    ...PLAYBOOKS.map((p) => ({ kind: '절차서', path: `/playbook/${p.slug}`, title: p.title, date: p.date, updated: p.updated })),
    ...DRILLS.map((d) => ({ kind: '연습', path: `/drill/${d.slug}`, title: d.title, date: d.date, updated: d.updated })),
  ].filter((x) => x.date);
  const stale = all.filter((x) => daysSince(x.updated || x.date) > STALE_DAYS).sort((a, b) => (a.updated || a.date).localeCompare(b.updated || b.date));
  const recent = [...all].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  return { issues, stale, recent };
};

