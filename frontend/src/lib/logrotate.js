// logrotate 설정 해석기. 체험 셸의 logrotate 명령(lib/rocky/logrot.js)과 웹 점검 도구가 함께 쓴다.
// parseLogrotate(text) → { globals, blocks: [{ paths, opts, line }], includes: [{ path, line, scope }], errors: [{ line, msg }] }
// opts 는 { rotate: 7, compress: true, size: 104857600, create: { mode, owner, group } | false, scripts: { postrotate: '...' }, ... }

const FLAG = {
  daily: ['period', 'daily'], weekly: ['period', 'weekly'], monthly: ['period', 'monthly'], yearly: ['period', 'yearly'], hourly: ['period', 'hourly'],
  compress: ['compress', true], nocompress: ['compress', false],
  delaycompress: ['delaycompress', true], nodelaycompress: ['delaycompress', false],
  missingok: ['missingok', true], nomissingok: ['missingok', false],
  notifempty: ['notifempty', true], ifempty: ['notifempty', false],
  copytruncate: ['copytruncate', true], nocopytruncate: ['copytruncate', false],
  copy: ['copy', true], nocopy: ['copy', false],
  nocreate: ['create', false],
  dateext: ['dateext', true], nodateext: ['dateext', false],
  sharedscripts: ['sharedscripts', true], nosharedscripts: ['sharedscripts', false],
  nomail: ['mail', false], noolddir: ['olddir', false], dateyesterday: ['dateyesterday', true],
  nosu: ['su', null],
};
const NUM = new Set(['rotate', 'maxage', 'start', 'minage']);
const SIZE = new Set(['size', 'minsize', 'maxsize']);
const STR = new Set(['olddir', 'dateformat', 'compresscmd', 'uncompresscmd', 'compressext', 'compressoptions', 'mail', 'extension', 'tabooext', 'taboopat']);
const SCRIPTS = new Set(['postrotate', 'prerotate', 'firstaction', 'lastaction', 'preremove']);

// "100M", "1G", "512k", "2048" → 바이트. 틀리면 null
export function parseSize(v) {
  const m = String(v || '').match(/^(\d+)([kKmMgG]?)$/);
  if (!m) return null;
  return +m[1] * ({ '': 1, k: 1024, m: 1048576, g: 1073741824 })[m[2].toLowerCase()];
}

