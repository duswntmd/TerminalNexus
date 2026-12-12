// 강화 장비의 잠재 능력 (등급, 다시 굴리기). ForgePage가 쓴다.
// ─── 잠재 능력 시스템 ───────────────────────────────
export const POTENTIAL_GRADES = [
  { name: '일반', color: '#9ca3af', min: 1, max: 3 },
  { name: '레어', color: '#60a5fa', min: 2, max: 5 },
  { name: '에픽', color: '#c084fc', min: 4, max: 8 },
  { name: '유니크', color: '#fbbf24', min: 7, max: 15 },
  { name: '레전드리', color: '#4ade80', min: 12, max: 25 },
];

export const getPotentialGradeIndex = (gradeName) => {
  const i = POTENTIAL_GRADES.findIndex(g => g.name === gradeName);
  return i >= 0 ? i : 0;
};

// 잠재능력 스탯 목록 (공격력 계열 / 치명타 계열 / 특수 계열 분리)
const POTENTIAL_STATS = [
  '공격력 증가',
  '치명타 확률',
  '치명타 피해',
  '보스 공격력',
  '방어율 무시',
];

export const rollPotentials = (currentGradeIndex) => {
  // ── 등급 업 전용 로직 ──────────────────────────────────────
  // 규칙: 현재 등급보다 절대 낮아지지 않는다.
  // - 일반(0) → 항상 레어(1)로 시작
  // - 레어(1) 이상 → 15% 확률로 등급업, 나머지는 현재 등급 유지
  // - 레전드리(4) 는 더 이상 올라갈 수 없으므로 그대로 유지
  let nextGradeIndex = currentGradeIndex;
  const roll = Math.random();

  if (currentGradeIndex === 0) {
    // 일반이면 무조건 레어로 승급
    nextGradeIndex = 1;
  } else if (currentGradeIndex < 4) {
    // 15% 확률로 한 단계 등급업, 나머지는 현재 등급 유지 (다운 없음)
    if (roll < 0.15) {
      nextGradeIndex = currentGradeIndex + 1;
    }
    // else: nextGradeIndex = currentGradeIndex (유지)
  }
  // currentGradeIndex === 4 (레전드리) 이면 그대로 유지

  const grade = POTENTIAL_GRADES[nextGradeIndex];

  // ── 잠재능력 옵션 생성 (2~3개) ──────────────────────────────
  const numOptions = Math.random() > 0.5 ? 3 : 2;
  const options = [];

  for (let i = 0; i < numOptions; i++) {
    const stat = POTENTIAL_STATS[Math.floor(Math.random() * POTENTIAL_STATS.length)];
    // 등급 범위 내 랜덤 수치 부여
    const val = Math.floor(Math.random() * (grade.max - grade.min + 1)) + grade.min;
    options.push(`${stat} +${val}%`);
  }

  // ── 전투력(atkBonus) 계산 ─────────────────────────────────
  // ┌─────────────────────────────────────────────────────────────────┐
  // │  스탯별 전투력 환산 규칙 (이중 계산 방지)                       │
  // │                                                                 │
  // │  ✅ 공격력 증가   → atkBonus에 직접 합산 (totalAtk에 반영)      │
  // │  ❌ 치명타 피해   → atkBonus 미반영. 사냥터 critMult에서만 계산  │
  // │  ❌ 방어율 무시   → atkBonus 미반영. 사냥터 penMult에서만 계산   │
  // │  ❌ 치명타 확률   → atkBonus 미반영. 사냥터 크리 판정에서만 사용 │
  // │  ❌ 보스 공격력   → atkBonus 미반영. (표시 전용)                │
  // └─────────────────────────────────────────────────────────────────┘
  let atkBonus = 0;

  options.forEach(opt => {
    const match = opt.match(/(\d+)%/);
    const val = match ? parseInt(match[1]) : 0;
    // 오직 공격력 증가만 totalAtk에 flat하게 합산
    if (opt.startsWith('공격력 증가')) atkBonus += val;
    // 치명타 피해, 방어율 무시는 HuntingGround에서 배율로 계산 → 여기서는 합산 안 함
  });

  return {
    grade: grade.name,
    options,
    atkBonus,
  };
};

