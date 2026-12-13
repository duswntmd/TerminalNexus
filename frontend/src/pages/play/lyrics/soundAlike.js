// 한글 정답과 발음이 비슷한 오답 후보 만들기 (관리자 화면의 "헷갈리는 오답 추천")
// 한 음절의 받침·모음·첫소리를 소리가 비슷한 것으로 바꾼다. 예: 아침 → 아친, 아칩, 어침, 아찜

const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

// 서로 헷갈리기 쉬운 소리 묶음
const CHO_SIM = [['ㄱ', 'ㅋ', 'ㄲ'], ['ㄷ', 'ㅌ', 'ㄸ'], ['ㅂ', 'ㅍ', 'ㅃ'], ['ㅈ', 'ㅊ', 'ㅉ'], ['ㅅ', 'ㅆ'], ['ㄴ', 'ㄹ', 'ㅁ'], ['ㅇ', 'ㅎ']];
const JUNG_SIM = [['ㅐ', 'ㅔ'], ['ㅒ', 'ㅖ'], ['ㅓ', 'ㅗ', 'ㅏ'], ['ㅜ', 'ㅡ', 'ㅗ'], ['ㅕ', 'ㅛ', 'ㅑ'], ['ㅚ', 'ㅙ', 'ㅞ', 'ㅟ'], ['ㅘ', 'ㅝ'], ['ㅢ', 'ㅣ']];
const JONG_SIM = [['', 'ㄴ', 'ㅇ', 'ㅁ'], ['ㄱ', 'ㄷ', 'ㅂ', 'ㅅ'], ['ㄹ', '']];

const BASE = 0xac00;
const isHangul = (c) => c >= '가' && c <= '힣';

const split = (c) => {
  const n = c.charCodeAt(0) - BASE;
  return [Math.floor(n / 588), Math.floor((n % 588) / 28), n % 28];
};
const join = (cho, jung, jong) => String.fromCharCode(BASE + cho * 588 + jung * 28 + jong);

const alts = (groups, list, idx) => {
  const v = list[idx];
  const g = groups.find((x) => x.includes(v));
  return g ? g.filter((x) => x !== v).map((x) => list.indexOf(x)) : [];
};

/** 정답에서 소리가 비슷한 후보를 모두 만든다 (정답 자신은 빼고, 중복 없이) */
export function soundAlikeCandidates(answer) {
  const chars = [...(answer || '')];
  const out = new Set();
  chars.forEach((c, i) => {
    if (!isHangul(c)) return;
    const [cho, jung, jong] = split(c);
    const variants = [
      ...alts(JONG_SIM, JONG, jong).map((j) => join(cho, jung, j)),
      ...alts(JUNG_SIM, JUNG, jung).map((v) => join(cho, v, jong)),
      ...alts(CHO_SIM, CHO, cho).map((v) => join(v, jung, jong)),
    ];
    for (const v of variants) {
      const word = chars.map((x, k) => (k === i ? v : x)).join('');
      if (word !== answer) out.add(word);
    }
  });
  return [...out];
}

/** 후보 중 n개를 고른다. 같은 음절만 바꾼 것끼리 몰리지 않게 섞는다 */
export function pickSoundAlike(answer, n = 4, rand = Math.random) {
  const all = soundAlikeCandidates(answer);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, n);
}
