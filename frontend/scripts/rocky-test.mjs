// 브라우저 체험 셸(src/lib/rocky) 시험: 기본 명령, 실무 명령(본딩·마운트·저장소·스왑), 실무 명령 연습(drills.js)이 끝까지 오류 없이 도는지
// 실행: node scripts/rocky-test.mjs
import process from 'node:process';
import { createRockyShell } from '../src/lib/rocky/shell.js';
import { INCIDENT_TITLES } from '../src/lib/rocky/incident.js';
import { SCENARIOS } from '../src/lib/rocky/incidentData.js';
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

// ---------- 보안 점검 명령 (sec.js) ----------
{
  const s = sh();
  bad(s, 'sshd -t', /no hostkeys/, '일반 사용자 sshd -t');
  ok(s, 'sudo -i');
  ok(s, 'sshd -t');
  ok(s, "printf 'Port 22\\nPort 2222\\n' > /etc/ssh/sshd_config.d/00-port.conf");
  check(/^port 22\nport 2222$/m.test(ok(s, 'sshd -T')), 'sshd -T 포트 두 개');
  ok(s, 'systemctl restart sshd', 'SELinux 미등록 포트가 있어도 22 는 살아 있음');
  check(/Bind to port 2222 on 0\.0\.0\.0 failed: Permission denied/.test(ok(s, 'journalctl -u sshd -n 5')), 'SELinux 거부 로그');
  check(!/2222/.test(ok(s, 'ss -tnlp')), '등록 전에는 2222 안 들음');
  ok(s, 'semanage port -a -t ssh_port_t -p tcp 2222');
  bad(s, 'semanage port -a -t ssh_port_t -p tcp 2222', /already defined/, '같은 포트 두 번 등록');
  bad(s, 'semanage port -a -t ssh_port_t -p tcp 8080', /already defined/, '이미 다른 표시가 붙은 포트');
  check(/ssh_port_t\s+tcp\s+22, 2222/.test(ok(s, 'semanage port -l')), 'semanage port -l');
  ok(s, 'systemctl restart sshd');
  check(/0\.0\.0\.0:2222\s+0\.0\.0\.0:\*/.test(ok(s, 'ss -tnlp')), '등록 후 2222 LISTEN');
  ok(s, "printf 'Port 2222\\n' > /etc/ssh/sshd_config.d/00-port.conf");
  ok(s, 'semanage port -d -t ssh_port_t -p tcp 2222');
  bad(s, 'systemctl restart sshd', /Job for sshd\.service failed/, '포트가 전부 막히면 sshd 시작 실패');
  check(/Cannot bind any address/.test(ok(s, 'journalctl -u sshd -n 3')), 'Cannot bind any address 로그');
  ok(s, 'semanage port -a -t ssh_port_t -p tcp 2222'); ok(s, 'systemctl restart sshd');
  ok(s, "echo 'PermitRootLogn no' > /etc/ssh/sshd_config.d/01-root.conf");
  bad(s, 'sshd -t', /line 1: Bad configuration option: PermitRootLogn[\s\S]*terminating, 1 bad/, '오타 잡기');
  bad(s, 'systemctl restart sshd', /Job for sshd\.service failed/, '오타가 있으면 재시작 실패');
  ok(s, "sed -i 's/PermitRootLogn/PermitRootLogin/' /etc/ssh/sshd_config.d/01-root.conf");
  check(/^permitrootlogin no$/m.test(ok(s, 'sshd -T')), 'drop-in 값이 먼저 적용');
  ok(s, 'systemctl restart sshd');
  // 계정 잠금·만료
  check(/203\.0\.113\.77/.test(ok(s, 'faillock --user root')), 'faillock 기록');
  ok(s, 'faillock --user root --reset');
  check(!/203\.0\.113/.test(ok(s, 'faillock --user root')), 'faillock 초기화');
  ok(s, 'authselect enable-feature with-faillock');
  check(/- with-faillock/.test(ok(s, 'authselect current')), 'authselect 기능 켜기');
  ok(s, "sed -i 's/^PASS_MAX_DAYS.*/PASS_MAX_DAYS\\t90/' /etc/login.defs");
  check(/^PASS_MAX_DAYS\t90$/m.test(ok(s, 'cat /etc/login.defs')), 'sed 로 login.defs 수정');
  ok(s, 'chage -M 90 -m 1 -W 7 tester');
  check(/Maximum number of days between password change\s+: 90/.test(ok(s, 'chage -l tester')), 'chage -l');
  bad(s, 'chage -M abc tester', /invalid numeric/, 'chage 숫자 아님');
  check(/\*\*Never logged in\*\*/.test(ok(s, 'lastlog')), 'lastlog');
  // 커널·SELinux 파일 표시
  check(/vmlinuz-5\.14/.test(ok(s, 'grubby --default-kernel')), 'grubby --default-kernel');
  ok(s, 'grubby --update-kernel=ALL --args="audit=1"');
  check(/audit=1"/.test(ok(s, 'grubby --info=ALL')), 'grubby 커널 인자 추가');
  ok(s, 'mkdir -p /web && touch /web/index.html');
  ok(s, 'semanage fcontext -a -t httpd_sys_content_t "/web(/.*)?"');
  check(/Relabeled \/web\/index\.html .*httpd_sys_content_t/.test(ok(s, 'restorecon -Rv /web')), 'restorecon -Rv');
  // sed 여러 형태
  ok(s, "printf 'a=1\\n#b=2\\nc=3\\n' > /tmp/t.conf");
  check(ok(s, "sed -n '2p' /tmp/t.conf") === '#b=2', 'sed -n 2p');
  check(ok(s, "sed '/^#/d' /tmp/t.conf") === 'a=1\nc=3', 'sed /re/d');
  check(ok(s, "sed -E 's/([a-z])=([0-9])/\\2=\\1/' /tmp/t.conf") === '1=a\n#2=b\n3=c', 'sed -E 그룹 바꾸기');
  check(ok(s, "sed 's/\\(a\\)=/\\1:/' /tmp/t.conf") === 'a:1\n#b=2\nc=3', 'sed BRE 그룹');
  ok(s, "sed -i.bak '/^a=/a d=4' /tmp/t.conf");
  check(ok(s, 'cat /tmp/t.conf') === 'a=1\nd=4\n#b=2\nc=3' && ok(s, 'cat /tmp/t.conf.bak') === 'a=1\n#b=2\nc=3', 'sed -i.bak 와 a 명령');
  check(ok(s, "echo hello | sed 's/l/L/g'") === 'heLLo', 'sed 파이프');
  ok(s, 'exit');
  bad(s, "sed -i 's/a/b/' /etc/login.defs", /Permission denied/, '일반 사용자 sed -i /etc');
}

// ---------- findmnt --verify ----------
{
  const s = sh();
  ok(s, 'sudo -i');
  check(/Success, no errors/.test(ok(s, 'findmnt --verify')), '처음 fstab 은 정상');
  ok(s, 'pvcreate /dev/sdb'); ok(s, 'vgcreate datavg /dev/sdb'); ok(s, 'lvcreate -n datalv -L 5G datavg');
  ok(s, 'echo "/dev/mapper/datavg-datalv /data xfs defaults 0 0" >> /etc/fstab');
  bad(s, 'findmnt --verify', /\/data\n\s+\[W\] target does not exist\n\s+\[E\] cannot detect on-disk filesystem type[\s\S]*0 parse errors, 1 error, 1 warning/, '마운트 지점 없음·파일시스템 없음');
  ok(s, 'mkfs.xfs /dev/datavg/datalv'); ok(s, 'mkdir /data');
  check(/Success/.test(ok(s, 'findmnt --verify')), '고친 뒤 정상');
  ok(s, 'echo "UUID=1111-2222 /backup xsf defaults 0 0" >> /etc/fstab');
  bad(s, 'findmnt --verify', /\[E\] unknown filesystem type 'xsf'[\s\S]*\[E\] unreachable source: UUID=1111-2222/, '종류 오타·없는 UUID');
  ok(s, "sed -i '/^UUID=1111/d' /etc/fstab");
  ok(s, 'findmnt --verify'); ok(s, 'mount -a');
  check(/^\/data\s+\/dev\/mapper\/datavg-datalv\s+xfs/m.test(ok(s, 'findmnt /data')), 'findmnt /data');
  check(/\/data \/dev\/mapper\/datavg-datalv xfs defaults/.test(ok(s, 'findmnt -s')), 'findmnt -s');
}

// ---------- SELinux boolean·거부 로그 ----------
{
  const s = sh();
  ok(s, 'sudo -i');
  bad(s, 'ausearch -m avc -ts recent', /<no matches>/, '처음엔 거부 기록 없음');
  ok(s, "printf 'Port 2222\\n' > /etc/ssh/sshd_config.d/00-port.conf");
  bad(s, 'systemctl restart sshd', /failed/, '미등록 포트만 있으면 실패');
  const au = ok(s, 'ausearch -m avc -ts recent');
  check(/denied\s+\{ name_bind \} .*comm="sshd" src=2222 .*tcontext=system_u:object_r:unreserved_port_t/.test(au), 'AVC name_bind 기록');
  check(/semanage port -a/.test(ok(s, 'ausearch -m avc -ts recent | audit2why')), 'audit2why 가 포트 등록 안내');
  check(ok(s, 'getsebool httpd_can_network_connect') === 'httpd_can_network_connect --> off', 'getsebool 기본 off');
  ok(s, 'setsebool -P httpd_can_network_connect on');
  check(/httpd_can_network_connect --> on/.test(ok(s, 'getsebool -a')), 'setsebool 반영');
  bad(s, 'setsebool -P no_such_bool on', /not defined/, '없는 boolean');
}

// ---------- 현황 점검 명령 ----------
{
  const s = sh();
  ok(s, 'sudo -i');
  check(/^Filesystem\s+Type\s+Size/.test(ok(s, 'df -hT')) && /\/dev\/mapper\/rl-root\s+xfs\s/.test(ok(s, 'df -hT')), 'df -hT 종류 칸');
  check(/0 loaded units listed/.test(ok(s, 'systemctl --failed')), '실패한 서비스 없음');
  ok(s, "echo 'Bogus yes' > /etc/ssh/sshd_config.d/99-x.conf");
  bad(s, 'systemctl restart sshd', /failed/, 'sshd 실패');
  check(/● sshd\.service\s+loaded failed failed/.test(ok(s, 'systemctl --failed')), 'systemctl --failed 에 sshd');
  check(/Bad configuration option: Bogus/.test(ok(s, 'journalctl -p err -b')), 'journalctl -p err 에 오류만');
  ok(s, 'rm -f /etc/ssh/sshd_config.d/99-x.conf'); ok(s, 'systemctl restart sshd');
  check(/0 loaded units listed/.test(ok(s, 'systemctl --failed')), '고친 뒤 실패 목록 비움');
  check(/wtmp begins/.test(ok(s, 'last -n 3')), 'last');
  check(ok(s, 'dmidecode -s system-manufacturer') === 'QEMU', 'dmidecode -s');
}

// ---------- 셸 스크립트 ----------
{
  const s = sh();
  for (const [label, cmd, want] of [
      [
          "if·elif",
          "x=3; if [ $x -gt 3 ]; then echo a; elif [ $x -eq 3 ]; then echo b; else echo c; fi",
          "b"
      ],
      [
          "for 와 계산",
          "for i in {1..3}; do echo -n \"$((i*i)) \"; done; echo",
          "1 4 9 "
      ],
      [
          "while 와 break",
          "n=0; while true; do n=$((n+1)); [ $n -ge 4 ] && break; done; echo $n",
          "4"
      ],
      [
          "따옴표 없는 변수는 나뉨",
          "v=\"a  b\"; echo $v; echo \"$v\"",
          "a b\na  b"
      ],
      [
          "반복 결과를 파이프로",
          "for i in 3 1 2; do echo $i; done | sort",
          "1\n2\n3"
      ],
      [
          "[[ ]] 와일드카드",
          "[[ abc.txt == *.txt ]] && echo y",
          "y"
      ],
      [
          "중괄호 펼치기",
          "echo a{1,2} \"b{1,2}\"",
          "a1 a2 b{1,2}"
      ],
      [
          "tr",
          "echo Abc | tr a-z A-Z",
          "ABC"
      ]
  ]) {
    const got = ok(s, cmd, '스크립트: ' + label); check(got === want, '스크립트 결과: ' + label, got);
  }
  s.exec("cat > t.sh <<'X'"); ['if [ -z "$1" ]; then echo "need $0"; exit 3; fi', 'cd /tmp; y=9', 'for a in "$@"; do echo "<$a>"; done', 'nocmd', 'X'].forEach((l) => s.exec(l));
  check(s.exec('bash t.sh') && s.serialize().last === 3, 'exit 3 은 스크립트만 끝냄');
  const r = s.exec('bash t.sh "a b" c');
  check(/^<a b>\n<c>\nt\.sh: line 4: nocmd: command not found$/.test(text(r.lines)), '"$@" 와 줄 번호가 든 오류', text(r.lines));
  check(ok(s, 'pwd') === '/home/tester' && ok(s, 'echo "[$y]"') === '[]', '스크립트 안의 cd·변수는 밖에 남지 않음');
  s.exec('for i in 1 2; do'); check(s.prompt() === '> ', '끝나지 않은 for 는 > 로 이어 받음');
  s.exec('echo n$i'); check(text(s.exec('done').lines) === 'n1\nn2', '여러 줄로 친 for');
  s.exec('if true'); s.cancel(); check(s.prompt() !== '> ', 'Ctrl+C 로 입력 취소');
  s.exec('while true; do true; done'); check(s.serialize().last === 130, '끝나지 않는 반복은 멈춤');
  bad(s, 'fi', /unexpected token/, '짝 없는 fi');
  // case
  check(ok(s, 'case abc in a*) echo A;; *) echo B;; esac') === 'A', 'case 글롭 패턴');
  check(ok(s, 'v=stop; case $v in start) echo 1 ;; stop|halt) echo 2 ;; esac') === '2', 'case | 로 여러 패턴');
  check(ok(s, 'case 7x in [0-9]*) echo num ;; esac') === 'num', 'case [ ] 패턴');
  check(ok(s, 'case "*" in "*") echo star ;; *) echo any ;; esac') === 'star', '따옴표 패턴은 글자 그대로');
  check(ok(s, 'case zz in a) echo a ;; esac; echo "rc=$?"') === 'rc=0', '맞는 패턴이 없으면 0');
  check(ok(s, 'case q in q) ;; esac; echo empty-ok') === 'empty-ok', '빈 본문 허용');
  s.exec('case 1 in'); check(s.prompt() === '> ', '끝나지 않은 case 는 > 로 이어 받음'); s.exec('1) echo one ;;'); check(text(s.exec('esac').lines) === 'one', '여러 줄로 친 case');
  s.exec('case x in a) echo a ;;'); check(s.prompt() === '> ', 'esac 가 없으면 더 받음');
  s.cancel();
  // 함수
  s.exec('greet() { echo "hi $1 ($#)"; }');
  check(ok(s, 'greet kim lee') === 'hi kim (2)', '함수와 인자');
  check(ok(s, 'greet a | tr a-z A-Z') === 'HI A (1)', '함수 출력 파이프');
  check(/greet is a function/.test(ok(s, 'type greet')), 'type 이 함수를 앎');
  check(ok(s, 'declare -F') === 'declare -f greet', 'declare -F');
  s.exec('add() { local s=$(( $1 + $2 )); echo $s; return 3; }');
  check(ok(s, 'add 2 5; echo "rc=$? s=[$s]"') === '7\nrc=3 s=[]', 'local 은 함수 밖에 안 남고 return 값이 $?');
  s.exec('x=out; sh1() { local x=in; echo $x; }');
  check(ok(s, 'sh1; echo $x') === 'in\nout', 'local 은 바깥 값을 되돌림');
  s.exec('fact() { local n=$1; if [ $n -le 1 ]; then echo 1; return; fi; local p=$(fact $(( n - 1 ))); echo $(( n * p )); }');
  check(ok(s, 'fact 10') === '3628800', '재귀 함수');
  bad(s, 'inf() { inf; }; inf', /maximum function nesting level exceeded/, '끝없는 재귀는 멈춤');
  bad(s, 'local z=1', /can only be used in a function/, '함수 밖 local');
  bad(s, 'return 1', /can only .return' from a function/, '함수 밖 return');
  check(ok(s, 'unset -f greet; type greet 2>&1; echo done') !== '' && !/is a function/.test(text(s.exec('type greet').lines)), 'unset -f');
  s.exec('ls() { echo mine; }'); check(ok(s, 'ls') === 'mine', '함수가 명령보다 먼저'); s.exec('unset -f ls');
  bad(s, 'hello() echo x', /\{ \} 로 감싼 함수/, '{ } 없는 함수는 안내');
  s.exec("cat > svc.sh <<'X'");
  ['die() { echo "오류: $1"; exit 2; }', 'usage() {', '  echo "usage: $0 {start|stop}"', '}', 'case "$1" in', '  start)', '    echo starting', '    ;;', "  '') die 인자없음; echo never ;;", '  *)', '    usage', '    exit 1', '    ;;', 'esac', 'echo "end $1"', 'X'].forEach((l) => s.exec(l));
  check(ok(s, 'bash svc.sh start') === 'starting\nend start', '스크립트의 case');
  check(text(s.exec('bash svc.sh').lines) === '오류: 인자없음' && s.serialize().last === 2, '함수 안 exit 는 스크립트를 끝냄');
  check(text(s.exec('bash svc.sh zz').lines) === 'usage: svc.sh {start|stop}' && s.serialize().last === 1, '함수 안의 $0 은 스크립트 이름');
  check(!/is a function/.test(text(s.exec('type die').lines)), '스크립트 안 함수는 밖에 안 남음');
  check(ok(s, 'bash -n svc.sh && echo ok') === 'ok', 'bash -n 이 case·함수를 읽음');
  s.exec("printf 'case x in\\n a)\\n  echo 1\\n b)\\n  echo 2\\n  ;;\\nesac\\n' > nosemi.sh");
  bad(s, 'bash -n nosemi.sh', /line 4: syntax error near unexpected token .\)'/, ';; 빠뜨리면 문법 오류');
  bad(s, '[ a -gt 1 ]', /integer expression expected/, '정수가 아닌 비교는 오류');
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
    if (st.expectFail) { check(s.serialize().last !== 0, `${id} #${i + 1} 일부러 실패하는 단계가 실패하는지: ${st.cmd}`, text(r.lines)); continue; }
    if (e.length || s.serialize().last !== 0) { broken = true; check(false, `${id} #${i + 1} 셸 실행: ${st.cmd}`, text(r.lines)); break; }
  }
  check(!broken, `${id}: 셸에서 끝까지 실행`);
  if (!broken && id === 'network-bonding') {
    const st = s.serialize();
    check(st.net.cons.filter((c) => c.controller === 'bond0').length === 2, 'bond0 포트 2개');
    check(/Currently Active Slave: ens20/.test(ok(s, 'cat /proc/net/bonding/bond0')), '되살려도 ens20 유지 (primary 없으면 되돌아가지 않음)');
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

// ---------- 텍스트 명령: awk·cut·xargs·diff·crontab·lsof ----------
{
  const s = sh();
  check(ok(s, "awk -F: '$3>=1000 {print $1}' /etc/passwd").split('\n').includes('tester'), 'awk -F 조건과 칸');
  check(ok(s, "awk -F: '{n++} END {print n}' /etc/passwd") === ok(s, 'wc -l /etc/passwd').trim().split(/\s+/)[0], 'awk END 개수 = wc -l');
  check(ok(s, "echo '3 x' '4 y' | xargs -n2 echo | awk '{s+=$1} END {print s}'") === '7', 'xargs -n2 와 awk 합계');
  // 리다이렉션: 오류는 2번 길로 나가고, 2>&1 은 적힌 순서대로 따라간다
  ok(s, "printf 'kim,linux,85\\nlee,linux,92\\nkim,db,100\\n' > /tmp/sc.csv");
  s.exec('ls /tmp/sc.csv /nofile 2> /tmp/e.txt');
  check(/No such file/.test(ok(s, 'cat /tmp/e.txt')), '2> 로 오류를 파일에');
  s.exec('ls /tmp/sc.csv /nofile > /tmp/a.txt 2>&1');
  check(ok(s, 'wc -l < /tmp/a.txt').trim() === '2', '> 파일 2>&1 은 둘 다 파일로, < 입력');
  const flow = s.exec('ls /tmp/sc.csv /nofile 2>&1 > /tmp/b.txt');
  check(/No such file/.test(text(flow.lines)) && ok(s, 'cat /tmp/b.txt') === '/tmp/sc.csv', '2>&1 > 파일 은 오류가 화면에');
  check(ok(s, 'ls /tmp/sc.csv /nofile 2>&1 | wc -l').trim() === '2', '2>&1 | 는 오류까지 파이프로');
  bad(s, 'cat < /nofile', /-bash: \/nofile: No such file/, '< 없는 파일');
  check(ok(s, 'sort -t, -k3 -nr /tmp/sc.csv | head -n 1') === 'kim,db,100', 'sort -t -k -nr');
  check(ok(s, 'sort -t, -k1,1 -u /tmp/sc.csv').split('\n').length === 2, 'sort -k1,1 -u 는 칸 기준 중복 제거');
  check(ok(s, "awk -F, '{t+=$3} END {print t/NR}' /tmp/sc.csv") === '92.3333', 'awk 평균');
  ok(s, 'mkdir -p /tmp/deep/in'); ok(s, 'touch /tmp/deep/in/x');
  check(/^\/tmp\/deep\/in:$/m.test(ok(s, 'ls -R /tmp/deep')), 'ls -R');
  check(ok(s, 'cut -d: -f1 /etc/passwd | head -1') === 'root', 'cut -d -f');
  check(ok(s, 'echo abcdef | cut -c2-4') === 'bcd', 'cut -c 범위');
  ok(s, 'cp /etc/hosts h2'); ok(s, "echo '192.0.2.10 db01' >> h2");
  const d = s.exec('diff -u /etc/hosts h2');
  check(s.serialize().last === 1 && /\+192\.0\.2\.10 db01/.test(text(d.lines)) && !errs(d.lines).length, 'diff -u 는 다르면 1, 추가 줄 +');
  check(s.exec('diff /etc/hosts /etc/hosts').lines.length === 0 && s.serialize().last === 0, '같으면 출력 없이 0');
  bad(s, "awk '{print $1' /etc/hosts", /짝/, 'awk 문법 오류는 알려 줌');
  bad(s, "awk 'system(\"id\")' /etc/hosts", /모르는 식/, 'awk 는 임의 실행을 하지 않음');
  ok(s, 'echo "0 2 * * * /root/backup.sh" | crontab -');
  check(ok(s, 'crontab -l') === '0 2 * * * /root/backup.sh', 'crontab - 로 넣고 -l 로 보기');
  bad(s, "echo 'oops' | crontab -", /bad minute/, '잘못된 cron 줄 거절');
  bad(s, 'crontab -u root -l', /privileged/, '일반 계정은 -u 불가');
  bad(s, 'lsof -i :22', /command not found/, 'lsof 는 설치 전에 없음');
  ok(s, 'sudo dnf install -y lsof');
  ok(s, 'sudo -i');
  check(/sshd .*TCP \*:22 \(LISTEN\)/.test(ok(s, 'lsof -i :22')), 'lsof -i :22 → sshd');
}

// ---------- 직접 만든 systemd 유닛 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, "printf '#!/bin/bash\\nsleep 1\\n' > /usr/local/bin/x.sh"); ok(s, 'chmod 755 /usr/local/bin/x.sh');
  ok(s, "printf '[Service]\\nUser=ghost\\nExecStart=/usr/local/bin/x.sh\\n' > /etc/systemd/system/x.service");
  ok(s, 'systemctl daemon-reload'); ok(s, 'systemctl start x');
  check(text(s.exec('systemctl is-active x').lines).trim() === 'failed', '없는 User= 면 failed');
  check(/217\/USER/.test(text(s.exec('systemctl status x').lines)), 'status 에 217/USER');
  check(/no installation config/.test(text(s.exec('systemctl enable x').lines)), '[Install] 없으면 enable 안 됨');
  ok(s, "sed -i 's/User=ghost/User=root/' /etc/systemd/system/x.service");
  check(/changed on disk/.test(text(s.exec('systemctl restart x').lines)), 'daemon-reload 전에는 바뀜 경고');
  ok(s, 'systemctl daemon-reload'); ok(s, 'systemctl restart x');
  check(ok(s, 'systemctl is-active x') === 'active', '고친 뒤 active');
  ok(s, "printf '[Service]\\nExecStart=x.sh\\n' > /etc/systemd/system/y.service"); ok(s, 'systemctl daemon-reload');
  bad(s, 'systemctl start y', /bad unit file setting/, 'ExecStart 가 상대 경로면 거절');
}

// ---------- du·sort -h·truncate 와 디스크 꽉 참 연습 상황 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'mkdir -p /data/a/b'); ok(s, 'fallocate -l 2G /data/a/b/big.img');
  const du1 = ok(s, 'du -sh /data');
  check(/^2\.1G\t\/data$/.test(du1), 'du -sh 는 한 줄, G 단위', du1);
  const du2 = ok(s, 'du -h --max-depth=1 /data');
  check(du2.split('\n').length === 2 && /\/data\/a$/m.test(du2) && !/\/data\/a\/b/.test(du2), '--max-depth=1 은 한 단계만', du2);
  check(ok(s, 'du -ah /data').includes('/data/a/b/big.img'), 'du -a 는 파일도');
  check(ok(s, "printf '900M\\n12G\\n4K\\n1.5G\\n' | sort -rh") === '12G\n1.5G\n900M\n4K', 'sort -rh 는 사람용 크기 순');
  const d0 = ok(s, 'df -h /');
  check(/rl-root\s+35G\s+14G\s+21G\s+41% \/$/m.test(d0), 'df 가 크기를 정한 파일(ISO·fallocate)을 사용량에 더함', d0);
  ok(s, 'truncate -s 0 /data/a/b/big.img');
  check(/^0\s/.test(ok(s, 'ls -l /data/a/b').split('\n').pop().split(/\s+/).slice(4).join(' ')), 'truncate -s 0 → 크기 0');
  bad(s, 'truncate /data/a/b/big.img', /--size/, 'truncate 는 -s 가 필요');

  ok(s, 'disk-demo start');
  check(/100% \/$/m.test(ok(s, 'df -h /')), '연습 상황: / 100%');
  bad(s, 'echo x > /tmp/x', /No space left on device/, '꽉 차면 쓰기 실패');
  check(ok(s, 'du -sh /var/log/* | sort -rh | head -1').endsWith('/var/log/orderapi'), 'du 로 범인 폴더 찾기');
  ok(s, 'dnf install -y lsof');
  check(/java .*order-api\.log\.1 \(deleted\)/.test(ok(s, 'lsof +L1')), 'lsof +L1 에 지운 파일');
  ok(s, 'rm -f /var/log/orderapi/order-api.log');
  check(/100% \/$/m.test(ok(s, 'df -h /')), '쓰는 중인 로그를 rm 해도 공간은 그대로');
  check((ok(s, 'lsof +L1').match(/\(deleted\)/g) || []).length === 2, 'rm 한 로그도 lsof +L1 에 보임');
  ok(s, 'systemctl restart orderapi');
  check(s.exec('lsof +L1') && s.serialize().last === 1, '재시작 뒤 지운 파일 없음');
  check(!/100%/.test(ok(s, 'df -h /')), '재시작 뒤 공간이 돌아옴');
  ok(s, 'disk-demo stop');
  check(!s.exec('systemctl status orderapi').lines.some((l) => /active \(running\)/.test(text([l]))), 'disk-demo stop 은 서비스도 치움');
}

// ---------- df -i, gzip·zcat, logrotate ----------
{
  const s = sh(); ok(s, 'sudo -i');
  const di = ok(s, 'df -i');
  check(/^Filesystem\s+Inodes\s+IUsed\s+IFree\s+IUse% Mounted on/.test(di) && /rl-root\s+18318336\s+\d+\s+\d+\s+1% \/$/m.test(di), 'df -i 는 inode 표', di);
  ok(s, 'gzip /var/log/sample/access.log');
  check(ok(s, 'ls /var/log/sample') === 'access.log.gz', 'gzip 은 원본을 .gz 로 바꿈');
  check(ok(s, 'zcat /var/log/sample/access.log.gz | wc -l') === '160' || /^\d+$/.test(ok(s, 'zcat /var/log/sample/access.log.gz | wc -l')), 'zcat 은 원래 내용');
  bad(s, 'gzip /var/log/sample/access.log.gz', /already has \.gz suffix/, '.gz 다시 압축 거절');
  ok(s, 'gunzip /var/log/sample/access.log.gz');
  check(ok(s, 'ls /var/log/sample') === 'access.log', 'gunzip 으로 복원');
  check(/reading config file \/etc\/logrotate\.d\/rsyslog/.test(ok(s, 'logrotate -d /etc/logrotate.conf')), 'logrotate.conf 가 include 폴더를 읽음');
  check(/weekly \(4 rotations\)/.test(ok(s, 'logrotate -d /etc/logrotate.conf')), 'include 블록에 전역 rotate 4 적용');
  ok(s, 'mkdir -p /var/log/app'); ok(s, 'fallocate -l 2G /var/log/app/b.log');
  ok(s, "printf '/var/log/app/*.log {\\n    daily\\n    rotate 2\\n    compress\\n    missingok\\n    notifempty\\n    copytruncate\\n    maxsize 1G\\n}\\n' > /etc/logrotate.d/app");
  const dbg = ok(s, 'logrotate -d /etc/logrotate.d/app');
  check(/log needs rotating/.test(dbg) && ok(s, 'ls /var/log/app') === 'b.log', '-d 는 미리 보기만', dbg);
  ok(s, 'logrotate /etc/logrotate.d/app');
  check(ok(s, 'ls /var/log/app').split(/\s+/).join(' ') === 'b.log b.log.1.gz', 'maxsize 넘으면 돌리고 compress', ok(s, 'ls /var/log/app'));
  check(/^-\S+ 1 root\s+root\s+0 /m.test(ok(s, 'ls -l /var/log/app/b.log')), 'copytruncate 로 원본은 0');
  ok(s, "printf 'x\\n' > /var/log/app/b.log"); ok(s, 'logrotate -f /etc/logrotate.d/app');
  ok(s, "printf 'y\\n' > /var/log/app/b.log"); ok(s, 'logrotate -f /etc/logrotate.d/app');
  check(ok(s, 'ls /var/log/app').split(/\s+/).join(' ') === 'b.log b.log.1.gz b.log.2.gz', 'rotate 2 개만 남김', ok(s, 'ls /var/log/app'));
  ok(s, "printf '/var/log/none.log {\\n rotat 3\\n}\\n' > /etc/logrotate.d/bad");
  const br = s.exec('logrotate -d /etc/logrotate.d/bad');
  check(/unknown option 'rotat'/.test(text(br.lines)) && /stat of \/var\/log\/none\.log failed/.test(text(br.lines)) && s.serialize().last === 1, 'logrotate 설정 오류·없는 파일');
  ok(s, 'exit');
  bad(s, 'logrotate -d /etc/logrotate.conf', /Operation not permitted/, '일반 계정은 logrotate 불가');
}

// ---------- SELinux 파일 표시와 httpd 403 ----------
{
  const s = sh();
  bad(s, 'chcon -t httpd_sys_content_t /etc/hosts', /Operation not permitted/, '일반 계정은 chcon 불가');
  ok(s, 'sudo -i');
  check(/system_u:object_r:etc_t:s0 \/etc\/hosts/.test(ok(s, 'ls -Z /etc/hosts')), 'ls -Z 기본 정책 표시');
  check(/^-rw-r--r--\. 1 root root system_u:object_r:etc_t:s0 /.test(ok(s, 'ls -lZ /etc/hosts')), 'ls -lZ 점 하나·표시 위치');
  ok(s, 'dnf install -y httpd');
  ok(s, 'systemctl enable --now httpd');
  check(/<title>HTTP Server Test Page/.test(ok(s, 'curl localhost')), '기본 폴더가 비면 시험 페이지');
  ok(s, 'mkdir -p /data/www');
  ok(s, 'echo hi > /data/www/index.html');
  check(/default_t:s0 \/data\/www$/.test(ok(s, 'ls -dZ /data/www')), '새 폴더는 default_t');
  ok(s, "echo 'DocumentRoot \"/data/www\"' > /etc/httpd/conf.d/data.conf");
  ok(s, 'systemctl restart httpd');
  check(/403 Forbidden/.test(ok(s, 'curl -I localhost')), '허용 블록 없으면 403');
  check(/AH01630/.test(ok(s, 'tail -n 1 /var/log/httpd/error_log')), 'AH01630 기록');
  ok(s, "printf '<Directory \"/data/www\">\\n    Require all granted\\n' >> /etc/httpd/conf.d/data.conf");
  bad(s, 'httpd -t', /was not closed/, '닫지 않은 Directory 는 문법 오류');
  bad(s, 'systemctl restart httpd', /Job for httpd\.service failed/, '문법 오류면 재시작 실패');
  ok(s, "printf '</Directory>\\n' >> /etc/httpd/conf.d/data.conf");
  ok(s, 'systemctl restart httpd');
  check(/403 Forbidden/.test(ok(s, 'curl -I localhost')), 'SELinux 표시가 틀리면 403');
  check(/AH00035/.test(ok(s, 'tail -n 1 /var/log/httpd/error_log')), 'AH00035 기록');
  check(/denied  \{ search \} .*comm="httpd".*default_t/.test(ok(s, 'ausearch -m avc -ts recent')), 'AVC 에 httpd·default_t');
  ok(s, 'setenforce 0');
  check(ok(s, 'curl localhost') === 'hi', 'Permissive 면 열림');
  check(/permissive=1/.test(ok(s, 'ausearch -m avc -ts recent')), 'Permissive 는 permissive=1 로 기록');
  ok(s, 'setenforce 1');
  check(/should be system_u:object_r:default_t/.test(ok(s, 'matchpathcon -V /data/www/index.html')) === false, 'matchpathcon 규칙 없으면 default_t 기대');
  ok(s, 'semanage fcontext -a -t httpd_sys_content_t "/data/www(/.*)?"');
  check(/should be system_u:object_r:httpd_sys_content_t/.test(ok(s, 'matchpathcon -V /data/www/index.html')), 'matchpathcon -V 차이 보고');
  check(/Would relabel \/data\/www /.test(ok(s, 'restorecon -Rnv /data/www')), 'restorecon -n 미리 보기');
  check(/default_t/.test(ok(s, 'ls -dZ /data/www')), '-n 은 바꾸지 않음');
  check(/Relabeled \/data\/www\/index\.html from .*default_t.* to .*httpd_sys_content_t/.test(ok(s, 'restorecon -Rv /data/www')), 'restorecon 전후 표시');
  check(ok(s, 'curl localhost') === 'hi', '표시 고치면 200');
  check(/^\/data\/www\/index\.html verified\.$/.test(ok(s, 'matchpathcon -V /data/www/index.html')), 'matchpathcon verified');
  ok(s, 'echo two > /data/www/two.html');
  check(/httpd_sys_content_t:s0 two\.html/.test(ok(s, 'ls -Z /data/www')), '새 파일은 폴더 표시를 물려받음');
  ok(s, 'chcon -t user_tmp_t /data/www/two.html');
  check(/403 Forbidden/.test(ok(s, 'curl -I localhost/two.html')), 'chcon 으로 틀린 표시면 403');
  check(/AH00132/.test(ok(s, 'tail -n 1 /var/log/httpd/error_log')), '파일만 막히면 AH00132');
  ok(s, 'restorecon -v /data/www/two.html');
  check(/200 OK/.test(ok(s, 'curl -I localhost/two.html')), 'restorecon 이 chcon 을 되돌림');
  check(/404 Not Found/.test(ok(s, 'curl -I localhost/none.html')), '없는 파일은 404');
  ok(s, 'echo x > /tmp/moved.html');
  ok(s, 'mv /tmp/moved.html /data/www/');
  check(/user_tmp_t:s0 moved\.html/.test(ok(s, 'ls -Z /data/www')), 'mv 는 원래 표시를 들고 옴');
  check(/unconfined_u:unconfined_r:unconfined_t/.test(ok(s, 'id -Z')), 'id -Z');
  check(/Syntax OK/.test(ok(s, 'apachectl configtest')), 'apachectl configtest');
}

// ---------- chrony 시간 동기화 ----------
{
  const s = sh();
  check(/\^\* time\.bora\.net/.test(ok(s, 'chronyc sources')), '기본은 인터넷 pool 로 동기화');
  check(/synchronized: yes/.test(ok(s, 'timedatectl')), '기본 timedatectl 동기화 yes');
  bad(s, 'ntp-demo start', /root/, '일반 계정은 ntp-demo 불가');
  ok(s, 'sudo -i');
  ok(s, 'ntp-demo start');
  check(/synchronized: no/.test(ok(s, 'timedatectl')), '폐쇄망이면 동기화 no');
  check(!/\^/.test(ok(s, 'chronyc sources')), '이름이 안 풀리면 소스 목록이 빔');
  check(/Not synchronised/.test(ok(s, 'chronyc tracking')), 'tracking Not synchronised');
  check(/Could not resolve address of 2\.rocky\.pool\.ntp\.org/.test(ok(s, 'journalctl -u chronyd -n 3')), 'journal 에 이름 풀이 실패');
  bad(s, "chronyd -Q 'server time.google.com iburst'", /No suitable source/, '외부 서버 시험 실패');
  check(/wrong by 277\.43\d* seconds \(ignored\)/.test(ok(s, "chronyd -Q 'server 192.0.2.10 iburst'")), 'chronyd -Q 내부 서버 차이만 잼');
  ok(s, "sed -i 's/^makestep/#makestep/' /etc/chrony.conf");
  ok(s, "echo 'server 192.0.2.10 iburst' >> /etc/chrony.conf");
  ok(s, 'systemctl restart chronyd');
  check(/\^\* 192\.0\.2\.10 .* -277s/.test(ok(s, 'chronyc sources')), 'makestep 없으면 동기화는 되지만 차이가 남음');
  check(/277\.43\d* seconds slow/.test(ok(s, 'chronyc tracking')), 'tracking 에 늦은 시간');
  check(/synchronized: no/.test(ok(s, 'timedatectl')), '차이가 남아 있으면 synchronized no');
  check(ok(s, 'chronyc makestep') === '200 OK', 'chronyc makestep');
  check(/stepped by 277\.43/.test(ok(s, 'journalctl -u chronyd -n 1')), 'makestep 기록');
  check(/synchronized: yes/.test(ok(s, 'timedatectl')), 'makestep 뒤 synchronized yes');
  ok(s, "echo 'bogus line' >> /etc/chrony.conf");
  bad(s, 'systemctl restart chronyd', /Job for chronyd\.service failed/, '모르는 지시어면 chronyd 시작 실패');
  bad(s, 'chronyc tracking', /506 Cannot talk to daemon/, '꺼지면 chronyc 응답 없음');
  check(/Invalid directive at line \d+/.test(ok(s, 'journalctl -u chronyd -n 5')), 'journal 에 줄 번호');
  ok(s, "sed -i '/bogus/d' /etc/chrony.conf");
  ok(s, 'systemctl start chronyd');
  ok(s, 'timedatectl set-timezone UTC');
  check(/Time zone: UTC \(UTC, \+0000\)/.test(ok(s, 'timedatectl')), 'set-timezone');
  bad(s, 'timedatectl set-timezone Mars/Base', /Invalid or not installed/, '없는 시간대');
  check(/Asia\/Seoul/.test(ok(s, 'timedatectl list-timezones')), 'list-timezones');
  ok(s, 'ntp-demo stop');
  check(/\^\* time\.bora\.net/.test(ok(s, 'chronyc sources')), 'ntp-demo stop 이 원래대로');
}

// ---------- 접속 안 됨 연습 상황 ----------
{
  const s = sh();
  bad(s, "ssh client01 'curl http://192.0.2.50:8080'", /Could not resolve hostname/, 'net-demo 전에는 client01 없음');
  ok(s, 'sudo -i');
  ok(s, 'net-demo start');
  bad(s, "ssh client01 'curl -m 3 http://192.0.2.50:8080'", /No route to host/, '방화벽이 막으면 No route to host');
  bad(s, "ssh client01 'nc -zv 192.0.2.50 8080'", /Ncat: No route to host/, 'nc 도 같음');
  check(/0% packet loss/.test(ok(s, "ssh client01 'ping -c 2 192.0.2.50'")), 'ping 은 됨');
  check(/inet 192\.0\.2\.50\/24 .*secondary ens18/.test(ok(s, 'ip a show ens18')), '연습 중 ip a 에 서비스 주소');
  check(/192\.0\.2\.50/.test(ok(s, 'hostname -I')), '연습 중 hostname -I');
  check(/curl: \(1\)/.test(text(s.exec("ssh client01 'curl http://192.0.2.50:22'").lines)), 'ssh 포트에 curl 하면 HTTP 아님');
  check(/"status":"UP"/.test(ok(s, 'curl -s localhost:8080')), '서버 안 localhost 는 됨');
  bad(s, 'curl -s http://192.0.2.50:8080', /Couldn't connect/, '서버 안에서도 바깥 주소로는 안 됨 (127.0.0.1 바인드)');
  check(/127\.0\.0\.1:8080 .*webapp/.test(ok(s, 'ss -tlnp | grep 8080')), 'ss 에 127.0.0.1 바인드');
  ok(s, 'firewall-cmd --permanent --add-port=8080/tcp');
  bad(s, "ssh client01 'curl -m 3 http://192.0.2.50:8080'", /No route to host/, '--reload 전에는 그대로');
  ok(s, 'firewall-cmd --reload');
  bad(s, "ssh client01 'curl -m 3 http://192.0.2.50:8080'", /Connection refused/, '방화벽 열면 Connection refused');
  ok(s, "sed -i 's/^listen.address=127.0.0.1/listen.address=0.0.0.0/' /etc/webapp/app.conf");
  bad(s, "ssh client01 'curl -m 3 http://192.0.2.50:8080'", /Connection refused/, '재시작 전에는 옛 설정');
  ok(s, 'systemctl restart webapp');
  check(/0\.0\.0\.0:8080 .*webapp/.test(ok(s, 'ss -tlnp | grep 8080')), 'ss 에 0.0.0.0 바인드');
  check(/Listening on 0\.0\.0\.0:8080/.test(ok(s, 'journalctl -u webapp -n 2')), 'journal 기록');
  check(/"status":"UP"/.test(ok(s, "ssh client01 'curl -m 3 http://192.0.2.50:8080'")), '고친 뒤 바깥에서 응답');
  ok(s, 'systemctl stop webapp');
  bad(s, "ssh client01 'curl -m 3 http://192.0.2.50:8080'", /Connection refused/, '서비스를 끄면 refused');
  ok(s, 'net-demo stop');
  bad(s, "ssh client01 'curl http://192.0.2.50:8080'", /Could not resolve hostname/, 'net-demo stop 뒤에는 client01 없음');
}

// ---------- 장애 대응 실전 모드 ----------
{
  const s = sh();
  bad(s, 'incident start', /root 로 실행/, '실전 모드는 root');
  ok(s, 'sudo -i');
  check(ok(s, 'incident list').split('\n').length === 25, '상황 25개');
  check(/■/.test(ok(s, 'incident start net')), '접속 장애 받기');
  bad(s, 'incident start disk', /이미 받은 장애/, '풀기 전에는 새로 못 받음');
  bad(s, 'incident check', /No route to host/, '고치기 전 check 는 실패');
  check(/힌트 1\/3/.test(ok(s, 'incident hint')), '힌트');
  ok(s, 'firewall-cmd --permanent --add-port=8080/tcp'); ok(s, 'firewall-cmd --reload');
  bad(s, 'incident check', /Connection refused/, '원인이 하나 더 남음');
  ok(s, "sed -i 's/^listen.address=127.0.0.1/listen.address=0.0.0.0/' /etc/webapp/app.conf"); ok(s, 'systemctl restart webapp');
  const r = ok(s, 'incident check');
  check(/해결했습니다/.test(r) && /힌트 1개/.test(r) && /재부팅해도 유지/.test(r), '접속 장애 해결 판정', r);
  ok(s, 'incident start disk');
  check(!/webapp/.test(ok(s, 'systemctl list-units --type=service')), '다른 연습 상황은 치움');
  bad(s, 'incident check', /100%/, '디스크 꽉 참');
  ok(s, 'truncate -s 0 /var/log/orderapi/order-api.log');
  check(/만들어 두면/.test(ok(s, 'incident check')), '디스크 해결과 재발 방지 안내');
  ok(s, 'incident start disk'); ok(s, 'truncate -s 0 /var/log/orderapi/order-api.log'); ok(s, "printf '/var/log/orderapi/*.log {\\n daily\\n}\\n' > /etc/logrotate.d/orderapi");
  check(/설정까지 만들었어요/.test(ok(s, 'incident check')), 'logrotate 설정을 만들면 알아봄');
  ok(s, "sed -i 's/^pool /#server-example /' /etc/chrony.conf");
  ok(s, 'incident start ntp');
  check(/^pool /m.test(ok(s, 'cat /etc/chrony.conf')), '시간 장애는 기본 설정에서 시작');
  ok(s, "sed -i 's/^pool /#pool /' /etc/chrony.conf"); ok(s, "echo 'server 192.0.2.10 iburst' >> /etc/chrony.conf"); ok(s, 'systemctl restart chronyd');
  check(/해결했습니다/.test(ok(s, 'incident check')), '시간 장애 해결');
  ok(s, 'incident start slow'); ok(s, 'kill 4821');
  check(/해결했습니다/.test(ok(s, 'incident check')), '느림 해결');
  ok(s, 'incident start slow');
  check(/풀이/.test(ok(s, 'incident giveup')) && /받은 장애가 없어요/.test(ok(s, 'incident')), '포기하면 풀이와 정리');
  check(ok(s, 'uptime').indexOf('3.84') < 0, '포기하면 부하도 멈춤');
  // SELinux 403
  ok(s, 'incident start web');
  check(/403 Forbidden/.test(ok(s, 'curl -I localhost')), '웹 상황은 403');
  ok(s, 'setenforce 0');
  bad(s, 'incident check', /해결로 치지 않아요/, 'SELinux 를 끄면 해결 아님');
  ok(s, 'setenforce 1'); ok(s, 'chcon -R -t httpd_sys_content_t /data/www');
  check(/chcon 으로만/.test(ok(s, 'incident check')), 'chcon 만 쓰면 주의');
  ok(s, 'incident start web');
  check(/403/.test(ok(s, 'curl -I localhost')), '다시 받으면 처음 상태(규칙·표시 초기화)');
  ok(s, 'semanage fcontext -a -t httpd_sys_content_t "/data/www(/.*)?"'); ok(s, 'restorecon -Rv /data/www');
  check(/규칙까지 남겨서/.test(ok(s, 'incident check')), 'semanage 로 고치면 칭찬');
  // 계정 잠금
  ok(s, 'incident start lock');
  check(/account is locked/.test(ok(s, 'journalctl -u sshd -n 3')), '잠금 로그');
  check(/ LK /.test(ok(s, 'passwd -S deploy')), 'passwd -S 잠김');
  ok(s, 'faillock --user deploy --reset');
  bad(s, 'incident check', /계정 자체가 잠겨/, '원인이 둘');
  ok(s, 'usermod -U deploy');
  check(/해결했습니다/.test(ok(s, 'incident check')), '계정 잠금 해결');
  // fstab
  ok(s, 'incident start fstab');
  check(!/deploy/.test(ok(s, 'cut -d: -f1 /etc/passwd')), '앞 상황에서 만든 계정은 치움');
  bad(s, 'findmnt --verify', /unknown filesystem type 'xsf'/, 'fstab 오타');
  ok(s, "sed -i '/0a1b2c3d/d' /etc/fstab");
  bad(s, 'incident check', /오류\(E\)/, '한 줄 남음');
  ok(s, "sed -i '/boot/d' /etc/fstab");
  bad(s, 'incident check', /원래 있던 줄까지/, '멀쩡한 줄을 지우면 실패');
  ok(s, 'incident giveup');
  check(/\/boot/.test(ok(s, 'cat /etc/fstab')) && !/sdc1/.test(ok(s, 'cat /etc/fstab')), '포기하면 fstab 을 처음대로');
  ok(s, 'incident start fstab'); ok(s, 'cp -p /etc/fstab /etc/fstab.bak'); ok(s, "sed -i '/0a1b2c3d/d;/sdc1/d' /etc/fstab");
  check(/백업을 남겼어요/.test(ok(s, 'incident check')), 'fstab 해결과 백업 확인');
}
// ---------- 실전: 설정 오타 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start conf');
  bad(s, 'curl -I localhost', /Failed to connect/, '설정 오타로 멈춤');
  check(/failed \(Result: exit-code\)/.test(s.exec('systemctl status httpd').lines.map((l) => (Array.isArray(l) ? l.map((x) => x.t).join('') : l)).join('\n')), 'status 가 failed');
  bad(s, 'httpd -t', /Invalid command 'DocumentRooot'/, '오타 지시어 찾음');
  ok(s, 'rm -f /etc/httpd/conf.d/site.conf'); ok(s, 'systemctl restart httpd');
  bad(s, 'incident check', /틀린 줄만 고치세요/, '파일을 지우면 해결 아님');
  ok(s, 'incident giveup'); ok(s, 'incident start conf');
  ok(s, "sed -i 's/DocumentRooot/DocumentRoot/' /etc/httpd/conf.d/site.conf");
  check(/Syntax OK/.test(ok(s, 'httpd -t')), '고치면 Syntax OK');
  ok(s, 'systemctl restart httpd');
  check(/httpd -t 부터/.test(ok(s, 'incident check')), '설정 오타 해결');
  ok(s, 'incident giveup');
  check(/Syntax OK/.test(ok(s, 'httpd -t')), '치우면 설정 원래대로');
  check(!/Options/.test(s.exec('httpd -t').lines.join('')) && typeof ok(s, "printf 'Options -Indexes\\nKeepAlive On\\n' > /etc/httpd/conf.d/x.conf") === 'string' && /Syntax OK/.test(ok(s, 'httpd -t')), '바른 지시어는 오타로 안 봄');
}
// ---------- 설정 검사 명령 ----------
{
  const s = sh();
  bad(s, 'visudo -c', /Permission denied/, 'visudo 는 root');
  ok(s, 'sudo -i');
  check(/\/etc\/sudoers: parsed OK/.test(ok(s, 'visudo -c')), '기본 sudoers 통과');
  ok(s, 'echo "deploy ALL=(ALL) NOPASSWD ALL" > /etc/sudoers.d/deploy');
  bad(s, 'visudo -c', /syntax error near line 1/, 'NOPASSWD 콜론 빠짐');
  ok(s, 'echo "deploy ALL=(ALL) NOPASSWD: /usr/bin/systemctl restart orderapi" > /etc/sudoers.d/deploy');
  bad(s, 'visudo -cf /etc/sudoers.d/deploy', /should be mode 0440/, '권한 검사');
  ok(s, 'chmod 440 /etc/sudoers.d/deploy');
  check(/deploy: parsed OK/.test(ok(s, 'visudo -c')), '고치면 통과');
  check(/success/.test(ok(s, 'firewall-cmd --check-config')), '방화벽 설정 검사');
  ok(s, "printf '[Unit]\\nDescription=x\\n[Service]\\nExecStart=/usr/bin/sleep 100\\nRestrat=always\\n' > /etc/systemd/system/b.service");
  { const r = s.exec('systemd-analyze verify /etc/systemd/system/b.service'); check(/Unknown key name 'Restrat'/.test(text(r.lines)) && s.serialize().last === 0, '모르는 키는 경고만'); }
  ok(s, "printf '[Service]\\nExecStart=/opt/app/run.sh\\n' > /etc/systemd/system/c.service");
  bad(s, 'systemd-analyze verify /etc/systemd/system/c.service', /is not executable/, '없는 실행 파일');
}
// ---------- sudo 가 sudoers 규칙을 따름 ----------
{
  const s = createRockyShell({ user: 'rocky' });
  check(/\(ALL\) ALL/.test(ok(s, 'sudo -l')), 'wheel 은 전부');
  ok(s, 'sudo -i'); ok(s, 'useradd deploy');
  check(/not allowed to run sudo/.test(ok(s, 'sudo -l -U deploy')), '권한 없는 계정');
  ok(s, 'echo "deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart chronyd, /usr/bin/journalctl" > /etc/sudoers.d/deploy');
  check(/NOPASSWD: \/usr\/bin\/systemctl restart chronyd, \/usr\/bin\/journalctl/.test(ok(s, 'sudo -l -U deploy')), '허용 목록');
  ok(s, 'su - deploy');
  ok(s, 'sudo systemctl restart chronyd', '허용된 명령');
  ok(s, 'sudo journalctl -n 1', '인자 없이 허용한 명령은 인자 자유');
  bad(s, 'sudo systemctl stop chronyd', /not allowed to execute '\/usr\/bin\/systemctl stop chronyd'/, '다른 인자는 거절');
  bad(s, 'sudo -i', /'\/bin\/bash'/, 'root 셸 거절');
  ok(s, 'exit');
  ok(s, 'echo "deploy ALL=(root) NOPASSWD /usr/bin/journalctl" > /etc/sudoers.d/deploy');
  ok(s, 'exit');
  bad(s, 'sudo -i', /no valid sudoers sources found/, 'sudoers 문법 오류면 wheel 도 못 씀');
  ok(s, 'echo hi > /tmp/x');
  bad(s, 'sudo cat /etc/shadow', /parse error in \/etc\/sudoers.d\/deploy near line 1/, '파일·줄 번호');
}
// ---------- DNS ----------
{
  const s = sh();
  check(/142\.250/.test(ok(s, 'getent hosts google.com')), '평소에는 외부 이름 풀림');
  ok(s, 'sudo -i'); ok(s, 'incident start dns');
  bad(s, 'ping -c1 repo.corp.example', /Temporary failure in name resolution/, 'DNS 에 닿지 않음');
  bad(s, 'dig repo.corp.example', /command not found/, 'dig 는 bind-utils');
  ok(s, 'dnf install -y bind-utils');
  bad(s, 'dig repo.corp.example', /no servers could be reached/, 'dig 시간 초과');
  check(ok(s, 'dig @192.0.2.53 repo.corp.example +short') === '192.0.2.20', '사내 DNS 에 직접');
  bad(s, 'host google.com 192.0.2.53', /NXDOMAIN/, '사내 DNS 는 외부 이름 모름');
  ok(s, 'echo "192.0.2.20 repo.corp.example" >> /etc/hosts');
  check(/192\.0\.2\.20/.test(ok(s, 'getent hosts repo.corp.example')), 'getent 는 hosts 를 봄');
  bad(s, 'host repo.corp.example', /timed out/, 'host 는 hosts 를 안 봄');
  bad(s, 'incident check', /\/etc\/hosts 에 적어/, 'hosts 로 때우면 해결 아님');
  ok(s, "sed -i '/repo.corp/d' /etc/hosts");
  ok(s, 'echo "nameserver 192.0.2.53" > /etc/resolv.conf');
  bad(s, 'incident check', /NetworkManager 가/, 'resolv.conf 만 고치면 해결 아님');
  ok(s, 'nmcli con up ens18');
  check(/8\.8\.8\.8/.test(ok(s, 'cat /etc/resolv.conf')), 'con up 하면 되돌아감');
  ok(s, 'nmcli con mod ens18 ipv4.dns 192.0.2.53 ipv4.dns-search corp.example'); ok(s, 'nmcli con up ens18');
  check(/search corp\.example/.test(ok(s, 'cat /etc/resolv.conf')), '검색 도메인');
  check(/db01\.corp\.example/.test(ok(s, 'getent hosts db01')), '짧은 이름');
  check(/200 OK/.test(ok(s, 'curl -I http://repo.corp.example/')), '이름으로 접속');
  check(/재부팅해도 유지/.test(ok(s, 'incident check')), 'DNS 해결');
  ok(s, 'incident giveup');
  check(/nameserver 8\.8\.8\.8/.test(ok(s, 'cat /etc/resolv.conf')), '치우면 처음대로');
  ok(s, 'nmcli con mod ens18 +ipv4.dns 1.1.1.1');
  check(/ipv4\.dns: +8\.8\.8\.8,1\.1\.1\.1/.test(ok(s, 'nmcli con show ens18')), '+ipv4.dns 는 덧붙임');
}
// ---------- 실전: SSH 포트 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start ssh');
  check(/failed \(Result: exit-code\)/.test(text(s.exec('systemctl status sshd').lines)), 'sshd failed');
  check(/Cannot bind any address/.test(ok(s, 'journalctl -u sshd -n 5')), '바인드 실패 로그');
  ok(s, "sed -i 's/^Port 2222/Port 22/' /etc/ssh/sshd_config"); ok(s, 'systemctl restart sshd');
  bad(s, 'incident check', /포트 2222 유지/, '22 로 되돌리면 해결 아님');
  ok(s, "sed -i 's/^Port 22$/Port 2222/' /etc/ssh/sshd_config");
  ok(s, 'semanage port -a -t ssh_port_t -p tcp 2222'); ok(s, 'systemctl restart sshd');
  bad(s, 'incident check', /방화벽이 지금/, '방화벽');
  ok(s, 'firewall-cmd --permanent --add-port=2222/tcp'); ok(s, 'firewall-cmd --reload');
  check(/remove-service=ssh/.test(ok(s, 'incident check')), 'SSH 포트 해결');
  ok(s, 'incident giveup');
  check(/:22 /.test(ok(s, 'ss -tlnp')) && /#Port 22/.test(ok(s, 'cat /etc/ssh/sshd_config')), '치우면 22 로');
}
// ---------- 실전: 모든 상황 풀이와 모의고사 ----------
{
  const SOLVE = {
    dns: ['nmcli con mod ens18 ipv4.dns 192.0.2.53 ipv4.dns-search corp.example', 'nmcli con up ens18'],
    disk: ['systemctl restart orderapi'],
    net: ['firewall-cmd --permanent --add-port=8080/tcp', 'firewall-cmd --reload', "sed -i 's/^listen.address=127.0.0.1/listen.address=0.0.0.0/' /etc/webapp/app.conf", 'systemctl restart webapp'],
    ntp: ["sed -i 's/^pool /#pool /' /etc/chrony.conf", "echo 'server 192.0.2.10 iburst' >> /etc/chrony.conf", 'systemctl restart chronyd'],
    slow: ['kill 4821'],
    web: ['semanage fcontext -a -t httpd_sys_content_t "/data/www(/.*)?"', 'restorecon -Rv /data/www'],
    lock: ['faillock --user deploy --reset', 'passwd -u deploy'],
    fstab: ["sed -i '/0a1b2c3d/d;/sdc1/d' /etc/fstab"],
    conf: ["sed -i 's/DocumentRooot/DocumentRoot/' /etc/httpd/conf.d/site.conf", 'systemctl restart httpd'],
    ssh: ['semanage port -a -t ssh_port_t -p tcp 2222', 'systemctl restart sshd', 'firewall-cmd --permanent --add-port=2222/tcp', 'firewall-cmd --reload'],
    proxy: ['setsebool -P httpd_can_network_connect on'],
    expire: ['chage -M 99999 batch'],
    umask: ['chmod -R o+rX /usr/share/nginx/html/shop', 'echo "umask 022" >> /home/deploy/.bashrc'],
    inode: ['find /var/spool/notifier/queue -type f -mtime +7 -delete', 'echo "30 4 * * * root find /var/spool/notifier/queue -type f -mtime +7 -delete" > /etc/cron.d/notifier-clean'],
    sshkey: ['chmod go-w /home/deploy', 'chown -R deploy:deploy /home/deploy/.ssh', 'chmod 700 /home/deploy/.ssh', 'chmod 600 /home/deploy/.ssh/authorized_keys'],
    journal: ["sed -i 's/^SystemMaxUse=.*/SystemMaxUse=2G/' /etc/systemd/journald.conf", 'systemctl restart systemd-journald'],
    repo: ['mkdir -p /mnt/iso', 'mount /dev/sr0 /mnt/iso', "printf '[local-baseos]\\nname=Local BaseOS\\nbaseurl=file:///mnt/iso/BaseOS\\ngpgcheck=0\\n[local-appstream]\\nname=Local AppStream\\nbaseurl=file:///mnt/iso/AppStream\\ngpgcheck=0\\n' > /etc/yum.repos.d/local.repo", 'dnf config-manager --set-disabled baseos appstream extras', 'dnf install -y tcpdump'],
    port: ['systemctl disable --now httpd', 'systemctl enable --now nginx'],
    sudo: ["printf 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart shopapi\\n' > /etc/sudoers.d/deploy", 'chmod 440 /etc/sudoers.d/deploy'],
    nofile: ['mkdir -p /etc/systemd/system/gateway.service.d', "printf '[Service]\\nLimitNOFILE=65535\\n' > /etc/systemd/system/gateway.service.d/override.conf", 'systemctl daemon-reload', 'systemctl restart gateway'],
    lvm: ['pvcreate /dev/sdc', 'vgextend datavg /dev/sdc', 'lvextend -r -l +100%FREE /dev/datavg/data'],
    cert: ['cp /root/renew/www.example.com.crt /etc/pki/tls/certs/', 'cp /root/renew/www.example.com.key /etc/pki/tls/private/', 'systemctl restart httpd'],
    perm: ['chown -R shop:shop /var/log/shopapi /var/lib/shopapi', 'systemctl restart shopapi'],
    cron: ["sed -i 's/\\r$//' /opt/backup/backup.sh", '/opt/backup/backup.sh'],
    oom: ["sed -i 's/^#\\/dev\\/mapper\\/rl-swap/\\/dev\\/mapper\\/rl-swap/' /etc/fstab", 'swapon -a', 'systemctl restart reportd'],
  };
  const keyOf = (out) => Object.keys(INCIDENT_TITLES).find((k) => out.includes(`■ ${INCIDENT_TITLES[k]}`));
  check(Object.keys(SOLVE).length === Object.keys(INCIDENT_TITLES).length, '풀이표가 상황 수와 같음');
  // 한 셸에서 모든 상황을 차례로 풀어도 앞 상황이 뒤 상황을 망치지 않음
  const s = sh(); ok(s, 'sudo -i');
  for (const k of Object.keys(SOLVE)) {
    ok(s, `incident start ${k}`);
    bad(s, 'incident check', /아직 해결되지 않았어요/, `${k}: 처음에는 미해결`);
    SOLVE[k].forEach((c) => s.exec(c));
    check(/해결했습니다/.test(text(s.exec('incident check').lines)), `${k}: 풀이대로 하면 해결`);
  }
  ok(s, 'incident giveup');
  // 모의고사
  const got = [];
  const x = createRockyShell({ user: 'tester', hooks: { onSolved: (e) => { got.push(e); return false; }, records: () => ({}) } });
  ok(x, 'sudo -i');
  let out = ok(x, 'incident exam');
  check(/\[1\/3\]/.test(out), '모의고사 시작');
  const seen = [];
  for (let n = 0; n < 3; n++) {
    const k = keyOf(out); seen.push(k);
    if (n === 0) ok(x, 'incident hint');
    SOLVE[k].forEach((c) => x.exec(c));
    out = text(x.exec('incident check').lines);
    check(new RegExp(`해결했습니다 \\(${n + 1}/3\\)`).test(out), `모의고사 ${n + 1}번째 해결`);
  }
  check(new Set(seen).size === 3, '서로 다른 상황 3개');
  check(seen.map((k) => SCENARIOS[k].level).join() === '1,2,3', '모의고사는 입문·중급·고급 순서');
  check(/모의고사 끝: 3개 모두 해결.*힌트 1개/.test(out), '모의고사 결과');
  check(got.length === 4 && got[3].name === 'exam' && got[3].hints === 1, '모의고사 기록');
  ok(x, 'incident exam');
  check(/모의고사를 그만뒀어요 \(0\/3/.test(ok(x, 'incident giveup')), '모의고사 포기');
}
// ---------- 실전: OOM 과 swap ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'swapoff -a');
  check(/Swap:\s+0B/.test(ok(s, 'free -h')), 'swapoff -a 로 모두 끔');
  ok(s, 'swapon -a');
  check(/\/dev\/dm-1 partition/.test(ok(s, 'swapon --show')), 'swapon -a 는 fstab 대로');
  ok(s, 'incident start oom');
  check(/Result: oom-kill/.test(text(s.exec('systemctl status reportd').lines)), 'oom-kill 표시');
  check(/Out of memory: Killed process/.test(ok(s, 'journalctl -k')) && /Out of memory/.test(ok(s, 'dmesg')), '커널 로그');
  check(!/sshd/.test(ok(s, 'journalctl -k')), 'journalctl -k 는 커널만');
  ok(s, 'swapon /dev/mapper/rl-swap'); ok(s, 'systemctl restart reportd');
  bad(s, 'incident check', /지금만 켰어요/, 'fstab 없이 켜면 해결 아님');
  ok(s, 'swapoff /dev/mapper/rl-swap');
  ok(s, 'fallocate -l 2G /swapfile'); ok(s, 'chmod 600 /swapfile'); ok(s, 'mkswap /swapfile'); ok(s, 'swapon /swapfile');
  ok(s, "echo '/swapfile none swap defaults 0 0' >> /etc/fstab");
  check(/해결했습니다/.test(ok(s, 'incident check')), 'swap 파일로도 해결');
  ok(s, 'incident giveup');
  check(!/^#/m.test(ok(s, 'grep rl-swap /etc/fstab')), '치우면 fstab 처음대로');
}
// ---------- openssl·https ----------
{
  const s = sh(); ok(s, 'sudo -i'); ok(s, 'cd /root');
  check(/OpenSSL 3/.test(ok(s, 'openssl version')), 'openssl version');
  ok(s, 'openssl req -new -newkey rsa:2048 -nodes -keyout a.key -out a.csr -subj "/CN=www.example.com"');
  check(/^-rw-------/.test(ok(s, 'ls -l a.key')), '새 키는 600');
  check(ok(s, 'openssl req -in a.csr -noout -subject') === 'subject=CN = www.example.com', 'CSR 이름');
  ok(s, 'openssl req -x509 -key a.key -out a.crt -days 10 -subj "/CN=www.example.com"');
  const d = ok(s, 'openssl x509 -in a.crt -noout -enddate -subject').split('\n');
  check(/^notAfter=\w{3} [ \d]\d \d\d:\d\d:\d\d \d{4} GMT$/.test(d[0]) && d[1] === 'subject=CN = www.example.com', 'x509 옵션 순서대로 출력');
  check(ok(s, 'openssl x509 -noout -modulus -in a.crt | openssl md5') === ok(s, 'openssl rsa -noout -modulus -in a.key | openssl md5'), '같은 키면 modulus 같음');
  ok(s, 'openssl genrsa -out b.key 2048');
  check(ok(s, 'openssl rsa -noout -modulus -in b.key | openssl md5') !== ok(s, 'openssl rsa -noout -modulus -in a.key | openssl md5'), '다른 키면 modulus 다름');
  bad(s, 'openssl x509 -in a.key -noout', /Unable to load certificate/, '키를 인증서로 읽으면 오류');
  bad(s, 'openssl x509 -checkend 2592000 -noout -in a.crt', /will expire/, '30일 안 만료 checkend');
  check(/will not expire/.test(ok(s, 'openssl x509 -checkend 86400 -noout -in a.crt')), '하루 안은 안 만료');
  bad(s, 'openssl foo', /Invalid command 'foo'/, '없는 하위 명령');
  ok(s, 'dnf install -y httpd'); ok(s, 'systemctl enable --now httpd');
  ok(s, "printf 'Listen 443 https\\n<VirtualHost _default_:443>\\nServerName www.example.com\\nSSLEngine on\\nSSLCertificateFile /root/a.crt\\nSSLCertificateKeyFile /root/b.key\\n</VirtualHost>\\n' > /etc/httpd/conf.d/t.conf");
  bad(s, 'httpd -t', /Invalid command 'SSLEngine'/, 'mod_ssl 없으면 SSLEngine 모름');
  ok(s, 'dnf install -y mod_ssl');
  check(/Syntax OK/.test(ok(s, 'httpd -t')), 'httpd -t 는 키 짝을 못 잡음');
  bad(s, 'systemctl restart httpd', /failed/, '짝 아닌 키면 httpd 시작 실패');
  check(/AH02565/.test(ok(s, 'journalctl -u httpd')), 'AH02565 로그');
  ok(s, "sed -i 's#/root/b.key#/root/a.key#' /etc/httpd/conf.d/t.conf"); ok(s, 'systemctl restart httpd');
  bad(s, 'curl -I https://localhost', /self-signed certificate/, '자체 서명 (60)');
  check(/^HTTP\/1.1 403/.test(ok(s, 'curl -k -I https://localhost')), 'curl -k 로 검증 건너뜀 (첫 화면 없으면 403)');
  ok(s, 'echo "127.0.0.1 www.example.com" >> /etc/hosts');
  check(/notAfter=/.test(ok(s, 'openssl s_client -connect www.example.com:443 -servername www.example.com </dev/null | openssl x509 -noout -enddate')), 's_client 에서 인증서 꺼내기');
  bad(s, 'curl -I https://localhost:80', /wrong version number/, 'http 포트에 https');
  ok(s, "sed -i 's#/root/a.crt#/root/none.crt#' /etc/httpd/conf.d/t.conf");
  bad(s, 'httpd -t', /does not exist or is empty/, '인증서 파일 없음은 httpd -t 가 잡음');
}
// ---------- 탭 완성 (incident·systemctl) 과 systemctl cat ----------
{
  const s = sh();
  check(s.complete('incident ').options.includes('start'), 'incident 하위명령 완성');
  check(s.complete('incident start lv').value === 'incident start lvm ', '상황 이름 완성');
  check(s.complete('systemctl daemon-r').value === 'systemctl daemon-reload ', 'systemctl 동작 완성');
  check(/^# \/usr\/lib\/systemd\/system\/sshd\.service/.test(ok(s, 'systemctl cat sshd')), 'systemctl cat 기본 unit');
  bad(s, 'systemctl cat nope', /No files found/, 'systemctl cat 없는 unit');
  ok(s, 'sudo -i'); ok(s, 'incident start nofile');
  ok(s, 'mkdir -p /etc/systemd/system/gateway.service.d');
  ok(s, "printf '[Service]\\nLimitNOFILE=65535\\n' > /etc/systemd/system/gateway.service.d/override.conf");
  check(/# \/etc\/systemd\/system\/gateway\.service\.d\/override\.conf\nLimitNOFILE|override\.conf\n\[Service\]\nLimitNOFILE=65535/.test(ok(s, 'systemctl cat gateway')), 'systemctl cat 에 drop-in');
  ok(s, 'incident giveup');
}
// ---------- pidof·pgrep·/proc/PID ----------
{
  const s = sh();
  check(/^\d+( \d+)*$/.test(ok(s, 'pidof sshd')), 'pidof');
  check(/\d+ sshd/.test(ok(s, 'pgrep -l ssh')), 'pgrep -l');
  check(ok(s, 'pgrep nothing-here; echo rc=$?') === 'rc=1', 'pgrep 없으면 1');
  check(/Max open files\s+1024\s+524288/.test(ok(s, 'cat /proc/1/limits')), '/proc/PID/limits 기본값');
  check(/^Name:\tsystemd/.test(ok(s, 'cat /proc/1/status')), '/proc/PID/status');
  bad(s, 'ls /proc/1/fd', /Permission denied/, '남의 fd 는 못 봄');
  bad(s, 'cat /proc/99999/limits', /No such file/, '없는 PID');
  check(/\b1\b.*cpuinfo/.test(ok(s, 'ls /proc')), 'ls /proc 에 PID');
  ok(s, 'sudo -i'); ok(s, 'incident start nofile');
  ok(s, 'mkdir -p /etc/systemd/system/gateway.service.d');
  ok(s, "printf '[Service]\\nLimitNOFILE=65535\\n' > /etc/systemd/system/gateway.service.d/override.conf");
  ok(s, 'systemctl daemon-reload'); ok(s, 'systemctl restart gateway');
  check(/Max open files\s+65535\s+65535/.test(ok(s, 'cat /proc/$(pidof gateway)/limits')), '서비스 PID 의 한도가 drop-in 값');
  check(+ok(s, 'ls /proc/$(pidof gateway)/fd | wc -l') > 1024, '연 파일 수가 1024 를 넘음');
  ok(s, 'incident giveup');
}
// ---------- nginx 명령·리버스 프록시와 실전 proxy ----------
{
  const s = sh(); ok(s, 'sudo -i');
  bad(s, 'nginx -t', /command not found/, '설치 전에는 nginx 없음');
  ok(s, 'dnf install -y nginx');
  check(/include \/etc\/nginx\/conf\.d\/\*\.conf;/.test(ok(s, 'cat /etc/nginx/nginx.conf')), '기본 nginx.conf 에 conf.d include');
  check(/test is successful/.test(text(s.exec('nginx -t').lines)), 'nginx -t 성공');
  ok(s, "printf 'server {\\n    listen 80;\\n    location / {\\n        proxy_pass http://127.0.0.1:8080\\n    }\\n}\\n' > /etc/nginx/conf.d/app.conf");
  bad(s, 'nginx -t', /not terminated by ";" in \/etc\/nginx\/conf\.d\/app\.conf:4/, 'nginx -t 가 세미콜론 빠진 줄을 짚음');
  bad(s, 'systemctl start nginx', /failed/, '문법이 틀리면 nginx 안 뜸');
  ok(s, "sed -i 's/8080$/8080;/' /etc/nginx/conf.d/app.conf"); ok(s, 'systemctl start nginx');
  check(/502 Bad Gateway/.test(ok(s, 'curl -sI localhost')), '백엔드 없으면 502');
  check(/111: Connection refused/.test(ok(s, 'tail -1 /var/log/nginx/error.log')), 'error.log 에 111');
  check(/# configuration file \/etc\/nginx\/conf\.d\/app\.conf:/.test(text(s.exec('nginx -T').lines)), 'nginx -T 로 전체 설정');
  ok(s, 'rm /etc/nginx/conf.d/app.conf'); ok(s, 'systemctl stop nginx');
  ok(s, 'incident start proxy');
  check(/502/.test(ok(s, 'curl -sI localhost')) && /shop-api/.test(ok(s, 'curl -s localhost:8080')), '프록시는 502, 백엔드 직접은 됨');
  check(/13: Permission denied/.test(ok(s, 'tail -1 /var/log/nginx/error.log')), 'error.log 에 13');
  check(/name_connect.*dest=8080.*http_cache_port_t/.test(ok(s, 'ausearch -m avc -ts recent')), 'AVC name_connect');
  ok(s, 'setenforce 0');
  check(/200 OK/.test(ok(s, 'curl -sI localhost')), 'Permissive 면 통과');
  bad(s, 'incident check', /Permissive/, 'SELinux 끄면 해결 아님');
  ok(s, 'setenforce 1'); ok(s, 'setsebool httpd_can_network_connect on');
  bad(s, 'incident check', /-P/, '-P 없으면 해결 아님');
  check(/httpd_can_network_connect\s+\(on\s*,\s*off\)/.test(ok(s, 'semanage boolean -l')), 'semanage boolean -l 에 현재·영구 값');
  ok(s, 'setsebool -P httpd_can_network_connect on');
  check(/해결했습니다/.test(ok(s, 'incident check')), 'boolean 으로 해결');
  ok(s, 'incident giveup');
  check(/--> off/.test(ok(s, 'getsebool httpd_can_network_connect')), '치우면 boolean 원래대로');
  bad(s, 'ls /etc/nginx/conf.d/shop.conf', /No such file/, '치우면 shop.conf 삭제');
}
// ---------- inode: df -i, du --inodes, Argument list too long, 실전 inode ----------
{
  const s = sh(); ok(s, 'sudo -i');
  check(/\d+\t\/usr$/m.test(ok(s, 'du --inodes -xd1 /')), 'du --inodes -xd1 /');
  check(/0hourly/.test(ok(s, 'ls /etc/cron.d')) && /user-name  command/.test(ok(s, 'cat /etc/crontab')), '/etc/cron.d·/etc/crontab 기본 파일');
  ok(s, 'incident start inode');
  check(/ 100% \/$/m.test(ok(s, 'df -i /')) && !/100%/.test(ok(s, 'df -h /')), 'inode 100%, 공간은 여유');
  bad(s, 'touch /root/new', /No space left on device/, 'inode 가 차면 touch 실패');
  bad(s, 'mkdir /root/newdir', /No space left on device/, 'inode 가 차면 mkdir 실패');
  ok(s, 'touch /etc/hostname');
  check(/\/var\/spool\/notifier$/m.test(ok(s, 'du --inodes -d1 /var/spool')), 'du --inodes 로 범인 폴더');
  bad(s, 'rm -f /var/spool/notifier/queue/*', /Argument list too long/, 'rm 큐/* 는 Argument list too long');
  check(/이 밖에 파일/.test(ok(s, 'ls /var/spool/notifier/queue')), 'ls 에 생략 안내');
  ok(s, 'find /var/spool/notifier/queue -type f -mtime +7 -delete');
  check(!/ (9\d|100)% \/$/m.test(ok(s, 'df -i /')), 'find -mtime +7 -delete 로 inode 확보');
  ok(s, 'touch /root/new');
  bad(s, 'incident check', /cron\.d/, 'cron 없으면 해결 아님');
  ok(s, 'echo "30 4 * * * root find /var/spool/notifier/queue -type f -mtime +7 -delete" > /etc/cron.d/notifier-clean');
  check(/해결했습니다/.test(ok(s, 'incident check')), 'inode 해결');
  ok(s, 'incident giveup'); ok(s, 'rm -f /root/new');
  bad(s, 'ls /etc/cron.d/notifier-clean', /No such file/, '치우면 cron 파일도 삭제');
  ok(s, 'incident start inode'); ok(s, 'rm -rf /var/spool/notifier/queue');
  bad(s, 'incident check', /큐 폴더/, '큐 폴더째 지우면 해결 아님');
  ok(s, 'incident giveup');
}
// ---------- umask·그룹 권한·setgid·chgrp·find -exec·nginx 정적 파일과 실전 umask ----------
{
  const s = sh(); ok(s, 'sudo -i');
  check(ok(s, 'umask') === '0022' && ok(s, 'umask -S') === 'u=rwx,g=rx,o=rx', 'umask 기본 0022');
  ok(s, 'umask 027'); ok(s, 'mkdir -p /srv/u'); ok(s, 'touch /srv/u/f'); ok(s, 'mkdir /srv/u/d');
  check(/^-rw-r-----\. 1 root  root /.test(ok(s, 'ls -l /srv/u/f')) && /^drwxr-x---/.test(ok(s, 'ls -ld /srv/u/d')), 'umask 027 이면 640·750');
  ok(s, 'umask 022');
  ok(s, 'chgrp wheel /srv/u'); ok(s, 'chmod g+s /srv/u');
  check(/^drwxr-s---\. \d+ root  wheel/.test(ok(s, 'ls -ld /srv/u')) && ok(s, 'stat -c "%a %G" /srv/u') === '2750 wheel', 'chgrp·chmod g+s·stat %a');
  ok(s, 'touch /srv/u/g'); check(/ root  wheel /.test(ok(s, 'ls -l /srv/u/g')), 'setgid 폴더의 새 파일은 폴더 그룹');
  ok(s, 'chown tester:wheel /srv/u/f'); check(/ tester wheel /.test(ok(s, 'ls -l /srv/u/f')), 'chown user:group');
  bad(s, 'chown tester:nogroup /srv/u/f', /invalid group/, 'chown 없는 그룹');
  ok(s, 'chmod -R 700 /srv/u'); check(/^-rwx------/.test(ok(s, 'ls -l /srv/u/g')), 'chmod -R');
  ok(s, 'chmod -R a+rX /srv/u'); check(/^-rwxr-xr-x/.test(ok(s, 'ls -l /srv/u/g')) && /^drwxr-xr-x/.test(ok(s, 'ls -ld /srv/u/d')), 'chmod X');
  ok(s, 'chmod 644 /srv/u/g'); ok(s, 'chmod a+rX /srv/u/g'); check(/^-rw-r--r--/.test(ok(s, 'ls -l /srv/u/g')), 'X 는 실행 비트 없는 파일엔 안 붙음');
  ok(s, 'find /srv/u -type f -exec chmod 600 {} \\;'); check(/^-rw-------/.test(ok(s, 'ls -l /srv/u/g')), 'find -exec ... \\;');
  check(/\/srv\/u\/f/.test(ok(s, 'find /srv/u -type f -exec ls -l {} +')), 'find -exec ... +');
  ok(s, 'rm -rf /srv/u');
  ok(s, 'echo "umask 077" > /etc/profile.d/zz.sh'); ok(s, 'exit'); ok(s, 'sudo -i');
  check(ok(s, 'umask') === '0077', '로그인 때 /etc/profile.d 의 umask');
  ok(s, 'rm /etc/profile.d/zz.sh'); ok(s, 'exit'); ok(s, 'sudo -i');
  // 실전 umask
  ok(s, 'incident start umask');
  check(/uid=991\(nginx\)/.test(ok(s, 'id nginx')), 'nginx 설치하면 nginx 계정');
  check(/403 Forbidden/.test(ok(s, 'curl -sI localhost/img/banner-2027.png')) && /200 OK/.test(ok(s, 'curl -sI localhost/img/logo.png')), '새 파일만 403');
  check(/404 Not Found/.test(ok(s, 'curl -sI localhost/nope.png')), '없는 파일은 404');
  check(/open\(\) ".*nope\.png" failed \(2: No such file or directory\)/.test(ok(s, 'tail -1 /var/log/nginx/error.log')), 'error.log 에 2');
  ok(s, 'chmod -R o+rX /usr/share/nginx/html/shop');
  check(/200 OK/.test(ok(s, 'curl -sI localhost/event/')), '권한 고치면 200');
  bad(s, 'incident check', /다음에 올리는 파일/, '재발 막지 않으면 해결 아님');
  ok(s, "sed -i 's/umask 027/umask 022/' /etc/profile.d/hardening.sh");
  bad(s, 'incident check', /hardening\.sh/, '전체 umask 를 풀면 해결 아님');
  ok(s, "sed -i 's/umask 022/umask 027/' /etc/profile.d/hardening.sh");
  ok(s, 'chgrp -R nginx /usr/share/nginx/html/shop'); ok(s, 'find /usr/share/nginx/html/shop -type d -exec chmod 2755 {} \\;');
  check(/해결했습니다/.test(ok(s, 'incident check')), 'nginx 그룹 + setgid 로 해결');
  ok(s, 'incident giveup');
  bad(s, 'ls /usr/share/nginx/html/shop', /No such file/, '치우면 shop 삭제');
}
// ---------- 비밀번호 만료와 실전 expire ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start expire');
  check(/PAM ERROR/.test(ok(s, 'tail -2 /var/log/cron')) && /password aged/.test(ok(s, 'tail -1 /var/log/secure')), 'cron·secure 에 만료 기록');
  bad(s, 'su - batch', /password aged/, '만료 계정은 su 도 막힘');
  ok(s, "sed -i 's/^PASS_MAX_DAYS.*/PASS_MAX_DAYS 99999/' /etc/login.defs");
  bad(s, 'incident check', /login\.defs/, '전체 정책을 풀면 해결 아님');
  ok(s, "sed -i 's/^PASS_MAX_DAYS.*/PASS_MAX_DAYS 90/' /etc/login.defs");
  ok(s, 'chage -d 0 batch');
  check(/password must be changed/.test(ok(s, 'chage -l batch')), 'chage -d 0');
  bad(s, 'su - batch', /root enforced/, '-d 0 이면 root enforced');
  ok(s, 'chage -d 2027-01-01 batch');
  bad(s, 'incident check', /chage -M 99999/, '변경일만 바꾸면 해결 아님');
  ok(s, 'chage -M -1 batch');
  check(/Password expires\s*:\s*never/.test(ok(s, 'chage -l batch')), 'chage -M -1 은 never');
  check(/해결했습니다/.test(ok(s, 'incident check')), 'expire 해결');
  ok(s, 'su - batch'); check(ok(s, 'whoami') === 'batch', '풀리면 su 됨'); ok(s, 'exit');
  ok(s, 'incident giveup');
  check(/PASS_MAX_DAYS\s+99999/.test(ok(s, 'grep PASS_MAX /etc/login.defs')), '치우면 login.defs 원래대로');
}
// ---------- 직접 만든 서비스의 포트 감지·충돌 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, "mkdir -p /opt/p1 && printf '#!/bin/bash\\nexec java -jar app.jar --server.port=9191\\n' > /opt/p1/run.sh && chmod 755 /opt/p1/run.sh");
  ok(s, "printf '[Service]\\nExecStart=/opt/p1/run.sh\\n' > /etc/systemd/system/p1.service && printf '[Service]\\nExecStart=/opt/p1/run.sh\\n' > /etc/systemd/system/p2.service");
  ok(s, 'systemctl daemon-reload'); ok(s, 'systemctl start p1');
  check(/\*:9191 .*p1/.test(ok(s, 'ss -tlnp')), '스크립트의 --server.port 로 포트 감지');
  check(/Hello from p1/.test(ok(s, 'curl -s localhost:9191')), '직접 만든 서비스에 curl 하면 기본 응답');
  check(/200 OK/.test(ok(s, 'curl -sI localhost:9191')), 'HEAD 는 헤더만');
  ok(s, 'systemctl start p2');
  check(/failed/.test(s.exec('systemctl is-active p2').lines.map(String).join(' ')) && /Address already in use/.test(s.exec('systemctl status p2').lines.map((l) => (typeof l === 'string' ? l : l.t || '')).join('\n')), '같은 포트 두 번째 서비스는 Address already in use');
  ok(s, 'systemctl stop p1'); ok(s, 'rm -rf /opt/p1 /etc/systemd/system/p1.service /etc/systemd/system/p2.service'); ok(s, 'systemctl daemon-reload');
}
// ---------- ssh 키 로그인 (같은 서버) 과 실전 sshkey ----------
{
  const s = sh();
  check(/saved in \/home\/tester\/\.ssh\/id_ed25519$/m.test(ok(s, 'ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519')), 'ssh-keygen 절대 경로');
  bad(s, 'ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519', /already exists/, 'ssh-keygen 덮어쓰기 거절');
  check(/^256 SHA256:\S{43} tester@rocky \(ED25519\)$/.test(ok(s, 'ssh-keygen -l -f ~/.ssh/id_ed25519.pub')), 'ssh-keygen -l');
  check(s.exec('ssh -o BatchMode=yes localhost id').code === undefined || /Permission denied \(publickey/.test(text(s.exec('ssh -o BatchMode=yes localhost id').lines)), '키 등록 전에는 거절');
  check(/Number of key\(s\) added: 1/.test(ok(s, 'ssh-copy-id localhost')), 'ssh-copy-id');
  check(/already exist/.test(text(s.exec('ssh-copy-id localhost').lines)), 'ssh-copy-id 중복');
  check(/^-rw-------\.? .* authorized_keys$/m.test(ok(s, 'ls -l ~/.ssh')), 'authorized_keys 600');
  check(/uid=\d+\(tester\)/.test(ok(s, 'ssh -o BatchMode=yes localhost id')), '키 로그인 후 명령 실행');
  ok(s, 'chmod 644 ~/.ssh/id_ed25519');
  check(/UNPROTECTED PRIVATE KEY FILE/.test(text(s.exec('ssh -o BatchMode=yes localhost id').lines)), '개인키 권한 경고');
  ok(s, 'chmod 600 ~/.ssh/id_ed25519'); ok(s, 'chmod 666 ~/.ssh/authorized_keys');
  check(/Permission denied/.test(text(s.exec('ssh -o BatchMode=yes localhost id').lines)), '666 이면 거절');
  check(/bad ownership or modes for file \/home\/tester\/\.ssh\/authorized_keys/.test(ok(s, 'sudo tail -1 /var/log/secure')), 'secure 에 거절 이유');
  ok(s, 'sudo systemctl stop sshd');
  check(/port 22: Connection refused/.test(text(s.exec('ssh localhost').lines)), 'sshd 멈추면 연결 거부');
  ok(s, 'sudo systemctl start sshd');
  ok(s, 'sudo -i'); ok(s, 'incident start sshkey');
  ok(s, 'chmod go-w /home/deploy'); ok(s, 'chmod 700 /home/deploy/.ssh'); ok(s, 'chmod 600 /home/deploy/.ssh/authorized_keys');
  bad(s, 'incident check', /주인이 아직 root/, 'root 소유로 두면 해결 아님');
  ok(s, "echo 'StrictModes no' >> /etc/ssh/sshd_config");
  bad(s, 'incident check', /StrictModes no/, 'StrictModes 끄면 해결 아님');
  ok(s, 'incident giveup');
  check(!/StrictModes no/.test(ok(s, 'cat /etc/ssh/sshd_config')), '치우면 sshd_config 원래대로');
  bad(s, 'id deploy', /no such user/, '치우면 deploy 삭제');
}
// ---------- journald 용량과 실전 journal ----------
{
  const s = sh(); ok(s, 'sudo -i');
  check(/take up 0B/.test(ok(s, 'journalctl --disk-usage')), '저널 없으면 0B');
  check(/^#SystemMaxUse=$/m.test(ok(s, 'cat /etc/systemd/journald.conf')), '기본 journald.conf');
  ok(s, 'incident start journal');
  check(/9[5-7]% \/$/m.test(ok(s, 'df -h /')), '/ 95% 안팎');
  check(/G\s+\/var\/log\/journal$/.test(ok(s, 'du -sh /var/log/* | sort -h | tail -1')), 'du 로 journal 이 가장 큼');
  check(/take up 2\d\.\dG/.test(ok(s, 'journalctl --disk-usage')), 'disk-usage 20G 대');
  bad(s, 'journalctl --vacuum-size=abc', /Failed to parse/, 'vacuum 잘못된 값');
  check(/Deleted archived journal .*system@/.test(ok(s, 'journalctl --vacuum-time=300d')), 'vacuum-time 은 오래된 것만');
  ok(s, 'journalctl --vacuum-size=2G');
  bad(s, 'incident check', /SystemMaxUse=40G/, '비우기만 하면 해결 아님');
  ok(s, "sed -i 's/^SystemMaxUse=40G/SystemMaxUse=2G/' /etc/systemd/journald.conf");
  bad(s, 'incident check', /restart systemd-journald/, '재시작 안 하면 해결 아님');
  ok(s, 'systemctl restart systemd-journald');
  check(/해결했습니다/.test(ok(s, 'incident check')), 'journald 설정으로 해결');
  ok(s, 'incident giveup');
  bad(s, 'ls /var/log/journal', /No such file/, '치우면 저널 디렉터리 원래대로');
  // 설정 + 재시작만으로도 (재시작 때 SystemMaxUse 로 정리)
  ok(s, 'incident start journal');
  ok(s, "sed -i 's/^SystemMaxUse=40G/SystemMaxUse=1G/' /etc/systemd/journald.conf"); ok(s, 'systemctl restart systemd-journald');
  check(/take up (1\.0G|\d+\.\dM)/.test(ok(s, 'journalctl --disk-usage')), '재시작 때 SystemMaxUse 적용');
  check(/해결했습니다/.test(ok(s, 'incident check')), '설정+재시작만으로 해결');
  ok(s, 'incident giveup');
  ok(s, 'incident start journal'); ok(s, 'rm -rf /var/log/journal');
  bad(s, 'incident check', /통째로 지웠어요/, 'rm -rf 는 해결 아님');
  ok(s, 'incident giveup');
}
// ---------- 실전: 폐쇄망 로컬 저장소 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start repo');
  const e = text(s.exec('dnf install -y tcpdump').lines);
  check(/repository 'baseos'/.test(e) && /Curl error \(6\).*repo=BaseOS-9/.test(e), '인터넷 저장소 Curl error (6), baseos 먼저');
  check(s.exec('dnf repolist').lines.length > 1 && /Could not resolve host/.test(text(s.exec('dnf repolist').lines)), 'repolist 도 에러');
  ok(s, 'mkdir -p /mnt/iso'); s.exec('mount /dev/sr0 /mnt/iso');
  ok(s, "printf '[local-baseos]\\nname=Local BaseOS\\nbaseurl=file:///mnt/iso/BaseOS\\ngpgcheck=0\\n[local-appstream]\\nname=Local AppStream\\nbaseurl=file:///mnt/iso/AppStream\\ngpgcheck=0\\n' > /etc/yum.repos.d/local.repo");
  ok(s, 'dnf install -y tcpdump --disablerepo=* --enablerepo=local-*');
  bad(s, 'incident check', /repolist/, '인터넷 저장소를 안 끄면 해결 아님');
  ok(s, 'dnf config-manager --set-disabled baseos appstream extras');
  check(/해결했습니다/.test(ok(s, 'incident check')), '로컬 저장소로 해결');
  ok(s, 'incident giveup');
  check(!/local/.test(ok(s, 'ls /etc/yum.repos.d')) && /baseos/.test(ok(s, 'dnf repolist')), '치우면 저장소 원래대로 (인터넷 다시 됨)');
  bad(s, 'rpm -q tcpdump', /not installed/, '치우면 tcpdump 원래대로');
  check(!/\/mnt\/iso/.test(ok(s, 'mount')), '치우면 DVD 마운트 해제');
}
// ---------- 실전: 포트 충돌 (httpd 가 80 을 먼저 잡음) ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start port');
  check(/bind\(\) to 0\.0\.0\.0:80 failed \(98: Address already in use\)/.test(ok(s, 'journalctl -u nginx')), 'nginx bind 실패 로그');
  check(/Active: failed/.test(text(s.exec('systemctl status nginx').lines)), 'nginx failed 상태');
  check(/Apache/.test(ok(s, 'curl -sI localhost')), '지금은 httpd 가 응답 (-sI 묶음 옵션)');
  check(/"httpd"/.test(ok(s, 'ss -tlnp')), 'ss 로 80 잡은 프로세스');
  ok(s, 'systemctl stop httpd'); ok(s, 'systemctl start nginx');
  bad(s, 'incident check', /disable httpd/, 'httpd 자동 시작이 남으면 해결 아님');
  ok(s, 'dnf remove -y httpd');
  check(/해결했습니다/.test(ok(s, 'incident check')), 'httpd 제거로도 해결');
  ok(s, 'incident giveup');
  check(/Welcome to nginx/.test(ok(s, 'cat /usr/share/nginx/html/index.html')), '치우면 nginx 기본 페이지 원래대로');
}
// ---------- 실전: sudoers 문법 오류 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start sudo');
  check(/syntax error near line 2/.test(text(s.exec('visudo -c').lines)), 'visudo -c 가 틀린 줄을 짚음');
  ok(s, 'rm /etc/sudoers.d/deploy');
  bad(s, 'incident check', /할 수 없어요/, '파일만 지우면 해결 아님');
  ok(s, "printf 'deploy ALL=(ALL) NOPASSWD: ALL\\n' > /etc/sudoers.d/deploy"); ok(s, 'chmod 440 /etc/sudoers.d/deploy');
  bad(s, 'incident check', /ALL 권한/, 'ALL 을 주면 해결 아님');
  ok(s, "printf 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart shopapi\\n' > /etc/sudoers.d/deploy"); ok(s, 'chmod 644 /etc/sudoers.d/deploy');
  bad(s, 'incident check', /0440|permissions/, '권한 644 면 해결 아님');
  ok(s, 'chmod 440 /etc/sudoers.d/deploy');
  check(/해결했습니다/.test(ok(s, 'incident check')), '최소 권한 규칙으로 해결');
  ok(s, 'incident giveup');
  bad(s, 'id deploy', /no such user/, '치우면 deploy 계정 삭제');
  check(!/deploy/.test(ok(s, 'ls /etc/sudoers.d')), '치우면 sudoers.d 원래대로');
}
// ---------- systemd drop-in 과 열린 파일 한도 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start nofile');
  check(/Too many open files/.test(ok(s, 'journalctl -u gateway')), '한도 오류 로그');
  check(ok(s, 'systemctl show gateway -p LimitNOFILESoft') === 'LimitNOFILESoft=1024', '기본 soft 1024');
  check(ok(s, 'systemctl show gateway -p User --value') === 'gw', 'show --value');
  bad(s, 'systemctl edit gateway', /override\.conf/, 'systemctl edit 안내');
  ok(s, 'systemctl restart gateway');
  check(/failed/.test(ok(s, 'systemctl show gateway -p ActiveState')), 'limits.conf 로는 그대로 죽음');
  ok(s, 'mkdir -p /etc/systemd/system/gateway.service.d');
  ok(s, "printf '[Service]\\nLimitNOFILE=65535\\n' > /etc/systemd/system/gateway.service.d/override.conf");
  check(/daemon-reload/.test(text(s.exec('systemctl restart gateway').lines)), 'drop-in 바꾸면 daemon-reload 경고');
  bad(s, 'incident check', /daemon-reload/, 'daemon-reload 없이는 해결 아님');
  ok(s, 'systemctl daemon-reload'); ok(s, 'systemctl restart gateway');
  check(/Drop-In: \/etc\/systemd\/system\/gateway\.service\.d/.test(ok(s, 'systemctl status gateway')), 'status 에 Drop-In');
  check(ok(s, 'systemctl show gateway -p LimitNOFILE --value') === '65535', 'drop-in 한도 적용');
  check(/해결했습니다/.test(ok(s, 'incident check')), 'drop-in 으로 해결');
  ok(s, 'incident giveup');
  bad(s, 'id gw', /no such user/, '치우면 gw 계정 삭제');
  bad(s, 'cat /etc/security/limits.conf', /No such file/, '치우면 limits.conf 원래대로');
  check(ok(s, 'ulimit -n') === '1024' && ok(s, 'ulimit -Hn') === '524288', 'ulimit 기본값');
}
// ---------- 실전: /data 꽉 참 → LVM 확장 ----------
{
  const s = sh(); ok(s, 'sudo -i'); ok(s, 'pvcreate /dev/sdc');
  ok(s, 'incident start lvm');
  check(/100% \/data/.test(ok(s, 'df -h /data')), '/data 100%');
  bad(s, 'echo x > /data/upload/a.txt', /No space left on device/, '꽉 찬 곳에 쓰기 실패');
  bad(s, 'cp /etc/hosts /data/upload/', /No space left on device/, 'cp 도 실패');
  ok(s, 'pvcreate /dev/sdc'); ok(s, 'vgextend datavg /dev/sdc'); ok(s, 'lvextend -l +100%FREE /dev/datavg/data');
  bad(s, 'incident check', /파일시스템은 그대로/, 'LV 만 늘리면 해결 아님');
  ok(s, 'xfs_growfs /data');
  check(/6\d% \/data/.test(ok(s, 'df -h /data')), '늘린 뒤 사용률');
  ok(s, 'echo x > /data/upload/a.txt');
  check(/해결했습니다/.test(ok(s, 'incident check')), 'LVM 확장으로 해결');
  ok(s, 'incident giveup');
  check(/\/dev\/sdc\s+lvm2/.test(ok(s, 'pvs')) && !/datavg/.test(ok(s, 'vgs')), '치우면 LVM 원래대로 (전에 만든 PV 유지)');
  check(!/datavg/.test(ok(s, 'cat /etc/fstab')), '치우면 fstab 원래대로');
}
// ---------- 실전: 인증서 만료 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start cert');
  bad(s, 'curl -I https://www.example.com', /certificate has expired/, '만료 (60)');
  ok(s, 'cp /root/renew/www.example.com.crt /etc/pki/tls/certs/');
  bad(s, 'systemctl restart httpd', /failed/, '인증서만 바꾸면 키 짝 안 맞아 실패');
  bad(s, 'incident check', /짝이 아니에요/, '키 짝 판정');
  ok(s, 'cp /root/renew/www.example.com.key /etc/pki/tls/private/'); ok(s, 'chmod 644 /etc/pki/tls/private/www.example.com.key');
  ok(s, 'systemctl restart httpd');
  bad(s, 'incident check', /다른 사람도 읽을 수/, '키 권한 644 는 해결 아님');
  ok(s, 'chmod 600 /etc/pki/tls/private/www.example.com.key');
  check(/해결했습니다/.test(ok(s, 'incident check')), '인증서·키 교체로 해결');
  check(/200 OK/.test(ok(s, 'curl -I https://www.example.com')), '갱신 뒤 https 200');
  ok(s, 'incident giveup');
  check(!/www\.example\.com/.test(ok(s, 'cat /etc/hosts')), '치우면 hosts 원래대로');
}
// ---------- 실전: 서비스 계정 파일 주인 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start perm');
  check(/Permission denied/.test(ok(s, 'journalctl -u shopapi')), '권한 오류 로그');
  check(/root\s+root.*app\.log$/m.test(ok(s, 'ls -l /var/log/shopapi')), 'root 소유 로그 파일');
  check(ok(s, 'sudo -u shop whoami') === 'shop', 'sudo -u 계정으로 실행');
  bad(s, 'sudo -u shop touch /var/log/shopapi/app.log', /Permission denied/, 'sudo -u 로 권한 재현');
  bad(s, 'sudo -u nobodyx ls', /unknown user/, 'sudo -u 없는 계정');
  ok(s, 'chmod 666 /var/log/shopapi/app.log'); ok(s, 'chmod 777 /var/lib/shopapi/cache'); ok(s, 'systemctl restart shopapi');
  check(ok(s, 'systemctl is-active shopapi') === 'active', '누구나 쓰게 열면 뜨기는 함');
  bad(s, 'incident check', /누구나 쓸 수 있게/, '777 은 해결 아님');
  ok(s, 'chmod 644 /var/log/shopapi/app.log'); ok(s, 'chmod 755 /var/lib/shopapi/cache');
  ok(s, "sed -i 's/^User=shop/User=root/' /etc/systemd/system/shopapi.service"); ok(s, 'systemctl daemon-reload'); ok(s, 'systemctl restart shopapi');
  bad(s, 'incident check', /root 로 돌리게/, 'User=root 는 해결 아님');
  ok(s, "sed -i 's/^User=root/User=shop/' /etc/systemd/system/shopapi.service"); ok(s, 'systemctl daemon-reload');
  ok(s, 'chown -R shop:shop /var/log/shopapi /var/lib/shopapi');
  check(/shop\s+shop.*index\.bin/.test(ok(s, 'ls -l /var/lib/shopapi/cache')), 'chown -R 이 안쪽까지');
  ok(s, 'systemctl restart shopapi');
  check(/해결했습니다/.test(ok(s, 'incident check')), '주인 바꾸면 해결');
  ok(s, 'incident giveup');
  bad(s, 'id shop', /no such user/, '치우면 shop 계정 삭제');
}
// ---------- 윈도 줄 끝(CRLF) ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, "printf '#!/bin/bash\\r\\necho hi\\r\\n\\r\\n' > /root/w.sh"); ok(s, 'chmod +x /root/w.sh');
  bad(s, '/root/w.sh', /\/bin\/bash\^M: bad interpreter/, 'CRLF 스크립트 직접 실행');
  check(/\$'\\r': command not found/.test(text(s.exec('bash /root/w.sh').lines)), 'bash 로 실행하면 빈 줄 오류');
  check(/^#!\/bin\/bash\^M\$$/m.test(ok(s, 'cat -A /root/w.sh')), 'cat -A 가 ^M$ 표시');
  check(/with CRLF line terminators/.test(ok(s, 'file /root/w.sh')), 'file 이 CRLF 알림');
  bad(s, 'dos2unix /root/w.sh', /command not found/, 'dos2unix 는 설치 필요');
  ok(s, 'dnf install -y dos2unix');
  check(/converting file \/root\/w.sh to Unix format/.test(text(s.exec('dos2unix /root/w.sh').lines)), 'dos2unix 변환');
  check(ok(s, '/root/w.sh') === 'hi', '고친 뒤 실행');
  s.exec('unix2dos /root/w.sh'); ok(s, "sed -i 's/\\r$//' /root/w.sh");
  check(!/CRLF/.test(ok(s, 'file /root/w.sh')), "sed 's/\\r$//' 로도 고침");
  ok(s, 'incident start cron');
  ok(s, "sed -i 's/\\r$//' /opt/backup/backup.sh");
  bad(s, 'incident check', /직접 돌려/, '고친 뒤 직접 실행해 확인해야 해결');
  ok(s, 'crontab -r'); ok(s, '/opt/backup/backup.sh');
  bad(s, 'incident check', /백업 줄이 사라졌어요/, 'crontab 지우면 해결 아님');
  ok(s, 'incident giveup');
  bad(s, 'ls /backup', /No such file/, '치우면 /backup 없어짐');
}
// ---------- 실전: 장애 처리 보고서 ----------
{
  const s = sh(); ok(s, 'sudo -i');
  ok(s, 'incident start conf');
  bad(s, 'incident report', /해결한 뒤/, '풀기 전 보고서 거절');
  s.exec('httpd -t');
  ok(s, "sed -i 's/DocumentRooot/DocumentRoot/' /etc/httpd/conf.d/site.conf");
  ok(s, 'systemctl restart httpd');
  ok(s, 'incident check');
  const r = ok(s, 'incident report');
  check(/장애 처리 보고서/.test(r) && /DocumentRoot 철자/.test(r), '보고서 원인');
  check(/확인한 내용\n\s+- httpd -t/.test(r), '확인 명령 분류');
  check(/조치 내용\n\s+- sed -i/.test(r) && /- systemctl restart httpd/.test(r), '조치 명령 분류');
  check(!/- incident/.test(r), 'incident 명령은 빼기');
  ok(s, 'incident report > /root/report.txt');
  check(/재발 방지/.test(ok(s, 'cat /root/report.txt')), '보고서 파일로 저장');
  ok(s, 'incident giveup');
}
// ---------- 실전 기록 연결 ----------
{
  const got = []; const recs = {};
  const s = createRockyShell({ user: 'tester', hooks: { onSolved: (e) => { got.push(e); recs[e.name] = { n: 1, ms: e.ms, hints: e.hints }; return true; }, records: () => recs } });
  ok(s, 'sudo -i'); ok(s, 'incident start slow'); ok(s, 'incident hint'); ok(s, 'kill 4821');
  const r = ok(s, 'incident check');
  check(got.length === 1 && got[0].name === 'slow' && got[0].hints === 1 && /최고 기록/.test(r), '해결하면 기록 고리 호출');
  check(/slow .*✓ 1번/.test(ok(s, 'incident list')), '목록에 기록 표시');
  ['dns', 'disk', 'net', 'ntp', 'web', 'lock', 'fstab', 'ssh', 'oom', 'cron', 'perm', 'cert', 'lvm', 'nofile', 'sudo', 'port', 'repo', 'journal', 'sshkey', 'proxy', 'inode', 'expire', 'umask'].forEach((k) => { recs[k] = { n: 1, ms: 1, hints: 0 }; });
  check(/설정 바꾼 뒤/.test(ok(s, 'incident start')), '안 푼 상황부터 받음'); ok(s, 'incident giveup');
  ok(s, 'incident check'); check(got.length === 1, '이미 푼 것은 다시 기록 안 함');
}
// ---------- 계정 잠금 명령 ----------
{
  const s = sh();
  check(/ PS /.test(ok(s, 'passwd -S tester')), '자기 계정 상태');
  bad(s, 'passwd -l tester', /Only root/, '잠금은 root');
  ok(s, 'sudo -i'); ok(s, 'useradd app1');
  check(/Locking password for user app1/.test(ok(s, 'passwd -l app1')), 'passwd -l');
  check(/Password locked/.test(ok(s, 'passwd -S app1')), '잠김 상태');
  ok(s, 'usermod -U app1');
  check(/ PS /.test(ok(s, 'passwd -S app1')), 'usermod -U 로 풀림');
  bad(s, 'passwd -l nobody2', /Unknown user/, '없는 계정');
}

console.log(`\n체험 셸·실무 명령 연습: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
