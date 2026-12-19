// docker run → compose 변환(src/pages/tools/composeLogic.js) 확인. 실행: node scripts/compose-test.mjs
// 결과 YAML 은 js-yaml(다른 패키지가 함께 설치하는 것)로 다시 읽어 구조를 확인한다.
import { dockerRunToCompose, shellSplit, yq } from '../src/pages/tools/composeLogic.js';

let load = null;
try { ({ load } = await import('js-yaml')); } catch { console.log('js-yaml 없음: YAML 구조 확인은 건너뜀'); }

let pass = 0;
let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 셸 나누기
check(eq(shellSplit(`a 'b c' "d \\"e\\"" f\\ g`), ['a', 'b c', 'd "e"', 'f g']), '따옴표·역슬래시');
check(eq(shellSplit('docker run \\\n  -d nginx'), ['docker', 'run', '-d', 'nginx']), '줄 끝 \\');
check(eq(shellSplit(`x ''`), ['x', '']), '빈 문자열');

// YAML 문자열
check(yq('8080:80') === '"8080:80"' && yq('yes') === '"yes"' && yq('123') === '"123"' && yq('nginx:1.27') === 'nginx:1.27', 'yq 따옴표');

const run = (cmd) => {
  const r = dockerRunToCompose(cmd);
  if (r.error) return r;
  return { ...r, doc: load ? load(r.yaml) : null };
};

let r = run(`docker run -d --name web -p 8080:80 -p 443:443 -v /srv/html:/usr/share/nginx/html:ro -v data:/data \\
  -e TZ=Asia/Seoul -e "MSG=hello world" --restart unless-stopped nginx:1.27`);
check(!r.error, `기본 변환 ${r.error}`);
if (load) {
  const s = r.doc.services.web;
  check(s.image === 'nginx:1.27' && s.container_name === 'web' && s.restart === 'unless-stopped', '이미지·이름·재시작');
  check(eq(s.ports, ['8080:80', '443:443']), `포트 ${JSON.stringify(s.ports)}`);
  check(eq(s.volumes, ['/srv/html:/usr/share/nginx/html:ro', 'data:/data']), '볼륨');
  check(s.environment.TZ === 'Asia/Seoul' && s.environment.MSG === 'hello world', '환경 변수');
  check(r.doc.volumes && 'data' in r.doc.volumes, '이름 있는 볼륨 선언');
}

r = run('sudo docker run -it --rm -w /app -u 1000:1000 node:20 npm run dev -- --host');
if (load) {
  const s = r.doc.services.node;
  check(s.stdin_open === true && s.tty === true, '-it');
  check(s.working_dir === '/app' && s.user === '1000:1000', 'workdir·user');
  check(eq(s.command, ['npm', 'run', 'dev', '--', '--host']), `명령 ${JSON.stringify(s.command)}`);
}
check(r.notes.includes('rm'), '--rm 안내');

r = run('docker run --network=mynet --memory=512m --cpus 1.5 -p8080:8080 --add-host host.docker.internal:host-gateway --label app=tn myorg/api:latest');
if (load) {
  const s = r.doc.services.api;
  check(eq(s.networks, ['mynet']) && r.doc.networks.mynet.external === true, '외부 네트워크');
  check(s.mem_limit === '512m' && s.cpus === 1.5, '자원 제한');
  check(eq(s.ports, ['8080:8080']), '붙여 쓴 -p');
  check(eq(s.extra_hosts, ['host.docker.internal:host-gateway']) && s.labels.app === 'tn', 'add-host·label');
}

r = run('docker run --net host -p 80:80 --health-cmd "curl -f http://localhost/ || exit 1" --health-interval 30s --log-opt max-size=10m --ulimit nofile=1024:2048 redis');
if (load) {
  const s = r.doc.services.redis;
  check(s.network_mode === 'host' && r.notes.includes('host_ports'), 'host 네트워크');
  check(eq(s.healthcheck.test, ['CMD-SHELL', 'curl -f http://localhost/ || exit 1']) && s.healthcheck.interval === '30s', '헬스 체크');
  check(s.logging.options['max-size'] === '10m', '로그 옵션');
  check(s.ulimits.nofile.soft === 1024 && s.ulimits.nofile.hard === 2048, 'ulimit');
}

r = run('docker run -e PASSWORD --env-file .env --entrypoint "/bin/sh -c" --weird-flag alpine echo hi');
if (load) {
  const s = r.doc.services.alpine;
  check(s.environment.PASSWORD === '${PASSWORD}' && r.notes.includes('env_passthrough'), '값 없는 -e');
  check(eq(s.env_file, ['.env']) && eq(s.entrypoint, ['/bin/sh', '-c']), 'env-file·entrypoint');
}
check(eq(r.warnings, ['--weird-flag']), '모르는 옵션 경고');

check(run('docker ps').error === 'not_run', 'run 아님');
check(run('docker run -d').error === 'no_image', '이미지 없음');
check(run('docker run --name').error === 'missing_value', '값 없음');
check(run(`docker run 'nginx`).error === 'quote', '따옴표 안 닫힘');
check(run('docker run -d -e A=yes -e B=010 ghcr.io/x/y@sha256:abc').service === 'y', '서비스 이름 (다이제스트)');
if (load) {
  const s = run('docker run -e A=yes -e B=010 -e C= busybox').doc.services.busybox;
  check(s.environment.A === 'yes' && s.environment.B === '010' && s.environment.C === '', `문자열 유지 ${JSON.stringify(s.environment)}`);
}

console.log(`compose-test: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
