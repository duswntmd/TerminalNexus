// 사이트 메뉴 단일 정의 — 헤더, 모바일 메뉴, 메인 랙, 푸터가 함께 쓴다.
// login: 로그인해야 쓸 수 있는 기능
// 사이트 중심은 리눅스·서버 학습(2026-12-23 결정). 순서: 학습·도구 → 게임·체험(쉬어 가기) → 커뮤니티
// 숨김(2026-12-25 결정): 도박 성격(섯다·고스톱·로또)과 학습과 무관한 게임 정보(롤·ARC Raiders)는
// 메뉴·푸터·홈·사이트 검색·sitemap 에서 빼고 noindex. 주소로는 그대로 들어갈 수 있다.
// 로또는 홈 '지금 올라온 소식' 칸에만 다시 보인다(2026-12-30 결정). 메뉴·검색·sitemap 숨김은 그대로.
export const HIDDEN_PATHS = ['/play/gostop', '/play/seotda', '/lotto', '/games/arc-raiders', '/games/lol', '/rules/hwatu-cards', '/rules/seotda-jokbo', '/rules/gostop-score'];
export const isHiddenPath = (p) => HIDDEN_PATHS.some((h) => p === h || p.startsWith(`${h}/`) || p.startsWith(`${h}?`));

const RAW_GROUPS = [
  {
    key: 'tools',
    items: [
      { key: 'paths', path: '/paths', glyph: '⇢' },
      { key: 'learn', path: '/learn', glyph: '¶' },
      { key: 'playbook', path: '/playbook', glyph: '▶' },
      { key: 'drill', path: '/drill', glyph: '⌨' },
      { key: 'incident', path: '/incident', glyph: '⚠' },
      { key: 'commands', path: '/commands', glyph: '$_' },
      { key: 'errors', path: '/errors', glyph: '!' },
      { key: 'infra', path: '/tools', glyph: '%' },
      { key: 'cert', path: '/cert', glyph: 'A+' },
      { key: 'linux', path: '/play/linux', glyph: '~' },
    ],
  },
  {
    key: 'play',
    items: [
      { key: 'janggi', path: '/play/janggi', glyph: '將' },
      { key: 'chess', path: '/play/chess', glyph: '♞' },
      { key: 'omok', path: '/play/omok', glyph: '●' },
      { key: 'reversi', path: '/play/reversi', glyph: '◐' },
      { key: 'checkers', path: '/play/checkers', glyph: '◉' },
      { key: 'sudoku', path: '/play/sudoku', glyph: '#9' },
      { key: 'gostop', path: '/play/gostop', glyph: '花', hidden: true },
      { key: 'seotda', path: '/play/seotda', glyph: '光', hidden: true },
      { key: 'stock', path: '/play/stock', glyph: '$' },
      { key: 'forge', path: '/forge', login: true, glyph: '+' },
      { key: 'typeracer', path: '/play/typeracer', glyph: 'Aa' },
      { key: 'lyricquiz', path: '/play/lyrics', glyph: '♪' },
      { key: 'terminalhack', path: '/play/terminalhack', glyph: '?' },
      { key: 'hackermode', path: '/play/hackermode', glyph: '>' },
      { key: 'rules', path: '/rules', glyph: '§' },
      { key: 'lotto', path: '/lotto', glyph: '6', hidden: true },
      { key: 'fruitai', path: '/fruit-ai', login: true, glyph: '*' },
      { key: 'arcraiders', path: '/games/arc-raiders', glyph: 'AR', hidden: true },
      { key: 'lol', path: '/games/lol', glyph: 'LoL', hidden: true },
    ],
  },
  {
    key: 'community',
    items: [
      { key: 'freeboard', path: '/freeboard', glyph: '#' },
      { key: 'chat', path: '/chat', login: true, glyph: '@' },
    ],
  },
];

// 화면에 보이는 메뉴(숨김 제외)
export const NAV_GROUPS = RAW_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.hidden) }));
// 숨김 포함 전체 (prerender 가 숨김 페이지도 만들어 두되 noindex 로)
export const ALL_NAV = RAW_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.key })));
