// 사이트 메뉴 단일 정의 — 헤더, 모바일 메뉴, 메인 랙, 푸터가 함께 쓴다.
// login: 로그인해야 쓸 수 있는 기능
// 사이트 중심은 리눅스·서버 학습(2026-12-23 결정). 순서: 학습·도구 → 게임·체험(쉬어 가기) → 커뮤니티
export const NAV_GROUPS = [
  {
    key: 'tools',
    items: [
      { key: 'learn', path: '/learn', glyph: '¶' },
      { key: 'playbook', path: '/playbook', glyph: '▶' },
      { key: 'drill', path: '/drill', glyph: '⌨' },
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
      { key: 'gostop', path: '/play/gostop', glyph: '花' },
      { key: 'seotda', path: '/play/seotda', glyph: '光' },
      { key: 'stock', path: '/play/stock', glyph: '$' },
      { key: 'forge', path: '/forge', login: true, glyph: '+' },
      { key: 'typeracer', path: '/play/typeracer', glyph: 'Aa' },
      { key: 'lyricquiz', path: '/play/lyrics', glyph: '♪' },
      { key: 'terminalhack', path: '/play/terminalhack', glyph: '?' },
      { key: 'hackermode', path: '/play/hackermode', glyph: '>' },
      { key: 'rules', path: '/rules', glyph: '§' },
      { key: 'lotto', path: '/lotto', glyph: '6' },
      { key: 'fruitai', path: '/fruit-ai', login: true, glyph: '*' },
      { key: 'arcraiders', path: '/games/arc-raiders', glyph: 'AR' },
      { key: 'lol', path: '/games/lol', glyph: 'LoL' },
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

export const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.key })));
