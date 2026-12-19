// docker run 명령 → compose.yaml 변환. 셸 따옴표와 줄 끝 \ 를 처리하고, 모르는 옵션은 경고로 돌려준다.

/** 셸처럼 나누기: 작은따옴표, 큰따옴표, 역슬래시, 줄 끝 \ 이어 쓰기 */
export const shellSplit = (input) => {
  const s = input.replace(/\\\r?\n/g, ' ');
  const out = [];
  let cur = '';
  let has = false;
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q === "'") { if (ch === "'") q = null; else cur += ch; continue; }
    if (q === '"') {
      if (ch === '"') q = null;
      else if (ch === '\\' && i + 1 < s.length && '"\\$`'.includes(s[i + 1])) cur += s[++i];
      else cur += ch;
      continue;
    }
    if (ch === "'" || ch === '"') { q = ch; has = true; continue; }
    if (ch === '\\' && i + 1 < s.length) { cur += s[++i]; has = true; continue; }
    if (/\s/.test(ch)) { if (has || cur) out.push(cur); cur = ''; has = false; continue; }
    cur += ch;
    has = true;
  }
  if (q) throw new Error('quote');
  if (has || cur) out.push(cur);
  return out;
};

// 값을 받는 옵션 → compose 키
const VALUE_OPTS = {
  '--name': 'name', '-p': 'ports', '--publish': 'ports', '-v': 'volumes', '--volume': 'volumes',
  '-e': 'environment', '--env': 'environment', '--env-file': 'env_file', '--restart': 'restart',
  '--network': 'networks', '--net': 'networks', '-w': 'working_dir', '--workdir': 'working_dir',
  '-u': 'user', '--user': 'user', '-h': 'hostname', '--hostname': 'hostname', '--entrypoint': 'entrypoint',
  '-l': 'labels', '--label': 'labels', '-m': 'mem_limit', '--memory': 'mem_limit', '--cpus': 'cpus',
  '--add-host': 'extra_hosts', '--cap-add': 'cap_add', '--cap-drop': 'cap_drop', '--dns': 'dns',
  '--device': 'devices', '--tmpfs': 'tmpfs', '--shm-size': 'shm_size', '--platform': 'platform',
  '--health-cmd': 'hc_test', '--health-interval': 'hc_interval', '--health-timeout': 'hc_timeout', '--health-retries': 'hc_retries',
  '--log-driver': 'log_driver', '--log-opt': 'log_opt', '--ulimit': 'ulimits', '--expose': 'expose',
  '--mount': 'mount', '--pull': 'pull_policy', '--stop-signal': 'stop_signal', '--stop-timeout': 'stop_grace_period',
};
const LIST_KEYS = new Set(['ports', 'volumes', 'environment', 'env_file', 'networks', 'labels', 'extra_hosts', 'cap_add', 'cap_drop', 'dns', 'devices', 'tmpfs', 'log_opt', 'ulimits', 'expose', 'mount']);
// 값 없는 옵션
const FLAG_OPTS = { '-d': null, '--detach': null, '-i': 'stdin_open', '--interactive': 'stdin_open', '-t': 'tty', '--tty': 'tty', '--privileged': 'privileged', '--init': 'init', '--read-only': 'read_only', '--rm': 'rm', '-P': 'publish_all' };

