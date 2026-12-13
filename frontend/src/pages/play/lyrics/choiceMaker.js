// 헷갈리지만 "말이 되는" 오답 만들기 (관리자 화면의 오답 추천)
// 정답 [아침이] → 저녁이 · 새벽이 (뜻이 비슷한 실제 낱말, 조사는 받침에 맞게 고침)
//                → 아침은 · 아침도 (조사 바꾸기)
// 정답 [사랑을] → 사람을 (소리가 비슷한 실제 낱말)
// 받침만 바꾼 엉터리 말(아친, 아칩)은 다른 후보가 모자랄 때만 쓴다.
import { soundAlikeCandidates } from './soundAlike.js';

// 가사에 자주 나오고, 같은 자리에 바꿔 넣어도 문장이 되는 낱말 묶음
const GROUPS = [
  ['아침', '저녁', '새벽', '밤', '낮', '오후', '한낮', '밤새'],
  ['오늘', '내일', '어제', '지금', '오늘밤', '매일', '그날', '이 밤'],
  ['봄', '여름', '가을', '겨울'],
  ['비', '눈', '바람', '햇살', '햇빛', '별빛', '달빛', '구름', '노을', '안개', '소나기', '파도'],
  ['하늘', '바다', '구름', '별', '달', '꽃', '꽃잎', '무지개', '우주', '숲'],
  ['사랑', '눈물', '미소', '웃음', '슬픔', '기쁨', '행복', '그리움', '설렘', '추억', '기억', '이별', '약속', '고백', '꿈', '희망', '상처', '외로움', '마음', '진심'],
  ['너', '나', '우리', '그대', '당신', '너희', '그녀', '내 맘', '네 맘'],
  ['눈', '입술', '손', '손끝', '가슴', '어깨', '목소리', '얼굴', '눈빛', '품', '발걸음', '두 손', '숨결', '뒷모습'],
  ['거리', '골목', '길', '창문', '창가', '방', '집', '계단', '문', '우산', '버스', '정류장', '카페', '공원', '도시', '바닷가'],
  ['시간', '순간', '하루', '계절', '세상', '시절', '날들', '하루하루', '모든 날'],
  ['조금', '많이', '너무', '정말', '아직', '이제', '다시', '벌써', '계속', '늘', '자꾸', '여전히', '언제나', '영원히', '오래', '천천히', '가만히', '살며시', '몰래', '혼자', '함께', '같이', '멀리', '가까이', '조용히', '활짝'],
  ['사랑해', '좋아해', '미안해', '원해', '필요해', '기억해', '고마워', '보고 싶어', '그리워', '믿어'],
  ['안아', '잡아', '불러', '걸어', '달려', '날아', '웃어', '울어', '믿어', '알아', '잊어', '몰라', '떠나', '기다려', '들어 봐', '말해'],
  ['고마워', '그리워', '괜찮아', '아파', '슬퍼', '기뻐', '행복해', '무서워', '외로워', '미워', '설레', '두려워'],
  ['돌아와', '다가와', '들어와', '찾아와', '데려가', '날아가', '떠나가', '다가가', '돌아가'],
  ['작은', '큰', '따뜻한', '차가운', '푸른', '하얀', '붉은', '까만', '눈부신', '새하얀', '조그만', '아름다운', '예쁜', '소중한', '낯선', '익숙한', '어두운', '밝은', '깊은', '먼'],
  ['하나', '둘', '셋', '넷', '다섯', '한 번', '두 번', '처음', '마지막'],
  ['빨간', '파란', '노란', '하얀', '까만', '초록', '분홍', '보랏빛'],
];

const VOCAB = new Set(GROUPS.flat().concat([
  // 소리 비슷한 실제 낱말 찾기용 (묶음엔 없지만 자주 쓰는 말)
  '사람', '사랑', '바람', '마음', '마을', '아직', '아침', '하늘', '하루', '노래', '나래', '나무', '나비', '구름', '그림', '그늘', '그대', '그때',
  '눈물', '눈빛', '별빛', '달빛', '빛', '빗', '빚', '꿈', '꽃', '꼭', '곧', '손', '속', '솜', '말', '맘', '맛', '밤', '밥', '방', '발', '불', '물', '봄', '볼',
  '길', '김', '깃', '날', '낮', '낯', '달', '닻', '담', '문', '물', '뭄', '숨', '숲', '술', '섬', '선', '상처', '상자', '약속', '악수', '기억', '기적', '기차',
  '추억', '추위', '하나', '하늘', '하얀', '바다', '바닥', '거리', '거울', '가을', '가슴', '가사', '노을', '오늘', '어제', '이제', '아제', '내일', '내 일',
]));

// 받침 있을 때 / 없을 때 조사 (긴 것부터 맞춰 봄)
const PAIRS = [
  ['이라도', '라도'], ['이랑', '랑'], ['이야', '야'], ['이여', '여'], ['이나', '나'], ['으로', '로'],
  ['을', '를'], ['이', '가'], ['은', '는'], ['과', '와'], ['아', '야'],
];
const OTHER = ['에서', '에게', '한테', '처럼', '보다', '까지', '부터', '만큼', '마저', '조차', '같이', '하고', '의', '에', '도', '만', '께', '뿐'];
const PARTICLES = [...new Set([...PAIRS.flat(), ...OTHER, '에도', '에서도', '까지도', '만은', '으로도', '로도'])].sort((a, b) => b.length - a.length);