export function parseLogrotate(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const globals = {}; const blocks = []; const includes = []; const errors = [];
  let cur = null; let pending = []; let script = null;
  const target = () => (cur ? cur.opts : globals);
  lines.forEach((raw, idx) => {
    const ln = idx + 1;
    if (script) {
      if (raw.trim() === 'endscript') { script = null; return; }
      script.body.push(raw.replace(/^\s+/, ''));
      return;
    }
    const t = raw.replace(/^\s+|\s+$/g, '');
    if (!t || t.startsWith('#')) return;
    // 경로 줄: '/' 나 '"' 로 시작하고 '{' 로 끝나거나, 다음 줄의 '{' 를 기다림
    if (!cur && (/^["/~*]/.test(t) || t === '{')) {
      const open = t.endsWith('{');
      const words = t.replace(/\{$/, '').trim().match(/"[^"]*"|\S+/g) || [];
      pending.push(...words.map((w) => w.replace(/^"|"$/g, '')).map((p) => ({ p, ln })));
      if (open) {
        if (!pending.length) errors.push({ line: ln, msg: "'{' 앞에 로그 경로가 없습니다" });
        cur = { paths: pending.map((x) => x.p), opts: {}, line: pending[0]?.ln || ln };
        pending = [];
      }
      return;
    }
    if (pending.length) { errors.push({ line: pending[0].ln, msg: `경로 ${pending.map((x) => x.p).join(' ')} 뒤에 '{' 가 없습니다` }); pending = []; }
    if (t === '}') {
      if (!cur) { errors.push({ line: ln, msg: "짝이 없는 '}' 입니다" }); return; }
      blocks.push(cur); cur = null; return;
    }
    if (cur && /\{$/.test(t)) { errors.push({ line: ln, msg: "블록 안에 다른 블록을 열 수 없습니다 ('}' 를 빠뜨렸나요?)" }); return; }
    const [key0, ...args] = t.split(/\s+/);
    const key = key0.toLowerCase();
    if (SCRIPTS.has(key)) { script = { name: key, body: [], line: ln }; (target().scripts ||= {})[key] = script.body; if (!cur) errors.push({ line: ln, msg: `${key} 는 로그 블록 안에서만 씁니다` }); return; }
    if (key === 'endscript') { errors.push({ line: ln, msg: 'postrotate 없이 endscript 가 나왔습니다' }); return; }
    if (FLAG[key]) { const [k, v] = FLAG[key]; target()[k] = v; if (args.length) errors.push({ line: ln, msg: `${key} 뒤에는 값을 쓰지 않습니다` }); return; }
    if (NUM.has(key)) {
      if (!/^-?\d+$/.test(args[0] || '')) { errors.push({ line: ln, msg: `${key} 뒤에 숫자가 필요합니다 (예: ${key} 7)` }); return; }
      target()[key] = +args[0]; return;
    }
    if (SIZE.has(key)) {
      const b = parseSize(args[0]);
      if (b == null) { errors.push({ line: ln, msg: `${key} 값 '${args[0] || ''}' 을 읽을 수 없습니다 (예: ${key} 100M)` }); return; }
      target()[key] = b; return;
    }
    if (key === 'create') {
      if (args.length && !/^[0-7]{3,4}$/.test(args[0])) { errors.push({ line: ln, msg: `create 의 권한 '${args[0]}' 이 8진수가 아닙니다 (예: create 0640 appuser appuser)` }); return; }
      target().create = { mode: args[0] || null, owner: args[1] || null, group: args[2] || null }; return;
    }
    if (key === 'su') {
      if (args.length < 1) { errors.push({ line: ln, msg: 'su 뒤에 계정과 그룹이 필요합니다 (예: su appuser appuser)' }); return; }
      target().su = { user: args[0], group: args[1] || null }; return;
    }
    if (key === 'include') {
      if (!args[0]) { errors.push({ line: ln, msg: 'include 뒤에 경로가 필요합니다' }); return; }
      includes.push({ path: args[0], line: ln, scope: cur ? 'block' : 'global' });
      if (cur) errors.push({ line: ln, msg: 'include 는 블록 밖에서 씁니다' });
      return;
    }
    if (STR.has(key)) { if (!args.length) { errors.push({ line: ln, msg: `${key} 뒤에 값이 필요합니다` }); return; } target()[key] = args.join(' '); return; }
    errors.push({ line: ln, msg: `알 수 없는 옵션 '${key0}'`, unknown: key0 });
  });
  if (script) errors.push({ line: script.line, msg: `${script.name} 를 endscript 로 닫지 않았습니다` });
  if (pending.length) errors.push({ line: pending[0].ln, msg: `경로 ${pending.map((x) => x.p).join(' ')} 뒤에 '{' 가 없습니다` });
  if (cur) errors.push({ line: cur.line, msg: "블록을 '}' 로 닫지 않았습니다" });
  return { globals, blocks, includes, errors };
}

// 블록 옵션 = 기본값 + 전역 + 블록 (logrotate 는 앞에 나온 전역만 적용하지만 체험판·점검 도구에서는 단순화)
export function effectiveOpts(globals, block) {
  return { rotate: 0, create: false, ...globals, ...block.opts, scripts: { ...(globals.scripts || {}), ...(block.opts.scripts || {}) } };
}

// 웹 점검 도구용: 오류 + 실무에서 자주 놓치는 점
export function checkLogrotate(text) {
  const { globals, blocks, errors } = parseLogrotate(text);
  const out = errors.map((e) => ({ level: 'error', line: e.line, msg: e.msg }));
  if (!blocks.length && !errors.length) out.push({ level: 'warn', line: 0, msg: '로그 블록이 없습니다. "/var/log/앱/*.log { ... }" 형태로 씁니다' });
  blocks.forEach((b) => {
    const o = effectiveOpts(globals, b); const at = b.line; const name = b.paths.join(' ');
    if (b.paths.some((p) => !p.startsWith('/'))) out.push({ level: 'error', line: at, msg: `${name}: 경로는 / 로 시작하는 절대 경로여야 합니다` });
    if (b.paths.some((p) => /\/\*$/.test(p))) out.push({ level: 'warn', line: at, msg: `${name}: 폴더 전체(*)를 잡으면 이미 돌린 .1·.gz 파일까지 다시 돌립니다. *.log 처럼 확장자를 붙이세요` });
    if (!o.rotate) out.push({ level: 'warn', line: at, msg: `${name}: rotate 가 없거나 0 이라 돌린 옛 로그를 하나도 남기지 않습니다 (예: rotate 7)` });
    else if (o.rotate > 60 && !o.compress) out.push({ level: 'warn', line: at, msg: `${name}: rotate ${o.rotate} 인데 compress 가 없어 옛 로그가 디스크를 많이 씁니다` });
    if (!o.compress) out.push({ level: 'info', line: at, msg: `${name}: compress 를 넣으면 옛 로그가 보통 1/10 안팎으로 줄어듭니다` });
    if (o.delaycompress && !o.compress) out.push({ level: 'warn', line: at, msg: `${name}: delaycompress 는 compress 와 함께 써야 의미가 있습니다` });
    if (!o.period && !o.size && !o.maxsize) out.push({ level: 'info', line: at, msg: `${name}: 주기(daily·weekly)나 size 가 없어 전역 설정(보통 weekly)을 따릅니다` });
    if (o.size && o.period) out.push({ level: 'info', line: at, msg: `${name}: size 를 쓰면 daily·weekly 는 무시되고 크기만 봅니다. 둘 다 보려면 maxsize 를 씁니다` });
    if (!o.missingok) out.push({ level: 'info', line: at, msg: `${name}: 파일이 없으면 오류가 납니다. 없을 수도 있으면 missingok` });
    const hasReload = Object.values(o.scripts || {}).some((s) => s.length);
    if (!o.copytruncate && !hasReload) out.push({ level: 'warn', line: at, msg: `${name}: copytruncate 도 postrotate(재열기 신호)도 없습니다. 파일을 연 채로 쓰는 프로그램은 이름이 바뀐 .1 에 계속 써서 새 로그가 비고 디스크도 안 줄어듭니다` });
    if (o.copytruncate && hasReload) out.push({ level: 'info', line: at, msg: `${name}: copytruncate 를 쓰면 postrotate 의 재열기는 보통 필요 없습니다` });
    if (o.copytruncate && o.create) out.push({ level: 'info', line: at, msg: `${name}: copytruncate 에서는 create 가 쓰이지 않습니다 (원본을 그대로 둠)` });
    const many = b.paths.length > 1 || b.paths.some((p) => p.includes('*'));
    if (many && hasReload && !o.sharedscripts) out.push({ level: 'warn', line: at, msg: `${name}: 파일이 여럿인데 sharedscripts 가 없어 postrotate 가 파일마다 실행됩니다` });
    if (b.paths.some((p) => /^\/(home|tmp|var\/www)/.test(p)) && !o.su) out.push({ level: 'info', line: at, msg: `${name}: root 가 아닌 계정이 쓰는 폴더면 su 계정 그룹 을 넣어야 "insecure permissions" 오류가 안 납니다` });
  });
  return out;
}

export const LOGROTATE_SAMPLE = `/var/log/myapp/* {
    daily
    rotate 0
    compress
    size 100M
}`;

// 첫 블록 경로로 권장 설정을 만든다. reload 가 있으면 postrotate 방식, 없으면 copytruncate
export function recommendLogrotate(text) {
  const { blocks } = parseLogrotate(text);
  const raw = blocks[0]?.paths[0] || '/var/log/myapp/*.log';
  const path = raw.endsWith('/*') ? raw + '.log' : raw;
  return `${path} {
    daily
    rotate 14
    maxsize 500M
    missingok
    notifempty
    compress
    delaycompress
    copytruncate
}`;
}

export const verifyCmds = (file = '/etc/logrotate.d/myapp') => `sudo logrotate -d ${file}          # 미리 보기 (아무것도 바꾸지 않음)
sudo logrotate -f -v ${file}       # 한 번 강제로 돌려 보기
ls -lh ${'/var/log/myapp/'}             # .1 파일과 원본 크기 확인
cat /var/lib/logrotate/logrotate.status | grep myapp   # 마지막으로 돌린 시각`;
