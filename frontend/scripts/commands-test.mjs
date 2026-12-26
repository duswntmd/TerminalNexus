// 리눅스 명령어 사전 형식, 사용처 찾기, 사이트 검색 연결을 확인한다.
// 실행: node scripts/commands-test.mjs
import fs from 'fs';
import { COMMANDS, COMMAND_CATS } from '../src/content/commands.js';
import { commandsIn, usedIn, dictEntriesIn, runnableInShell } from '../src/content/commandRefs.js';
import { SHELL_COMMANDS } from '../src/content/shellCommands.js';
import { createRockyShell } from '../src/lib/rocky/shell.js';
import { PLAYBOOKS } from '../src/content/playbooks.js';
import { DRILLS } from '../src/content/drills.js';
import { ARTICLES } from '../src/content/articles.js';
import { buildIndex, search, TOOL_IDS } from '../src/content/searchIndex.js';

const ko = JSON.parse(fs.readFileSync(new URL('../src/locales/ko.json', import.meta.url), 'utf8'));
const t = (key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ko) ?? key;

let pass = 0; let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };

const cats = new Set(COMMAND_CATS.map(([k]) => k));
const names = new Set();
const PRIVATE = /\b(10\.(?!0\.0\.10\b)\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+)\b/;
for (const c of COMMANDS) {
  check(/^[a-z][\w.-]*$/.test(c.name), `${c.name}: 이름은 주소에 쓸 수 있는 글자`);
  check(!names.has(c.name), `${c.name}: 중복`); names.add(c.name);
  check(cats.has(c.cat), `${c.name}: 분류 ${c.cat}`);
  check(c.summary?.length >= 10 && c.summary.endsWith('.'), `${c.name}: 요약은 10자 이상, 마침표로 끝`);
  check(c.syntax?.length > 0, `${c.name}: 형식`);
  check(Array.isArray(c.ex) && c.ex.length >= 2 && c.ex.every(([cmd, d]) => cmd && d), `${c.name}: 예시 2개 이상 [명령, 설명]`);
  check(c.tip?.length >= 30, `${c.name}: 현장 주의점 30자 이상`);
  check((c.tip.match(/`/g) || []).length % 2 === 0, `${c.name}: 주의점의 \` 짝`);
  check(!c.tool || TOOL_IDS.includes(c.tool), `${c.name}: 도구 ${c.tool}`);
  const all = JSON.stringify(c);
  check(!PRIVATE.test(all) || /10\.0\.0\.10/.test(all), `${c.name}: 사설 IP 대신 192.0.2.x`);
  check(!/tnhub\.kr/.test(all), `${c.name}: 사이트 주소 넣지 않기`);
}
for (const c of COMMANDS) for (const n of c.see || []) check(names.has(n), `${c.name}: 함께 보는 명령 ${n} 이 사전에 있음`);

// 사용처 찾기
const s = commandsIn('sudo systemctl restart nginx && journalctl -u nginx | tail -20\n# 주석 ls\n[root@esxi01:~] vim-cmd vmsvc/getallvms\nVAR=1 df -h; $(uname -r)');
check(['systemctl', 'journalctl', 'tail', 'vim-cmd', 'df', 'uname'].every((x) => s.has(x)), `commandsIn 기본: ${[...s]}`);
check(!s.has('sudo') && !s.has('ls') && !s.has('nginx'), 'sudo·주석·인자는 명령이 아님');
const u = usedIn('systemctl', { PLAYBOOKS, DRILLS, ARTICLES });
check(u.playbooks.length >= 5 && u.articles.length >= 3, 'systemctl 은 여러 절차서·글에 나옴');
const pv = usedIn('pvs', { PLAYBOOKS, DRILLS, ARTICLES });
check(pv.playbooks.length + pv.drills.length > 0, 'pvs 항목은 vgs·lvs 쓰임도 함께');
const linked = COMMANDS.filter((c) => { const r = usedIn(c.name, { PLAYBOOKS, DRILLS, ARTICLES }); return r.playbooks.length + r.drills.length + r.articles.length > 0; });
check(linked.length >= COMMANDS.length * 0.75, `사전 명령의 3/4 이상이 사이트 내용과 연결 (${linked.length}/${COMMANDS.length})`);

const chips = dictEntriesIn('pvresize /dev/sda3\nvgs\nlvextend -r -l +100%FREE /dev/rl/root && df -h', COMMANDS).map((c) => c.name);
check(chips.join() === 'pvs,lvextend,df', `단계 명령 칩: vgs 는 pvs 항목으로, 사전에 없는 pvresize 는 빼기 (${chips})`);

// 실습 셸 연결: 이름 목록이 셸과 맞고, "셸에서 쳐 보기" 예시는 셸에서 command not found 가 나지 않는다
{
  const known = new Set(createRockyShell({ user: 'tester' }).complete('').options);
  for (const c of SHELL_COMMANDS) check(known.has(c), `셸 명령 목록의 ${c} 가 실제 셸에 있음`);
  const sh = createRockyShell({ user: 'tester' });
  sh.exec('sudo -i');
  let n = 0;
  for (const c of COMMANDS) for (const [cmd] of c.ex) {
    if (!runnableInShell(cmd, SHELL_COMMANDS)) continue;
    n++;
    const out = sh.exec(cmd).lines.map((l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map((x) => x.t).join('') : l.t)).join('\n');
    check(!/command not found/.test(out), `${c.name}: 셸에서 "${cmd}" 가 command not found`);
  }
  check(n >= 80, `셸에서 쳐 볼 수 있는 예시가 충분함 (${n})`);
  check(!runnableInShell('cat > a <<EOF', SHELL_COMMANDS) && !runnableInShell('rsync -av a b', SHELL_COMMANDS), '여러 줄·셸에 없는 명령은 제외');
}

// 검색
const index = buildIndex(t);
check(search(index, 'lvextend')[0]?.path === '/commands/lvextend', 'lvextend 검색 첫 결과는 사전');
check(search(index, 'inode').some((r) => r.path === '/commands/df'), '본문(inode)으로도 찾음');
check(t('commands.title') !== 'commands.title' && t('nav.commands.name') !== 'nav.commands.name', '문구 있음');

console.log(`명령어 사전: ${pass} 통과, ${fail} 실패`);
if (fail) process.exit(1);