// 같은 자리에 바꿔 넣을 수 있는 조사 묶음 (받침 맞춤은 fixParticle이 함)
const PARTICLE_SWAP = [
  ['을', '은', '도', '만', '이'],
  ['이', '은', '도', '만', '을'],
  ['은', '이', '도', '만', '을'],
  ['에', '에서', '으로', '까지', '처럼'],
  ['에서', '에', '으로', '까지', '처럼'],
  ['으로', '에', '에서', '처럼', '까지'],
  ['과', '이랑', '하고', '처럼', '보다'],
  ['처럼', '보다', '만큼', '같이', '까지'],
  ['도', '은', '만', '이', '을'],
  ['만', '은', '도', '이', '을'],
];

// "~해" 꼴 어미 바꾸기 (사랑해 → 사랑했어, 사랑할게)
const HAE_ENDINGS = ['해', '했어', '할게', '하자', '하네', '했지', '할래', '하니', '해요', '했던', '하던', '하는', '할'];

const BASE = 0xac00;
const isHangul = (c) => c >= '가' && c <= '힣';
const jongOf = (c) => (isHangul(c) ? (c.charCodeAt(0) - BASE) % 28 : 0);

/** 앞 낱말 받침에 맞춰 조사를 고친다 (을/를, 이/가, 으로/로 …) */
export function fixParticle(stem, particle) {
  if (!particle) return particle;
  const last = stem[stem.length - 1];
  const jong = jongOf(last);
  for (const [withB, noB] of PAIRS) {
    let rest = null;
    if (particle.startsWith(withB)) rest = particle.slice(withB.length);
    else if (particle.startsWith(noB)) rest = particle.slice(noB.length);
    if (rest === null) continue;
    let pick = jong ? withB : noB;
    if (withB === '으로' && jong === 8) pick = '로'; // ㄹ 받침은 '로'
    return pick + rest;
  }
  return particle;
}

/** 어절 = 낱말 + 조사 로 나눈다. 모르는 말이면 stem만 */
function analyze(word) {
  if (VOCAB.has(word)) return { stem: word, particle: '' };
  for (const p of PARTICLES) {
    if (word.length > p.length && word.endsWith(p)) {
      const stem = word.slice(0, -p.length);
      if (VOCAB.has(stem)) return { stem, particle: word.slice(-p.length) };
    }
  }
  return { stem: word, particle: '', unknown: true };
}

const baseParticle = (p) => {
  for (const [a, b] of PAIRS) if (p === a || p === b) return a;
  return p;
};

/** 정답에서 종류별 오답 후보를 만든다 */
export function wrongCandidates(answer) {
  const text = (answer || '').trim();
  const words = text.split(/\s+/).filter(Boolean);
  const out = { meaning: [], sound: [], grammar: [], soundOnly: [] };
  if (!text) return out;
  const seen = new Set([text]);
  const add = (kind, i, replacement) => {
    const s = words.map((w, k) => (k === i ? replacement : w)).join(' ');
    if (!seen.has(s)) { seen.add(s); out[kind].push(s); }
  };
  // 두 어절 낱말(보고 싶어, 한 번)도 통째로 바꿀 수 있게
  const phraseHit = GROUPS.find((g) => g.includes(text));
  if (phraseHit) phraseHit.filter((x) => x !== text).forEach((x) => { if (!seen.has(x)) { seen.add(x); out.meaning.push(x); } });

  words.forEach((w, i) => {
    const { stem, particle, unknown } = analyze(w);
    if (!unknown) {
      // 뜻 비슷한 실제 낱말
      GROUPS.filter((g) => g.includes(stem)).flat().forEach((alt) => {
        if (alt !== stem) add('meaning', i, alt + fixParticle(alt, particle));
      });
      // 소리 비슷한 실제 낱말
      soundAlikeCandidates(stem).filter((x) => VOCAB.has(x)).forEach((alt) => add('sound', i, alt + fixParticle(alt, particle)));
      // 조사 바꾸기
      if (particle) {
        const row = PARTICLE_SWAP.find((r) => r[0] === baseParticle(particle));
        (row || []).slice(1).forEach((p) => add('grammar', i, stem + fixParticle(stem, p)));
      }
    }
    // ~해 어미 바꾸기 (사랑해 → 사랑했어)
    const hae = [...HAE_ENDINGS].sort((a, b) => b.length - a.length).find((e) => w.length > e.length && w.endsWith(e));
    if (hae) {
      const root = w.slice(0, -hae.length);
      HAE_ENDINGS.filter((e) => e !== hae).slice(0, 6).forEach((e) => add('grammar', i, root + e));
    }
  });
  // 마지막 수단: 소리만 비슷한 말
  soundAlikeCandidates(text).forEach((s) => { if (!seen.has(s)) { seen.add(s); out.soundOnly.push(s); } });
  return out;
}

const shuffle = (a, rand) => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

/**
 * 오답 n개 고르기: 소리 비슷한 실제 낱말 → 뜻 비슷한 말 → 조사·어미 바꾸기 순으로 섞어 뽑고,
 * 모자라면 소리만 비슷한 말로 채운다. 정답과 길이가 비슷한 것을 먼저 쓴다.
 */
export function pickWrong(answer, n = 4, rand = Math.random) {
  const c = wrongCandidates(answer);
  const len = (answer || '').trim().length;
  const byLen = (list) => shuffle(list, rand).sort((a, b) => Math.abs(a.length - len) - Math.abs(b.length - len));
  const pools = [byLen(c.sound), byLen(c.meaning), byLen(c.grammar)];
  const picked = [];
  // 종류를 돌아가며 하나씩 (한 종류로 몰리면 정답이 티 남)
  for (let round = 0; picked.length < n && pools.some((p) => p.length); round++) {
    for (const p of pools) {
      if (picked.length >= n) break;
      const v = p.shift();
      if (v && !picked.includes(v)) picked.push(v);
    }
  }
  for (const v of shuffle(c.soundOnly, rand)) {
    if (picked.length >= n) break;
    if (!picked.includes(v)) picked.push(v);
  }
  return picked.slice(0, n);
}
