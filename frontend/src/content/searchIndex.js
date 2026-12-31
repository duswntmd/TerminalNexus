// 사이트 안 검색. 서버 없이 화면에서만 동작한다 (메뉴, 도구, 학습 글, 절차서, 규칙 글).
// t: i18next의 t 함수 (시험에서는 ko.json으로 만든 함수를 넘긴다).
import { ALL_NAV, isHiddenPath } from '../nav.js';
import { ARTICLES } from './articles.js';
import { RULE_GUIDES } from './rules.js';
import { PLAYBOOKS } from './playbooks.js';
import { DRILLS } from './drills.js';
import { COMMANDS } from './commands.js';
import { ERRORS } from './errors.js';

export const TOOL_IDS = ['json', 'yaml', 'encode', 'jwt', 'timestamp', 'regex', 'hash', 'diff', 'random', 'subnet', 'ports', 'http', 'logs', 'raid', 'cron', 'chmod', 'nginx', 'systemd', 'sshd', 'fstab', 'logrotate', 'avc', 'compose', 'transfer'];

const blockText = (b) => {
  if (b.h) return b.h;
  if (b.p) return b.p;
  if (b.code) return b.code;
  if (b.list) return b.list.join(' ');
  if (b.table) return [...b.table.head, ...b.table.rows.flat()].join(' ');
  if (b.omok) return b.omok.note || '';
  return '';
};

export const buildIndex = (t) => [
  ...ALL_NAV.filter((n) => !n.hidden).map((n) => ({
    type: 'menu', path: n.path, title: t(`nav.${n.key}.name`), desc: t(`nav.${n.key}.desc`), text: '',
  })),
  ...TOOL_IDS.map((id) => ({
    type: 'tool', path: `/tools/${id}`, title: t(`tools.${id}.name`), desc: t(`tools.${id}.desc`), text: '',
  })),
  ...ARTICLES.map((a) => ({
    type: 'article', path: `/learn/${a.slug}`, title: a.title, desc: a.desc, text: a.body.map(blockText).join('\n'),
  })),
  ...PLAYBOOKS.map((p) => ({
    type: 'playbook', path: `/playbook/${p.slug}`, title: p.title, desc: p.desc,
    text: [...p.when, ...p.before.map((x) => x.text), ...p.steps.flatMap((s) => [s.title, s.why, s.code]), ...p.pitfalls].join('\n'),
  })),
  ...DRILLS.map((d) => ({
    type: 'drill', path: `/drill/${d.slug}`, title: d.title, desc: d.desc,
    text: d.steps.flatMap((s) => [s.cmd, s.desc, s.why || '']).join('\n'),
  })),
  ...COMMANDS.map((c) => ({
    type: 'command', path: `/commands/${c.name}`, title: c.name, desc: c.summary,
    text: [c.syntax, ...c.ex.flat(), c.tip].join('\n'),
  })),
  ...ERRORS.map((e) => ({
    type: 'error', path: `/errors/${e.slug}`, title: e.msg, desc: e.ko,
    text: [...e.sample, e.mean, ...e.causes.flat(), ...e.checks.flat(), ...e.fix.flat(), e.tip].join('\n'),
  })),
  ...RULE_GUIDES.filter((g) => !isHiddenPath(`/rules/${g.slug}`)).map((g) => ({
    type: 'rules', path: `/rules/${g.slug}`, title: g.title, desc: g.desc,
    text: [...g.body.map(blockText), ...(g.faq || []).flatMap((f) => [f.q, f.a])].join('\n'),
  })),
];

const norm = (s) => (s || '').toLowerCase().normalize('NFC');

export const terms = (q) => norm(q).split(/\s+/).map((w) => w.trim()).filter(Boolean).slice(0, 8);

// 모든 낱말이 제목·설명·본문 어딘가에 있어야 결과에 나온다. 제목 > 설명 > 본문 순으로 점수.
export const search = (index, q, limit = 40) => {
  const ws = terms(q);
  if (!ws.length) return [];
  const out = [];
  for (const item of index) {
    const title = norm(item.title);
    const desc = norm(item.desc);
    const text = norm(item.text);
    let score = 0;
    let ok = true;
    for (const w of ws) {
      const inTitle = title.includes(w);
      const inDesc = desc.includes(w);
      const inText = text.includes(w);
      if (!inTitle && !inDesc && !inText) { ok = false; break; }
      score += (inTitle ? 10 : 0) + (inDesc ? 4 : 0) + (inText ? 1 + Math.min(text.split(w).length - 2, 4) * 0.25 : 0);
    }
    if (!ok) continue;
    if (title === norm(q).trim()) score += 20;
    if (item.type === 'menu' || item.type === 'tool') score += 2;
    out.push({ ...item, score, snippet: snippet(item, ws) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
};

// 본문에서 첫 낱말이 처음 나오는 곳 앞뒤를 잘라 보여 준다
export const snippet = (item, ws, width = 90) => {
  const text = (item.text || '').replace(/\s+/g, ' ');
  const lower = norm(text);
  let at = -1;
  for (const w of ws) { at = lower.indexOf(w); if (at >= 0) break; }
  if (at < 0) return item.desc || '';
  const start = Math.max(0, at - Math.floor(width / 3));
  const end = Math.min(text.length, start + width);
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
};

// 강조 표시용: 문자열을 [{ s, hit }] 조각으로 나눈다
export const highlight = (s, ws) => {
  if (!ws.length || !s) return [{ s, hit: false }];
  const esc = ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${esc.join('|')})`, 'gi');
  return s.split(re).filter((p) => p !== '').map((p) => ({ s: p, hit: ws.includes(norm(p)) }));
};
