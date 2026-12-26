// 유닛 파일 점검 시험: node scripts/systemd-check-test.mjs
import { checkUnit, UNIT_SAMPLE } from '../src/pages/tools/systemdLogic.js';

let pass = 0; let fail = 0;
const check = (ok, name, detail = '') => { if (ok) pass++; else { fail++; console.log(`실패: ${name} ${detail}`); } };
const ids = (t, st) => checkUnit(t).items.filter((x) => !st || x.status === st).map((x) => x.id.replace(/-\d+$/, ''));

const s = ids(UNIT_SAMPLE);
['rel', 'shell', 'bg', 'java', 'envsec', 'wd', 'user', 'restart', 'net'].forEach((id) => check(s.includes(id), `예시에서 ${id} 를 찾음`, s.join(',')));
check(ids(UNIT_SAMPLE, 'ok').includes('install'), '예시의 WantedBy 는 양호');
check(!JSON.stringify(checkUnit(UNIT_SAMPLE)).includes('secret123'), '비밀번호 값은 가려서 보여 줌');

const good = `[Unit]
Description=Good
After=network-online.target
Wants=network-online.target

[Service]
User=app
ExecStart=/usr/bin/java -jar /opt/a/app.jar
SuccessExitStatus=143
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target`;
check(ids(good, 'bad').length === 0 && ids(good, 'warn').length === 0, '잘 쓴 유닛은 취약·확인 0', ids(good).join(','));

check(ids('[Service]\nExecstart=/bin/true').includes('case'), '대소문자 틀린 키');
check(ids('[Unit]\nExecStart=/bin/true').includes('wsec'), '구역이 틀린 키');
check(ids('[Service]\nExecStrat=/bin/true').includes('unk'), '오타 키');
check(ids('ExecStart=/bin/true').includes('nosec'), '구역 밖 줄');
check(ids('[Service]\nExecStart=/a\nExecStart=/b').includes('multiexec'), 'ExecStart 두 개');
check(!ids('[Service]\nType=oneshot\nExecStart=/a\nExecStart=/b').includes('multiexec'), 'oneshot 은 여러 개 허용');
check(!ids("[Service]\nExecStart=/bin/bash -c 'a | b > c'").includes('shell'), 'bash -c 로 감싸면 셸 기호 허용');
check(ids('[Service]\nType=forking\nExecStart=/a').includes('pidfile'), 'forking 에 PIDFile 없음');
check(ids('[Unit]\nAfter=network-online.target\n[Service]\nExecStart=/a').includes('online'), 'network-online 에 Wants 없음');
check(ids('[Service]\nUser=root\nExecStart=/a', 'warn').includes('user'), 'User=root 경고');
check(ids('[Service]\nExecStart=/a').includes('install'), '[Install] 없음');

console.log(`\nsystemd 유닛 점검: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
