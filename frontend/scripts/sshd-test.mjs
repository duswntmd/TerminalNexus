// sshd_config 보안 점검 판정을 확인한다.
// 실행: node scripts/sshd-test.mjs
import { SSHD_SAMPLE, checkSshd, hardeningSnippet, parseSshd, summarize } from '../src/pages/tools/sshdLogic.js';

let pass = 0; let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };
const st = (r, id) => r.items.find((x) => x.id === id)?.status;

// 예시: root yes, cbc 암호 → 취약
const s = checkSshd(SSHD_SAMPLE);
check(st(s, 'permitrootlogin') === 'bad', '예시 root yes 는 취약');
check(st(s, 'ciphers') === 'bad', 'cbc 들어간 Ciphers 는 취약');
check(st(s, 'x11forwarding') === 'warn' && st(s, 'clientaliveinterval') === 'warn', 'X11·세션 타임아웃은 확인');
check(s.includes[0]?.beforeSettings === true, '맨 위 Include 인식');
const snip = hardeningSnippet(s.items);
check(/PermitRootLogin no/.test(snip) && /00-hardening/.test(snip) && !/PasswordAuthentication/.test(snip), '조각: root no 포함, 비밀번호 끄기는 넣지 않음');

// 처음 나온 값이 이긴다, Match 아래는 전역 아님, 주석·= 형식
const p = parseSshd('PermitRootLogin no\nPermitRootLogin yes  # 무시됨\nMaxAuthTries=3\nMatch User backup\n  PermitRootLogin yes\n');
check(p.values.permitrootlogin.value === 'no' && p.dupes.length === 1 && p.dupes[0].ignored === 2, '같은 키는 처음 값만, 중복 기록');
check(p.values.maxauthtries.value === '3', 'Key=value 형식');
check(p.matchLine === 4, 'Match 줄 기록, 그 아래는 읽지 않음');

// 잘 잠근 설정 → 취약 0
const good = checkSshd(`PermitRootLogin no
PasswordAuthentication no
MaxAuthTries 4
LoginGraceTime 30s
ClientAliveInterval 300
ClientAliveCountMax 2
X11Forwarding no
Banner /etc/issue.net
AllowGroups wheel
Ciphers aes256-gcm@openssh.com,aes256-ctr`);
const sum = summarize(good.items);
check(sum.bad === 0 && sum.warn === 0, `잠근 설정은 취약·확인 0 (${JSON.stringify(sum)})`);
check(hardeningSnippet(good.items) === '', '고칠 것 없으면 조각 없음');

// 세션 타임아웃 계산: 300 × 3 = 900 > 600 → 확인
check(st(checkSshd('ClientAliveInterval 300\nClientAliveCountMax 3'), 'clientaliveinterval') === 'warn', '300×3=900초는 기준 초과');
check(st(checkSshd('ClientAliveInterval 5m\nClientAliveCountMax 1'), 'clientaliveinterval') === 'ok', '5m 단위 읽기');
// 기본값 판정(RHEL 9): 아무것도 없으면 root 는 prohibit-password → 확인, 빈 비밀번호는 양호
const empty = checkSshd('');
check(st(empty, 'permitrootlogin') === 'warn' && empty.items.find((x) => x.id === 'permitrootlogin').isDefault, '빈 설정은 기본값으로 판정');
check(st(empty, 'permitemptypasswords') === 'ok', '빈 비밀번호 기본 no');
check(st(checkSshd('IgnoreRhosts no\nPermitUserEnvironment yes'), 'ignorerhosts') === 'bad', 'IgnoreRhosts no 취약');
check(st(checkSshd('MACs hmac-sha2-256,hmac-md5'), 'macs') === 'bad', 'md5 MAC 취약');
check(st(checkSshd('KexAlgorithms curve25519-sha256,diffie-hellman-group1-sha1'), 'kexalgorithms') === 'bad', 'group1-sha1 취약');

// sshd -T 출력 인식
const T = ['port 22', 'permitrootlogin no', ...Array.from({ length: 50 }, (_, i) => `option${i} value`)].join('\n');
check(checkSshd(T).effective === true, 'sshd -T 출력은 실제 적용값으로');

console.log(`sshd 점검: ${pass} 통과, ${fail} 실패`);
if (fail) process.exit(1);
