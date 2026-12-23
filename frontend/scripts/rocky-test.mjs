// 브라우저 체험 셸(src/lib/rocky) 시험: 기본 명령, 실무 명령(본딩·마운트·저장소·스왑), 실무 명령 연습(drills.js)이 끝까지 오류 없이 도는지
// 실행: node scripts/rocky-test.mjs
import process from 'node:process';
import { createRockyShell } from '../src/lib/rocky/shell.js';
import { DRILLS, DRILL_AREAS, matches, maskCmd, firstDiff } from '../src/content/drills.js';
import { ARTICLES } from '../src/content/articles.js';
import { PLAYBOOKS } from '../src/content/playbooks.js';
import { TOOL_IDS } from '../src/content/searchIndex.js';

let pass = 0;
let fail = 0;
const check = (ok, label, extra = '') => {
  if (ok) pass++;
  else { fail++; console.log('실패:', label, extra); }
};
const text = (lines) => lines.map((l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map((s) => s.t).join('') : l.t)).join('\n');
const errs = (lines) => lines.filter((l) => l && typeof l === 'object' && !Array.isArray(l) && l.c === 'err');

const sh = () => createRockyShell({ user: 'tester' });
const runAll = (s, cmds) => cmds.map((c) => { const r = s.exec(c); return { c, out: text(r.lines), err: errs(r.lines), code: s.serialize().last }; });
const ok = (s, c, label = c) => { const r = s.exec(c); const e = errs(r.lines); check(!e.length && s.serialize().last === 0, label, text(r.lines)); return text(r.lines); };
const bad = (s, c, re, label = c) => { const r = s.exec(c); check(s.serialize().last !== 0 && re.test(text(r.lines)), label, text(r.lines)); };

