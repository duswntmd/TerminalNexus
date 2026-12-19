// 두 텍스트의 줄 단위 비교 (LCS). 바뀐 줄 쌍은 단어 단위로 한 번 더 비교한다.
// 화면(ToolPanels의 DiffTool)과 scripts/diff-test.mjs가 함께 쓴다.

export const MAX_DIFF_LINES = 5000;
const MAX_CELLS = 4_000_000; // 공통 앞뒤를 뺀 나머지의 줄 수 곱 한도 (메모리 약 16MB)

const splitLines = (text) => {
  if (text === '') return [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop(); // 끝 줄바꿈은 줄로 치지 않는다
  return lines;
};

/** 같은 것끼리 맞춘 LCS 경로를 [i, j] 쌍 목록으로. eq(i, j)가 같으면 true */
const lcsPairs = (n, m, eq) => {
  const w = m + 1;
  const dp = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = eq(i, j) ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const pairs = [];
  let i = 0; let j = 0;
  while (i < n && j < m) {
    if (eq(i, j)) { pairs.push([i, j]); i++; j++; }
    else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++;
    else j++;
  }
  return pairs;
};

/**
 * 줄 비교.
 * @returns {{ rows: {type:'same'|'del'|'add', a?:number, b?:number, text:string, words?:{t:string, c:boolean}[]}[],
 *            added:number, removed:number, same:number } | { error: 'too_many' }}
 */
export const diffLines = (left, right, { ignoreSpace = false, ignoreCase = false } = {}) => {
  const A = splitLines(left);
  const B = splitLines(right);
  if (A.length > MAX_DIFF_LINES || B.length > MAX_DIFF_LINES) return { error: 'too_many' };
  const norm = (s) => {
    let x = ignoreSpace ? s.replace(/\s+/g, ' ').trim() : s;
    if (ignoreCase) x = x.toLowerCase();
    return x;
  };
  const NA = A.map(norm); const NB = B.map(norm);

  // 공통 앞뒤는 표를 만들지 않고 바로 같은 줄로
  let pre = 0;
  while (pre < NA.length && pre < NB.length && NA[pre] === NB[pre]) pre++;
  let suf = 0;
  while (suf < NA.length - pre && suf < NB.length - pre && NA[NA.length - 1 - suf] === NB[NB.length - 1 - suf]) suf++;
  const n = NA.length - pre - suf; const m = NB.length - pre - suf;
  if (n * m > MAX_CELLS) return { error: 'too_many' };

  const mid = lcsPairs(n, m, (i, j) => NA[pre + i] === NB[pre + j]).map(([i, j]) => [pre + i, pre + j]);
  const anchors = [];
  for (let k = 0; k < pre; k++) anchors.push([k, k]);
  anchors.push(...mid);
  for (let k = suf; k > 0; k--) anchors.push([A.length - k, B.length - k]);

  const rows = [];
  let i = 0; let j = 0;
  const flush = (toI, toJ) => {
    const dels = []; const adds = [];
    while (i < toI) dels.push({ type: 'del', a: i + 1, text: A[i++] });
    while (j < toJ) adds.push({ type: 'add', b: j + 1, text: B[j++] });
    // 바뀐 줄 쌍: 같은 순서끼리 단어 비교
    for (let k = 0; k < Math.min(dels.length, adds.length); k++) {
      const [dw, aw] = wordDiff(dels[k].text, adds[k].text);
      dels[k].words = dw; adds[k].words = aw;
    }
    rows.push(...dels, ...adds);
  };
  for (const [ai, bj] of anchors) {
    flush(ai, bj);
    rows.push({ type: 'same', a: ai + 1, b: bj + 1, text: A[ai] });
    i = ai + 1; j = bj + 1;
  }
  flush(A.length, B.length);

  let added = 0; let removed = 0; let same = 0;
  for (const r of rows) { if (r.type === 'add') added++; else if (r.type === 'del') removed++; else same++; }
  return { rows, added, removed, same };
};

/** 두 줄을 단어(공백 포함 토큰)로 나눠 바뀐 부분 표시. c=true면 바뀐 조각 */
export const wordDiff = (a, b) => {
  const ta = a.match(/\s+|[^\s]+/g) || [];
  const tb = b.match(/\s+|[^\s]+/g) || [];
  if (ta.length * tb.length > 40_000) return [[{ t: a, c: true }], [{ t: b, c: true }]];
  const pairs = lcsPairs(ta.length, tb.length, (i, j) => ta[i] === tb[j]);
  const mark = (tokens, idxSet) => {
    const out = [];
    tokens.forEach((t, k) => {
      const c = !idxSet.has(k);
      const last = out[out.length - 1];
      if (last && last.c === c) last.t += t; else out.push({ t, c });
    });
    return out;
  };
  return [mark(ta, new Set(pairs.map((p) => p[0]))), mark(tb, new Set(pairs.map((p) => p[1])))];
};

/** git diff 비슷한 unified 형식 (앞뒤 문맥 ctx줄) */
export const toUnified = (rows, ctx = 3) => {
  const changed = rows.map((r) => r.type !== 'same');
  const keep = rows.map((_, k) => {
    for (let d = -ctx; d <= ctx; d++) if (changed[k + d]) return true;
    return false;
  });
  const out = ['--- a', '+++ b'];
  let k = 0;
  while (k < rows.length) {
    if (!keep[k]) { k++; continue; }
    const start = k;
    while (k < rows.length && keep[k]) k++;
    const hunk = rows.slice(start, k);
    const aLines = hunk.filter((r) => r.type !== 'add');
    const bLines = hunk.filter((r) => r.type !== 'del');
    const aStart = aLines[0]?.a ?? (rows.slice(0, start).filter((r) => r.type !== 'add').length);
    const bStart = bLines[0]?.b ?? (rows.slice(0, start).filter((r) => r.type !== 'del').length);
    out.push(`@@ -${aStart},${aLines.length} +${bStart},${bLines.length} @@`);
    for (const r of hunk) out.push(`${r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' '}${r.text}`);
  }
  return out.length > 2 ? out.join('\n') : '';
};
