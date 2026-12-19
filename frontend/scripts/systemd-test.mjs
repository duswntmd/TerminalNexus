// systemd 서비스 파일 생성기(src/pages/tools/systemdLogic.js) 확인. 실행: node scripts/systemd-test.mjs
import { buildSystemd, unitName } from '../src/pages/tools/systemdLogic.js';

let pass = 0;
let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };
const has = (r, line) => r.text.split('\n').includes(line);

const base = { name: 'myapp', desc: 'My app', user: 'app', workdir: '/opt/myapp', exec: '/usr/bin/java -Xmx512m -jar /opt/myapp/app.jar', envFile: '', env: '', restart: 'on-failure', hardening: true, memoryMax: '' };
let r = buildSystemd(base);
check(r.unit === 'myapp', '이름');
check(has(r, '[Unit]') && has(r, '[Service]') && has(r, '[Install]'), '세 구역');
check(has(r, 'User=app') && has(r, 'Group=app'), '사용자');
check(has(r, 'SuccessExitStatus=143'), '자바 143');
check(has(r, 'Restart=on-failure') && has(r, 'RestartSec=5'), '재시작');
check(has(r, 'ProtectHome=true') && has(r, 'ProtectSystem=full'), '보호');
check(r.warnings.length === 0, `경고 없음 ${r.warnings}`);
check(r.text.indexOf('[Service]') < r.text.indexOf('ExecStart=') && r.text.indexOf('ExecStart=') < r.text.indexOf('[Install]'), 'ExecStart 위치');

r = buildSystemd({ ...base, exec: 'node server.js', user: 'root' });
check(r.warnings.includes('exec_relative') && r.warnings.includes('root'), '상대 경로·root 경고');
check(!has(r, 'SuccessExitStatus=143'), 'node 는 143 없음');

r = buildSystemd({ ...base, workdir: '/home/pi/app', exec: '/home/pi/app/run.sh' });
check(!r.text.includes('ProtectHome') && r.warnings.includes('home'), 'home 아래면 ProtectHome 빼고 경고');

r = buildSystemd({ ...base, hardening: false, restart: 'no' });
check(!r.text.includes('NoNewPrivileges') && !r.text.includes('Restart='), '보호·재시작 끔');

r = buildSystemd({ ...base, env: 'SPRING_PROFILES_ACTIVE=prod\n# 주석\nMSG=a "b" 100%\nbad line', exec: '/usr/bin/date +%Y' });
check(has(r, 'Environment="SPRING_PROFILES_ACTIVE=prod"'), '환경 변수');
check(has(r, 'Environment="MSG=a \\"b\\" 100%%"'), `따옴표·% 이스케이프`);
check(has(r, 'ExecStart=/usr/bin/date +%%Y'), 'ExecStart % 이스케이프');
check(r.warnings.includes('env_bad'), '잘못된 환경 변수 경고');

r = buildSystemd({ ...base, envFile: '/etc/myapp.env', memoryMax: '512m' });
check(has(r, 'EnvironmentFile=-/etc/myapp.env') && has(r, 'MemoryMax=512M'), '환경 파일·메모리');
check(buildSystemd({ ...base, memoryMax: 'lots' }).warnings.includes('mem_bad'), '메모리 형식 경고');

check(unitName('my app.service') === 'my-app' && unitName('') === 'app' && unitName('web@1') === 'web@1', '이름 정리');
check(buildSystemd({ ...base, exec: '' }).warnings.includes('exec_empty'), '빈 명령 경고');

console.log(`systemd-test: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