export const parseDockerRun = (input) => {
  const warnings = [];
  let tok;
  try { tok = shellSplit(input.trim()); } catch { return { error: 'quote' }; }
  let i = 0;
  if (tok[i] === 'sudo') i++;
  if (tok[i] === 'docker') i++;
  if (tok[i] === 'container') i++;
  if (tok[i] !== 'run') return { error: 'not_run' };
  i++;
  const o = {};
  const put = (k, v) => { if (LIST_KEYS.has(k)) (o[k] ||= []).push(v); else o[k] = v; };
  while (i < tok.length && tok[i].startsWith('-')) {
    let t = tok[i++];
    if (t === '--') break;
    let val = null;
    if (t.startsWith('--') && t.includes('=')) { val = t.slice(t.indexOf('=') + 1); t = t.slice(0, t.indexOf('=')); }
    // -it, -dit 같은 짧은 옵션 묶음
    if (!t.startsWith('--') && t.length > 2 && [...t.slice(1)].every((c) => `-${c}` in FLAG_OPTS)) {
      for (const c of t.slice(1)) { const k = FLAG_OPTS[`-${c}`]; if (k) put(k, true); }
      continue;
    }
    // -p8080:80 처럼 붙여 쓴 짧은 옵션
    if (!t.startsWith('--') && t.length > 2 && VALUE_OPTS[t.slice(0, 2)]) { val = t.slice(2); t = t.slice(0, 2); }
    if (t in FLAG_OPTS) { if (FLAG_OPTS[t]) put(FLAG_OPTS[t], true); continue; }
    if (t in VALUE_OPTS) {
      if (val == null) { if (i >= tok.length) return { error: 'missing_value', detail: t }; val = tok[i++]; }
      put(VALUE_OPTS[t], val);
      continue;
    }
    warnings.push(t);
    // 모르는 옵션 뒤의 값처럼 보이는 것은 건너뛴다 (다음이 이미지일 수도 있어 - 로 시작하지 않으면 확인 불가)
  }
  const image = tok[i++];
  if (!image) return { error: 'no_image' };
  return { image, opts: o, command: tok.slice(i), warnings };
};

const SAFE = /^[A-Za-z0-9_./@-][A-Za-z0-9_./@:=+-]*$/;
const RESERVED = /^(true|false|yes|no|on|off|null|~|y|n)$/i;
/** YAML 문자열: 안전하면 그대로, 아니면 JSON 따옴표 (YAML 큰따옴표와 호환) */
export const yq = (v) => {
  const s = String(v);
  return SAFE.test(s) && !RESERVED.test(s) && !/^[\d.:+-]+$/.test(s) && !s.includes(': ') ? s : JSON.stringify(s);
};

export const serviceName = (name, image) => {
  const base = name || image.split('/').pop().split('@')[0].split(':')[0];
  return base.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '') || 'app';
};

const RESTARTS = new Set(['no', 'always', 'on-failure', 'unless-stopped']);

