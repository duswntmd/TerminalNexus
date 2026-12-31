// 붙여 넣은 글에서 아는 오류 문구 찾기. 브라우저 안에서만 돌고 아무 데도 보내지 않는다.
import { ERRORS } from './errors.js';

const MAX_LINES = 3000; // 아주 긴 로그는 끝부분만 (최근 오류가 아래에 있다)
const MAX_LEN = 2000;

export const splitLog = (text) => {
  const all = String(text || '').split(/\r?\n/);
  const from = Math.max(0, all.length - MAX_LINES);
  return { from, lines: all.slice(from).map((l) => l.slice(0, MAX_LEN)) };
};

/** 한 줄에 맞는 항목들. 더 좁은 항목이 맞으면 넓은 항목(over)은 뺀다 */
export const matchLine = (line) => {
  const hit = ERRORS.filter((e) => e.re.some((r) => r.test(line)));
  const drop = new Set(hit.flatMap((e) => e.over || []));
  return hit.filter((e) => !drop.has(e.slug));
};

/** [{ e, line, no, count }] 처음 나온 순서. 로그에서는 먼저 난 오류가 원인일 때가 많다 */
export const matchLog = (text) => {
  const { from, lines } = splitLog(text);
  const found = new Map();
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    for (const e of matchLine(line)) {
      const f = found.get(e.slug);
      if (f) f.count++; else found.set(e.slug, { e, line: line.trim(), no: from + i + 1, count: 1 });
    }
  });
  return [...found.values()];
};

const norm = (s) => String(s || '').toLowerCase().normalize('NFC');
const words = (s) => norm(s).split(/[^a-z0-9가-힣/]+/).filter((w) => w.length > 1);

/** 규칙에 안 맞을 때 낱말로 찾기: 짧게 치거나(전부 들어 있음), 문구가 조금 다를 때(대표 문구 낱말의 60% 이상) */
export const similarErrors = (text, limit = 8) => {
  const q = String(text || '').trim();
  const ws = [...new Set(words(q.slice(0, MAX_LEN)))];
  if (!ws.length) return [];
  const all = ERRORS.filter((e) => {
    const hay = norm([e.slug, e.msg, e.ko, ...e.sample, ...e.causes.flat()].join(' '));
    return ws.every((w) => hay.includes(w));
  });
  if (all.length) {
    const score = (e) => ws.filter((w) => norm(`${e.msg} ${e.ko}`).includes(w)).length;
    return all.sort((a, b) => score(b) - score(a)).slice(0, limit);
  }
  const have = new Set(ws);
  return ERRORS.map((e) => { const m = [...new Set(words(e.msg))]; return [m.filter((w) => have.has(w)).length / m.length, e]; })
    .filter(([s]) => s >= 0.6).sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, e]) => e);
};
