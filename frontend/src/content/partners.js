// 제휴 광고 목록. 여기에 한 줄 더하면 정한 기간 동안 정한 자리에만 나온다.
// from/until: 한국 날짜(YYYY-MM-DD), 두 날 모두 포함. 기간이 지나면 저절로 사라진다.
// slots: 나올 자리. 한 자리에 여럿이면 화면을 열 때마다 하나를 무작위로 보여 준다.
// 홈 첫 화면·시험·로그인·게임 화면에는 자리를 만들지 않는다.
export const PARTNER_SLOTS = ['learn', 'playbook', 'commands', 'tools', 'drill', 'home'];

export const PARTNERS = [
  {
    id: 'gradecal',
    url: 'https://gradecal.kr',
    from: '2026-12-30',
    until: '2027-03-31',
    slots: ['learn'], // 서로 소개하기로 한 자리
    ko: { name: '성적 계산기', text: '내신·학점·수능 최저를 가입 없이 계산하고, 목표 점수까지 몇 점이 필요한지 알려 줘요.' },
    en: { name: 'Gradecal', text: 'Korean school grade and GPA calculator, no sign-up needed.' },
  },
];

const startOf = (d) => Date.parse(`${d}T00:00:00+09:00`);
const endOf = (d) => Date.parse(`${d}T23:59:59.999+09:00`);

/** 지금 이 자리에 나올 수 있는 제휴 */
export const activePartners = (slot, now = Date.now(), list = PARTNERS) =>
  list.filter((p) => p.slots.includes(slot) && startOf(p.from) <= now && now <= endOf(p.until));

/** 그중 하나. 없으면 null */
export const pickPartner = (slot, now = Date.now(), rand = Math.random(), list = PARTNERS) => {
  const on = activePartners(slot, now, list);
  return on.length ? on[Math.floor(rand * on.length)] : null;
};