/** 파싱 결과 → { yaml, notes[] } */
export const toCompose = ({ image, opts: o, command }) => {
  const notes = [];
  const svc = serviceName(o.name, image);
  const L = ['services:', `  ${svc}:`, `    image: ${yq(image)}`];
  if (o.name) L.push(`    container_name: ${yq(o.name)}`);
  if (o.restart) {
    const base = o.restart.split(':')[0];
    if (!RESTARTS.has(base)) notes.push('restart_bad');
    L.push(`    restart: ${yq(o.restart)}`);
  }
  if (o.rm) notes.push('rm');
  if (o.publish_all) notes.push('publish_all');
  for (const k of ['platform', 'pull_policy', 'user', 'working_dir', 'hostname', 'mem_limit', 'shm_size', 'stop_signal']) {
    if (o[k]) L.push(`    ${k}: ${yq(o[k])}`);
  }
  if (o.stop_grace_period) L.push(`    stop_grace_period: ${yq(/^\d+$/.test(o.stop_grace_period) ? `${o.stop_grace_period}s` : o.stop_grace_period)}`);
  if (o.cpus) L.push(`    cpus: ${Number(o.cpus) || yq(o.cpus)}`);
  for (const k of ['privileged', 'init', 'read_only', 'stdin_open', 'tty']) if (o[k]) L.push(`    ${k}: true`);
  if (o.entrypoint) L.push(`    entrypoint: ${JSON.stringify(shellSplit(o.entrypoint))}`);
  if (command.length) L.push(`    command: ${JSON.stringify(command)}`);
  const list = (key, arr) => { if (arr?.length) L.push(`    ${key}:`, ...arr.map((v) => `      - ${yq(v)}`)); };
  list('ports', o.ports?.map(String));
  list('expose', o.expose);
  list('env_file', o.env_file);
  if (o.environment?.length) {
    L.push('    environment:');
    for (const e of o.environment) {
      if (e.includes('=')) { const k = e.slice(0, e.indexOf('=')); L.push(`      ${k}: ${yq(e.slice(k.length + 1))}`); }
      else { L.push(`      ${e}: \${${e}}`); notes.push('env_passthrough'); }
    }
  }
  // 이름 있는 볼륨은 아래 volumes: 에 선언해야 한다
  const namedVolumes = [];
  if (o.volumes?.length) {
    L.push('    volumes:');
    for (const v of o.volumes) {
      const src = v.split(':')[0];
      if (v.includes(':') && src && !src.startsWith('/') && !src.startsWith('.') && !src.startsWith('~') && !src.startsWith('$')) namedVolumes.push(src);
      L.push(`      - ${yq(v)}`);
    }
  }
  if (o.mount?.length) notes.push('mount');
  list('tmpfs', o.tmpfs);
  list('devices', o.devices);
  list('cap_add', o.cap_add);
  list('cap_drop', o.cap_drop);
  list('dns', o.dns);
  list('extra_hosts', o.extra_hosts);
  if (o.labels?.length) {
    L.push('    labels:');
    for (const l of o.labels) { const k = l.includes('=') ? l.slice(0, l.indexOf('=')) : l; L.push(`      ${yq(k)}: ${yq(l.includes('=') ? l.slice(k.length + 1) : '')}`); }
  }
  if (o.ulimits?.length) {
    L.push('    ulimits:');
    for (const u of o.ulimits) {
      const [k, v = ''] = u.split('=');
      const [soft, hard] = v.split(':');
      if (hard) L.push(`      ${k}:`, `        soft: ${soft}`, `        hard: ${hard}`);
      else L.push(`      ${k}: ${soft}`);
    }
  }
  if (o.hc_test) {
    L.push('    healthcheck:', `      test: ${JSON.stringify(['CMD-SHELL', o.hc_test])}`);
    if (o.hc_interval) L.push(`      interval: ${yq(o.hc_interval)}`);
    if (o.hc_timeout) L.push(`      timeout: ${yq(o.hc_timeout)}`);
    if (o.hc_retries) L.push(`      retries: ${Number(o.hc_retries) || 3}`);
  }
  if (o.log_driver || o.log_opt?.length) {
    L.push('    logging:', `      driver: ${yq(o.log_driver || 'json-file')}`);
    if (o.log_opt?.length) {
      L.push('      options:');
      for (const p of o.log_opt) { const k = p.split('=')[0]; L.push(`        ${k}: ${yq(p.slice(k.length + 1))}`); }
    }
  }
  const nets = (o.networks || []).filter((n) => !['bridge', 'default'].includes(n));
  if (o.networks?.includes('host')) { L.push('    network_mode: host'); if (o.ports?.length) notes.push('host_ports'); }
  const userNets = nets.filter((n) => n !== 'host' && n !== 'none' && !n.startsWith('container:'));
  if (o.networks?.includes('none')) L.push('    network_mode: none');
  const cont = nets.find((n) => n.startsWith('container:'));
  if (cont) { L.push(`    network_mode: ${yq(`service:${cont.slice(10)}`)}`); notes.push('container_net'); }
  list('networks', userNets);
  if (namedVolumes.length) L.push('', 'volumes:', ...[...new Set(namedVolumes)].map((v) => `  ${yq(v)}:`));
  if (userNets.length) {
    L.push('', 'networks:');
    for (const n of new Set(userNets)) L.push(`  ${yq(n)}:`, '    external: true');
    notes.push('external_net');
  }
  return { yaml: `${L.join('\n')}\n`, notes: [...new Set(notes)], service: svc };
};

export const dockerRunToCompose = (input) => {
  const p = parseDockerRun(input);
  if (p.error) return p;
  return { ...toCompose(p), warnings: p.warnings };
};
