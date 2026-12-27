// logrotate 설정 해석기·점검기 시험. 실행: node scripts/logrotate-test.mjs
import { parseLogrotate, checkLogrotate, parseSize, effectiveOpts, recommendLogrotate, LOGROTATE_SAMPLE } from '../src/lib/logrotate.js';

let pass = 0; let fail = 0;
const ok = (c, msg, extra) => { if (c) pass++; else { fail++; console.log('실패:', msg, extra ?? ''); } };
const has = (r, re, lv) => r.some((x) => re.test(x.msg) && (!lv || x.level === lv));

ok(parseSize('100M') === 104857600 && parseSize('1G') === 1073741824 && parseSize('512k') === 524288 && parseSize('10') === 10, 'size 단위');
ok(parseSize('1.5G') === null && parseSize('') === null, '잘못된 size');

// 여러 줄 경로 + 스크립트 + 전역
const p = parseLogrotate(`weekly
rotate 4
/var/log/cron
/var/log/messages
{
    missingok
    sharedscripts
    postrotate
        /usr/bin/systemctl -s HUP kill rsyslog.service
    endscript
}
"/var/log/my app/*.log" {
  daily
  rotate 7
  create 0640 app app
  su app app
}`);
ok(!p.errors.length, '정상 설정은 오류 없음', JSON.stringify(p.errors));
ok(p.blocks.length === 2 && p.blocks[0].paths.join() === '/var/log/cron,/var/log/messages', '다음 줄 { 앞의 경로 여러 개');
ok(p.blocks[0].opts.scripts.postrotate[0].startsWith('/usr/bin/systemctl'), 'postrotate 본문');
ok(p.blocks[1].paths[0] === '/var/log/my app/*.log', '따옴표 경로');
ok(p.blocks[1].opts.create.mode === '0640' && p.blocks[1].opts.su.user === 'app', 'create·su 값');
const e0 = effectiveOpts(p.globals, p.blocks[0]);
ok(e0.rotate === 4 && e0.period === 'weekly' && e0.missingok, '전역 값이 블록에 적용');
ok(effectiveOpts(p.globals, p.blocks[1]).rotate === 7, '블록 값이 전역보다 우선');

// 오류
const bad = parseLogrotate(`/var/log/a.log {
  rotat 3
  rotate
  size 1.5G
  create abc
  postrotate
    echo hi
}`);
const msgs = bad.errors.map((e) => e.msg).join('|');
ok(bad.errors.some((e) => e.unknown === 'rotat' && e.line === 2), '오타 옵션', msgs);
ok(/rotate 뒤에 숫자/.test(msgs) && /size 값/.test(msgs) && /8진수/.test(msgs), '값 오류들', msgs);
ok(/endscript/.test(msgs) && /'\}' 로 닫지/.test(msgs), '닫지 않은 스크립트·블록', msgs);
ok(parseLogrotate('}\n').errors.length === 1, '짝 없는 }');
ok(/'\{' 가 없습니다/.test(parseLogrotate('/var/log/x.log\nrotate 3\n').errors.map((e) => e.msg).join()), '경로 뒤 { 없음');
ok(/다른 블록/.test(parseLogrotate('/a {\n/b {\n}\n}\n').errors.map((e) => e.msg).join()), '중첩 블록');

// 점검
const s = checkLogrotate(LOGROTATE_SAMPLE);
ok(has(s, /rotate 가 없거나 0/, 'warn'), '예시: rotate 0 경고');
ok(has(s, /폴더 전체\(\*\)/, 'warn'), '예시: * 경고');
ok(has(s, /copytruncate 도 postrotate/, 'warn'), '예시: 재열기 없음 경고');
ok(has(s, /daily·weekly 는 무시/, 'info'), '예시: size 와 daily');
const good = checkLogrotate(recommendLogrotate(LOGROTATE_SAMPLE));
ok(!good.some((x) => x.level !== 'info'), '권장 설정은 경고·오류 없음', JSON.stringify(good));
ok(recommendLogrotate(LOGROTATE_SAMPLE).startsWith('/var/log/myapp/*.log {'), '권장 설정은 *.log 로 고침');
ok(has(checkLogrotate('var/log/a.log {\n rotate 3\n}'), /절대 경로/, 'error') === false, '상대 경로는 블록으로 안 읽힘(오류로 잡힘)');
ok(checkLogrotate('var/log/a.log {\n rotate 3\n}').some((x) => x.level === 'error'), '상대 경로 줄은 오류');
ok(has(checkLogrotate('/var/log/a/*.log {\n rotate 3\n postrotate\n  kill -HUP 1\n endscript\n}'), /sharedscripts/, 'warn'), '여러 파일 + postrotate 에 sharedscripts 없음');
ok(has(checkLogrotate('/var/log/a.log {\n rotate 3\n delaycompress\n copytruncate\n}'), /delaycompress 는 compress/, 'warn'), 'delaycompress 만');
ok(has(checkLogrotate(''), /로그 블록이 없습니다/), '빈 설정');

console.log(`logrotate 점검: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
