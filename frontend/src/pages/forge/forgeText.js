// 강화 게임은 무기·등급·잠재 옵션·몬스터 이름을 한국어로 저장한다 (localStorage, 서버 명예의 전당).
// 저장 값은 그대로 두고, 영어 화면에서 보여줄 때만 이 표로 바꾼다.
import i18n from '../../i18n';

const EN = {
  // 무기
  '전투 도끼': 'Battle Axe', '발키리 창': 'Valkyrie Spear', '롱소드': 'Longsword', '단검': 'Dagger', '대검': 'Greatsword',
  '미확인 무기': 'Unknown weapon',
  // 단계 접두어 (뒤 공백 포함)
  '마력이 깃든 ': 'Enchanted ', '날카로운 ': 'Sharp ', '치명적인 ': 'Deadly ', '파괴적인 ': 'Ruinous ', '타오르는 ': 'Blazing ',
  '초월적인 ': 'Transcendent ', '전설의 ': 'Legendary ', '신화의 ': 'Mythic ', '신성한 ': 'Holy ', '빛나는 ': 'Shining ',
  '단단한 ': 'Sturdy ', '쓸만한 ': 'Decent ', '정교한 ': 'Fine ', '예리한 ': 'Keen ', '견고한 ': 'Solid ', '영롱한 ': 'Radiant ',
  '심연의 ': 'Abyssal ', '혹한의 ': 'Frostbound ', '폭풍의 ': 'Storm ', '낡은 ': 'Worn ', '무딘 ': 'Dull ', '핏빛 ': 'Blood-red ',
  // 잠재 옵션
  '공격력 증가': 'ATK', '치명타 확률': 'Crit chance', '치명타 피해': 'Crit damage', '보스 공격력': 'Boss damage', '방어율 무시': 'Armor pierce',
  // 등급 (무기·잠재)
  '레전드리': 'Legendary', '유니크': 'Unique', '에픽': 'Epic', '레어': 'Rare',
  '일반': 'Common', '희귀': 'Rare', '영웅': 'Epic', '전설': 'Legendary', '신화': 'Mythic',
  // 몬스터
  '훈련용 허수아비': 'Training Dummy', '숲의 거대 슬라임': 'Giant Forest Slime', '붉은 송곳니 늑대': 'Redfang Wolf',
  '버려진 광산의 오크': 'Orc of the Abandoned Mine', '독 안개 트롤': 'Poison Mist Troll', '타락한 언데드 기사': 'Fallen Undead Knight',
  '화염 거인': 'Fire Giant', '심연의 드래곤': 'Abyssal Dragon', '공허의 파괴자': 'Void Destroyer', '천공의 수호자': 'Guardian of the Sky',
  '심판의 천사': 'Angel of Judgment', '어둠의 군주': 'Lord of Darkness', '신화 : 혼돈의 신': 'Myth: God of Chaos',
};

// 긴 말부터 바꿔야 '전설의 '가 '전설'보다 먼저 잡힌다
const KEYS = Object.keys(EN).sort((a, b) => b.length - a.length);
const RE = new RegExp(KEYS.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');

export const isEn = () => i18n.language?.startsWith('en');

/** 저장된 한국어 이름을 지금 언어로 */
export const ft = (s) => (s && isEn() ? String(s).replace(RE, (m) => EN[m]) : s);