// ---------- 기본 동작이 그대로인지 ----------
{
  const s = sh();
  check(/\[tester@/.test(s.prompt()), '프롬프트');
  ok(s, 'echo hello > a.txt');
  check(ok(s, 'cat a.txt') === 'hello', 'echo > 파일 → cat');
  check(/a\.txt/.test(ok(s, 'ls')), 'ls');
  check(ok(s, 'echo a b c | wc -w').trim() === '3', '파이프');
  bad(s, 'dnf install -y tree', /superuser/, '일반 계정 dnf 거절');
  ok(s, 'sudo dnf install -y tree');
  ok(s, 'tree /tmp', 'tree 설치 후 실행');
  bad(s, 'nmcli con add type bond con-name b0 ifname b0', /Insufficient privileges/, '일반 계정 nmcli 변경 거절');
  check(/ens18/.test(ok(s, 'ip a')), 'ip a 에 ens18');
  check(/default via 192\.168\.10\.1/.test(ok(s, 'ip r')), 'ip r 기본 게이트웨이');
}

// ---------- 여러 줄 입력 (here document) ----------
{
  const s = sh();
  s.exec('cat > note.txt <<EOF');
  check(s.prompt() === '> ', 'heredoc 중 프롬프트 > ');
  s.exec('line1'); s.exec('HOME=$HOME'); s.exec('EOF');
  check(s.prompt().startsWith('[tester@'), 'heredoc 끝나면 원래 프롬프트');
  check(ok(s, 'cat note.txt') === 'line1\nHOME=/home/tester', 'heredoc 내용과 변수 치환');
  s.exec("cat > raw.txt <<'END'"); s.exec('$HOME'); s.exec('END');
  check(ok(s, 'cat raw.txt') === '$HOME', "따옴표 친 'END' 는 변수 그대로");
  s.exec('cat >> note.txt <<EOF'); s.exec('line3'); s.exec('EOF');
  check(ok(s, 'cat note.txt').split('\n').length === 3, 'cat >> 로 덧붙이기');
}

// ---------- 오류 안내 ----------
{
  const s = sh();
  s.exec('sudo -i');
  bad(s, 'mount -o loop /root/Rocky-9.6-x86_64-dvd.iso /mnt/nothere', /mount point does not exist/, '없는 마운트 위치');
  bad(s, 'mount -o loop /root/none.iso /mnt', /does not exist/, '없는 ISO');
  s.exec('cat > /etc/yum.repos.d/local.repo <<EOF'); ['[local-baseos]', 'name=x', 'baseurl=file:///mnt/iso/BaseOS', 'EOF'].forEach((l) => s.exec(l));
  bad(s, 'dnf repolist', /Curl error \(37\)/, '마운트 안 한 로컬 저장소 → repomd.xml 오류');
  bad(s, 'nmcli con add type ethernet port-type bond con-name p1 ifname ens19 controller bond9', /controller 'bond9' not found/, '없는 bond에 포트');
  bad(s, 'nmcli con add type ethernet con-name x ifname eth7', /interface 'eth7' not found/, '없는 NIC');
  bad(s, 'nmcli con mod ens18 ipv4.addresses 300.1.1.1/24', /invalid IP address/, '잘못된 IP');
  bad(s, 'swapon /etc/hostname', /read swap header failed/, 'mkswap 안 한 파일 swapon');
  bad(s, 'umount /mnt/iso', /not mounted/, '마운트 안 된 곳 umount');
  s.exec('mkdir -p /mnt/iso'); s.exec('mount -o loop,ro /root/Rocky-9.6-x86_64-dvd.iso /mnt/iso'); s.exec('cd /mnt/iso/BaseOS');
  bad(s, 'umount /mnt/iso', /target is busy/, '그 안에 있으면 umount busy');
  s.exec('cd /');
  ok(s, 'umount /mnt/iso', 'cd / 후 umount');
}

// ---------- LVM·NFS 오류 안내 ----------
{
  const s = sh();
  s.exec('sudo -i');
  bad(s, 'pvcreate /dev/sda', /No device found.*OS가 쓰는/, 'OS 디스크 pvcreate 막기');
  ok(s, 'vgcreate vg1 /dev/sdb', 'vgcreate 가 PV 자동 생성');
  bad(s, 'lvcreate -n big -L 30G vg1', /insufficient free space/, 'VG보다 큰 LV');
  ok(s, 'lvcreate -n lv1 -L 5G vg1');
  s.exec('mkdir /x');
  bad(s, 'mount /dev/vg1/lv1 /x', /wrong fs type[\s\S]*mkfs\.xfs/, 'mkfs 전에 mount');
  ok(s, 'mkfs.xfs /dev/vg1/lv1');
  bad(s, 'mkfs.xfs /dev/vg1/lv1', /Use the -f option/, '이미 있는 파일시스템 덮어쓰기 방지');
  ok(s, 'mount /dev/mapper/vg1-lv1 /x', '/dev/mapper 경로로 mount');
  ok(s, 'echo data > /x/a.txt');
  ok(s, 'lvextend -L +2G /dev/vg1/lv1', '-r 없이 lvextend');
  check(/^\/dev\/mapper\/vg1-lv1\s+5\.0G/m.test(ok(s, 'df -h /x')), '-r 없으면 df 는 그대로 5G');
  check(/data blocks changed/.test(ok(s, 'xfs_growfs /x')), 'xfs_growfs 로 늘리기');
  check(/^\/dev\/mapper\/vg1-lv1\s+7\.0G/m.test(ok(s, 'df -h /x')), 'xfs_growfs 후 7G');
  bad(s, 'lvreduce -L -1G /dev/vg1/lv1', /not supported \(xfs\)/, 'xfs 줄이기 거절');
  bad(s, 'lvremove -y /dev/vg1/lv1', /in use/, '마운트 중 lvremove 거절');
  ok(s, 'umount /x');
  check(!/a\.txt/.test(ok(s, 'ls /x')), 'umount 하면 파일이 안 보임');
  ok(s, 'mount /dev/vg1/lv1 /x');
  check(/a\.txt/.test(ok(s, 'ls /x')), '다시 mount 하면 파일이 그대로');
  const uuidLine = ok(s, 'blkid /dev/vg1/lv1'); const u = (uuidLine.match(/UUID="([^"]+)"/) || [])[1];
  check(!!u, 'blkid UUID');
  ok(s, 'umount /x'); ok(s, `echo "UUID=${u} /x xfs defaults 0 0" >> /etc/fstab`); ok(s, 'mount -a', 'fstab UUID= 로 mount -a');
  check(/vg1-lv1.*\/x/.test(ok(s, 'lsblk')), 'lsblk 에 LV와 마운트 위치');
  check(/vg1\s+1\s+1/.test(ok(s, 'vgs')), 'vgs');
  bad(s, 'mount -t nfs localhost:/srv/none /mnt', /mount\.nfs: Connection refused|helper program/, 'NFS 서버 없이 mount');
  ok(s, 'dnf install -y nfs-utils'); ok(s, 'mkdir -p /srv/a'); ok(s, 'systemctl enable --now nfs-server');
  ok(s, 'echo "/srv/a *(rw)" >> /etc/exports');
  s.exec('mkdir -p /mnt/a');
  bad(s, 'mount -t nfs localhost:/srv/a /mnt/a', /access denied[\s\S]*exportfs -r/, 'exportfs -r 안 하고 mount');
  ok(s, 'exportfs -r'); ok(s, 'mount -t nfs localhost:/srv/a /mnt/a');
  ok(s, 'echo shared > /srv/a/f.txt');
  check(ok(s, 'cat /mnt/a/f.txt') === 'shared', 'NFS 로 붙인 폴더에서 서버 파일이 보임');
  check(/\(sync,wdelay,hide,no_subtree_check,sec=sys,rw,secure,root_squash,no_all_squash\)/.test(ok(s, 'exportfs -v')), 'exportfs -v 기본 옵션');
}

// ---------- 실무 명령 연습 데이터 ----------
check(new Set(DRILLS.map((d) => d.slug)).size === DRILLS.length, '연습 slug 중복 없음');
const PRIVATE_IP = /\b(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)\b/;
for (const d of DRILLS) {
  const id = d.slug;
  check(/^[a-z0-9-]+$/.test(id) && d.title && d.desc?.length >= 30, `${id}: slug·제목·설명`);
  check(DRILL_AREAS.includes(d.area), `${id}: 분야`);
  check(d.steps.length >= 5, `${id}: 단계 5개 이상`);
  check(!PRIVATE_IP.test(JSON.stringify(d)), `${id}: 내부 IP 없음 (예시는 192.0.2.x)`);
  for (const t of d.related?.tools || []) check(TOOL_IDS.includes(t), `${id}: 도구 ${t}`);
  for (const l of d.related?.learn || []) check(ARTICLES.some((a) => a.slug === l), `${id}: 학습 글 ${l}`);
  if (d.related?.playbook) check(PLAYBOOKS.some((p) => p.slug === d.related.playbook), `${id}: 절차서 ${d.related.playbook}`);
  d.steps.forEach((st, i) => {
    const tag = `${id} #${i + 1}`;
    check(st.cmd && st.desc, `${tag}: 명령·설명`);
    (st.blanks || []).forEach((b) => check(st.cmd.includes(b), `${tag}: 빈칸 "${b}" 이 명령 안에 있음`));
    check(!st.blanks?.length || maskCmd(st) !== st.cmd, `${tag}: 빈칸이 실제로 가려짐`);
    check(matches(st, st.cmd) && matches(st, `  ${st.cmd}  `), `${tag}: 자기 자신과 일치 (앞뒤 공백 무시)`);
    check(!matches(st, st.cmd + 'x') && firstDiff(st.cmd, st.cmd + 'x') === st.cmd.trim().replace(/\s+/g, ' ').length, `${tag}: 틀린 입력 판정`);
    if (!d.shell) check(Array.isArray(st.out), `${tag}: 셸 없는 연습은 out 필요`);
  });
  if (!d.shell) continue;
  // 체험 셸에서 처음부터 끝까지 실행 (대체 명령은 같은 상태에서 따로 시험)
  const s = sh();
  let broken = false;
  for (const [i, st] of d.steps.entries()) {
    const r = s.exec(st.cmd); const e = errs(r.lines);
    if (e.length || s.serialize().last !== 0) { broken = true; check(false, `${id} #${i + 1} 셸 실행: ${st.cmd}`, text(r.lines)); break; }
  }
  check(!broken, `${id}: 셸에서 끝까지 실행`);
  if (!broken && id === 'network-bonding') {
    const st = s.serialize();
    check(st.net.cons.filter((c) => c.controller === 'bond0').length === 2, 'bond0 포트 2개');
    check(/Currently Active Slave: ens19/.test(ok(s, 'cat /proc/net/bonding/bond0')), '되살린 뒤 ens19 활성 (ens20만 남았을 땐 ens20)');
    check(/bond0\s+UP\s+192\.0\.2\.10\/24/.test(ok(s, 'ip -br a')), 'ip -br a 에 bond0 주소');
    check(/default via 192\.0\.2\.1 dev bond0|default via 192\.168\.10\.1/.test(ok(s, 'ip r')), 'ip r');
  }
  if (!broken && id === 'local-repo-iso') {
    const rl = ok(s, 'dnf repolist');
    check(/local-baseos/.test(rl) && /local-appstream/.test(rl) && !/^baseos /m.test(rl), 'repolist 에 로컬만');
    check(/\/dev\/loop0 on \/mnt\/iso type iso9660/.test(ok(s, 'mount')), 'mount 목록에 ISO');
    check(/\/mnt\/iso/.test(ok(s, 'df -h')), 'df -h 에 /mnt/iso');
    check(/loop0.*\/mnt\/iso/.test(ok(s, 'lsblk')), 'lsblk 에 loop0');
  }
  if (!broken && id === 'offline-rpm-repo') check(/httpd-tools/.test(ok(s, 'ls /srv/repo')), '--resolve 로 의존성까지 받음');
  if (!broken && id === 'swap-file') {
    check(/Swap:\s+6\.0Gi/.test(ok(s, 'free -h')), 'free -h 스왑 6.0Gi');
    check(/\/swapfile\s+file\s+2G/.test(ok(s, 'swapon --show')), 'swapon --show');
  }
  if (!broken && id === 'lvm-add-extend') check(/^\/dev\/mapper\/datavg-datalv\s+15G/m.test(ok(s, 'df -h /data')), 'LVM 연습 끝나면 /data 15G');
  if (!broken && id === 'nfs-share') check(/localhost:\/srv\/share on \/mnt\/nfs type nfs4/.test(ok(s, 'mount')), 'NFS 마운트 목록');
  if (!broken && id === 'web-server-firewall') check(/hello from web01/.test(ok(s, 'curl localhost')), 'curl 로 첫 페이지');
  // 대체 명령도 셸에서 되는지 (새 셸에서 그 단계 직전까지 진행 후)
  d.steps.forEach((st, i) => (st.alt || []).forEach((alt) => {
    const s2 = sh(); d.steps.slice(0, i).forEach((p) => s2.exec(p.cmd));
    const r = s2.exec(alt);
    check(!errs(r.lines).length && s2.serialize().last === 0, `${id} #${i + 1} 대체 명령: ${alt}`, text(r.lines));
  }));
}

console.log(`\n체험 셸·실무 명령 연습: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
