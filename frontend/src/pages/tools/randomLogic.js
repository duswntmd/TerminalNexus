// 비밀번호·UUID 생성. crypto.getRandomValues만 쓰고, 나머지 연산 편향이 없게 거절 샘플링을 한다.
// 화면(DevToolPanels의 RandomTool)과 scripts/random-test.mjs가 함께 쓴다.

export const CHARSETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digit: '0123456789',
  symbol: '!@#$%^&*()-_=+[]{};:,.?/~',
};
const AMBIGUOUS = /[Il1O0o|`'"]/g;

const rng = () => globalThis.crypto;

/** 0 이상 n 미만의 고른 정수 (거절 샘플링) */
export const randomInt = (n) => {
  if (!Number.isInteger(n) || n <= 0 || n > 2 ** 32) throw new RangeError('n');
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    rng().getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
};

export const buildPool = (sets, { noAmbiguous = false } = {}) => sets
  .map((k) => (noAmbiguous ? CHARSETS[k].replace(AMBIGUOUS, '') : CHARSETS[k]))
  .filter(Boolean);

/**
 * 비밀번호 하나. 고른 문자 종류마다 적어도 한 글자씩 넣고 섞는다.
 * @returns {string | null} 종류가 없거나 길이가 종류 수보다 짧으면 null
 */
export const makePassword = (length, sets, opts = {}) => {
  const pools = buildPool(sets, opts);
  if (!pools.length || length < pools.length || length > 256) return null;
  const all = pools.join('');
  const chars = pools.map((p) => p[randomInt(p.length)]);
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { // Fisher-Yates
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

/** 대략의 엔트로피(비트): 길이 × log2(문자 수) */
export const entropyBits = (length, sets, opts = {}) => {
  const size = buildPool(sets, opts).join('').length;
  return size ? Math.floor(length * Math.log2(size)) : 0;
};

export const strengthOf = (bits) => (bits >= 100 ? 'very_strong' : bits >= 75 ? 'strong' : bits >= 50 ? 'fair' : 'weak');

/** RFC 9562 UUID v4 */
export const makeUuid = () => {
  if (typeof rng().randomUUID === 'function') return rng().randomUUID();
  const b = new Uint8Array(16);
  rng().getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

/** 16진 문자열 (API 키, 세션 비밀값 등) */
export const makeHex = (bytes) => {
  const b = new Uint8Array(bytes);
  rng().getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
};
