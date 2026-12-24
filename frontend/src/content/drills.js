// 실무 명령 연습: 작업 하나를 명령 순서대로 치면서 외운다.
// shell: true 인 연습은 브라우저 체험 셸(src/lib/rocky)에서 실제로 실행되고, scripts/rocky-test.mjs 가 처음부터 끝까지 오류 없이 도는지 검사한다.
//
// { slug, title, desc, area, shell, related: { playbook?, learn: [], tools: [] },
//   steps: [{ cmd, desc, why?, blanks?: [가릴 부분], alt?: [같은 뜻의 다른 명령], input?: true(여러 줄 입력 중인 줄), out?: [셸 없이 보여 줄 결과] }] }
// blanks 는 cmd 안에 그대로 있어야 한다. 2단계(빈칸)에서 이 부분만 가린다.

export const DRILL_AREAS = ['network', 'package', 'disk', 'service', 'dev'];

const REPO_KEY = 'gpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-Rocky-9';

export const DRILLS = [
  {
    slug: 'network-bonding',
    date: '2026-12-22',
    title: '네트워크 본딩 (active-backup) 만들고 장애 시험',
    desc: 'NIC 두 개를 bond0 하나로 묶어 한쪽 선이 끊겨도 통신이 이어지게 합니다. nmcli로 만들고, 실제로 한쪽을 끊어 넘어가는지까지 확인합니다.',
    area: 'network',
    shell: true,
    related: { learn: ['linux-port-check-ss'], tools: ['subnet'] },
    steps: [
      { cmd: 'sudo -i', desc: '관리자(root)로 전환', why: '네트워크 설정은 root 권한이 필요합니다. 명령마다 sudo를 붙이는 대신 root 셸로 들어갑니다.' },
      { cmd: 'nmcli device status', desc: '묶을 NIC 확인', why: 'ens19, ens20이 disconnected로 비어 있어야 본딩에 쓸 수 있습니다. 이미 다른 연결이 쓰고 있으면 그 연결부터 지웁니다.', blanks: ['device status'] },
      {
        cmd: 'nmcli con add type bond con-name bond0 ifname bond0 bond.options "mode=active-backup,miimon=100"',
        desc: 'bond0 연결 만들기 (평소엔 한쪽만, 끊기면 다른 쪽)',
        why: 'active-backup은 NIC 하나만 쓰다가 끊기면 다른 NIC가 이어받습니다. 스위치 설정이 필요 없어 가장 흔히 씁니다. miimon=100은 0.1초마다 링크를 확인한다는 뜻입니다. 두 선을 함께 써서 대역폭을 늘리려면 스위치에 LACP를 설정하고 mode=802.3ad를 씁니다.',
        blanks: ['type bond', 'mode=active-backup', 'miimon=100'],
      },
      {
        cmd: 'nmcli con add type ethernet port-type bond con-name bond0-port1 ifname ens19 controller bond0',
        desc: '첫 번째 NIC(ens19)를 bond0에 넣기',
        why: 'RHEL 8 이전 문서의 slave-type bond ... master bond0 과 같은 뜻이고, Rocky 9에서는 둘 다 됩니다.',
        blanks: ['port-type bond', 'controller bond0'],
        alt: ['nmcli con add type ethernet slave-type bond con-name bond0-port1 ifname ens19 master bond0'],
      },
      {
        cmd: 'nmcli con add type ethernet port-type bond con-name bond0-port2 ifname ens20 controller bond0',
        desc: '두 번째 NIC(ens20)를 bond0에 넣기',
        blanks: ['ifname ens20', 'controller bond0'],
        alt: ['nmcli con add type ethernet slave-type bond con-name bond0-port2 ifname ens20 master bond0'],
      },
      {
        cmd: 'nmcli con mod bond0 ipv4.method manual ipv4.addresses 192.0.2.10/24 ipv4.gateway 192.0.2.1 ipv4.dns 192.0.2.53',
        desc: 'bond0에 고정 IP 주기',
        why: 'IP는 실제 NIC가 아니라 bond0에 줍니다. method를 manual로 바꿀 때는 addresses를 같은 명령에 넣어야 오류가 나지 않습니다.',
        blanks: ['ipv4.method manual', 'ipv4.addresses', 'ipv4.gateway'],
      },
      { cmd: 'nmcli con up bond0', desc: 'bond0 켜기', why: '바뀐 설정은 연결을 다시 올려야 적용됩니다.', blanks: ['up'] },
      { cmd: 'cat /proc/net/bonding/bond0', desc: '본딩 상태 확인', why: 'Bonding Mode, Currently Active Slave(지금 쓰는 NIC), 각 NIC의 MII Status: up 을 봅니다.', blanks: ['/proc/net/bonding'] },
      { cmd: 'ip -br a', desc: 'IP가 bond0에 붙었는지 한 줄씩 보기', why: '-br(brief)은 장치마다 한 줄로 줄여 보여 줍니다. ens19·ens20에는 IP가 없고 bond0에만 있어야 맞습니다.', blanks: ['-br'] },
      { cmd: 'nmcli device disconnect ens19', desc: '장애 시험: 지금 쓰는 NIC 끊기', why: '실제로는 케이블을 뽑거나 스위치 포트를 내려서 시험합니다. 운영 중이라면 점검 시간에 합니다.', blanks: ['device disconnect'] },
      { cmd: 'grep "Currently Active" /proc/net/bonding/bond0', desc: '다른 NIC로 넘어갔는지 확인', why: 'ens20으로 바뀌어 있으면 성공입니다. 이 사이에 다른 창에서 ping을 걸어 두면 끊김이 거의 없는 것도 볼 수 있습니다.', blanks: ['"Currently Active"'] },
      { cmd: 'nmcli device connect ens19', desc: '끊은 NIC 되살리기', blanks: ['device connect'] },
    ],
  },
  {
    slug: 'local-repo-iso',
    date: '2026-12-22',
    title: '설치 ISO로 로컬 저장소 만들기 (인터넷 없는 서버)',
    desc: '폐쇄망 서버에서 DVD ISO를 마운트하고 .repo 파일을 써서 dnf install 이 되게 합니다. 재부팅 후에도 유지되게 fstab까지 등록합니다.',
    area: 'package',
    shell: true,
    related: { learn: [], tools: [] },
    steps: [
      { cmd: 'sudo -i', desc: '관리자(root)로 전환' },
      { cmd: 'mkdir -p /mnt/iso', desc: 'ISO를 연결할 빈 폴더 만들기', blanks: ['-p'] },
      {
        cmd: 'mount -o loop,ro /root/Rocky-9.6-x86_64-dvd.iso /mnt/iso',
        desc: 'ISO 파일을 폴더에 연결',
        why: 'loop는 파일을 디스크처럼 다루는 옵션, ro는 읽기 전용입니다. 실제 DVD 드라이브라면 mount /dev/sr0 /mnt/iso 로 씁니다.',
        blanks: ['-o loop,ro', '/mnt/iso'],
        alt: ['mount -o ro,loop /root/Rocky-9.6-x86_64-dvd.iso /mnt/iso'],
      },
      { cmd: 'ls /mnt/iso', desc: '안에 BaseOS와 AppStream이 있는지 확인', why: 'Rocky·RHEL 9 DVD는 저장소가 BaseOS(기본 OS)와 AppStream(응용 프로그램) 두 개로 나뉘어 있습니다. 그래서 .repo에도 두 개를 적습니다.' },
      {
        cmd: 'cat > /etc/yum.repos.d/local.repo <<EOF',
        desc: '저장소 파일 쓰기 시작 (EOF 줄이 나올 때까지 입력)',
        why: '<<EOF 는 여러 줄을 한 번에 넣는 방법(here document)입니다. vi로 써도 결과는 같습니다.',
        blanks: ['/etc/yum.repos.d', '<<EOF'],
        alt: ["cat > /etc/yum.repos.d/local.repo <<'EOF'", 'cat <<EOF > /etc/yum.repos.d/local.repo'],
      },
      { cmd: '[local-baseos]', desc: '저장소 ID (대괄호 안, 공백 없이)', input: true },
      { cmd: 'name=Local BaseOS', desc: '보기 좋은 이름', input: true, blanks: ['name='] },
      { cmd: 'baseurl=file:///mnt/iso/BaseOS', desc: 'ISO 안의 BaseOS 경로 (file:// 다음에 /가 하나 더)', input: true, blanks: ['file:///mnt/iso/BaseOS'], why: 'file:// 뒤에 절대 경로 /mnt/... 가 붙어서 슬래시가 세 개가 됩니다. 두 개만 쓰면 저장소를 못 찾습니다.' },
      { cmd: 'enabled=1', desc: '이 저장소 켜기', input: true },
      { cmd: 'gpgcheck=1', desc: '패키지 서명 검사 켜기', input: true, blanks: ['gpgcheck'] },
      { cmd: REPO_KEY, desc: '서명 검사에 쓸 Rocky 공개키', input: true, blanks: ['RPM-GPG-KEY-Rocky-9'] },
      { cmd: '[local-appstream]', desc: '두 번째 저장소 ID', input: true },
      { cmd: 'name=Local AppStream', desc: '이름', input: true },
      { cmd: 'baseurl=file:///mnt/iso/AppStream', desc: 'ISO 안의 AppStream 경로', input: true, blanks: ['AppStream'] },
      { cmd: 'enabled=1', desc: '켜기', input: true },
      { cmd: 'gpgcheck=1', desc: '서명 검사', input: true },
      { cmd: REPO_KEY, desc: '공개키', input: true },
      { cmd: 'EOF', desc: '입력 끝 (시작할 때 쓴 단어와 똑같이)', input: true },
      { cmd: 'dnf config-manager --set-disabled baseos appstream extras', desc: '인터넷 저장소 끄기', why: '폐쇄망에서 인터넷 저장소가 켜져 있으면 dnf가 접속을 기다리다 오류를 냅니다.', blanks: ['--set-disabled'] },
      { cmd: 'dnf clean all', desc: '예전 저장소 정보 지우기', blanks: ['clean all'] },
      { cmd: 'dnf repolist', desc: 'local-baseos, local-appstream만 보이는지 확인', blanks: ['repolist'] },
      { cmd: 'dnf install -y httpd', desc: '로컬 저장소로 설치 시험' },
      {
        cmd: 'echo "/root/Rocky-9.6-x86_64-dvd.iso /mnt/iso iso9660 loop,ro 0 0" >> /etc/fstab',
        desc: '재부팅 후에도 자동으로 연결되게 등록',
        why: '>> 는 파일 끝에 덧붙입니다. > 하나만 쓰면 fstab 전체가 이 한 줄로 바뀌어 부팅이 안 될 수 있습니다.',
        blanks: ['iso9660', '>>'],
      },
      { cmd: 'umount /mnt/iso', desc: 'fstab 시험을 위해 잠시 해제' },
      { cmd: 'mount -a', desc: 'fstab 대로 다시 연결 (오류가 없어야 함)', why: 'fstab에 오타가 있으면 재부팅 때 응급 모드로 빠집니다. 고친 뒤에는 꼭 mount -a 로 미리 확인합니다.', blanks: ['-a'] },
    ],
  },
  {
    slug: 'offline-rpm-repo',
    date: '2026-12-22',
    title: '받은 RPM으로 나만의 저장소 만들기 (createrepo_c)',
    desc: '인터넷 되는 서버에서 패키지를 의존성까지 받아 두고, createrepo_c로 저장소 정보를 만들어 폐쇄망 서버에서 dnf로 설치합니다.',
    area: 'package',
    shell: true,
    related: { learn: [], tools: [] },
    steps: [
      { cmd: 'sudo -i', desc: '관리자(root)로 전환' },
      { cmd: 'dnf install -y createrepo_c', desc: '저장소 만드는 도구 설치', blanks: ['createrepo_c'] },
      { cmd: 'mkdir -p /srv/repo', desc: 'RPM을 모을 폴더' },
      {
        cmd: 'dnf download --resolve --destdir=/srv/repo httpd',
        desc: 'httpd와 필요한 패키지를 함께 내려받기',
        why: '--resolve 가 없으면 httpd 하나만 받아서, 폐쇄망에서 설치할 때 의존성이 없다고 실패합니다.',
        blanks: ['--resolve', '--destdir='],
      },
      { cmd: 'createrepo_c /srv/repo', desc: '폴더의 RPM으로 저장소 정보(repodata) 만들기', why: 'dnf는 RPM 파일을 직접 보는 게 아니라 repodata의 목록을 읽습니다. RPM을 넣기만 하고 이 명령을 빼먹으면 저장소가 비어 보입니다.', blanks: ['createrepo_c'] },
      { cmd: 'ls /srv/repo/repodata', desc: 'repomd.xml이 생겼는지 확인' },
      { cmd: 'cat > /etc/yum.repos.d/myrepo.repo <<EOF', desc: '저장소 파일 쓰기 시작', blanks: ['<<EOF'], alt: ["cat > /etc/yum.repos.d/myrepo.repo <<'EOF'", 'cat <<EOF > /etc/yum.repos.d/myrepo.repo'] },
      { cmd: '[myrepo]', desc: '저장소 ID', input: true },
      { cmd: 'name=My Offline Repo', desc: '이름', input: true },
      { cmd: 'baseurl=file:///srv/repo', desc: '저장소 폴더 경로', input: true, blanks: ['file:///srv/repo'] },
      { cmd: 'enabled=1', desc: '켜기', input: true },
      { cmd: 'gpgcheck=0', desc: '서명 검사 끄기', input: true, why: '내려받은 공식 패키지만 넣었다면 gpgcheck=1 과 gpgkey를 쓰는 편이 안전합니다. 직접 빌드한 서명 없는 RPM을 넣을 때만 0으로 둡니다.' },
      { cmd: 'EOF', desc: '입력 끝', input: true },
      { cmd: 'dnf --disablerepo="*" --enablerepo=myrepo repolist', desc: '이 저장소만 켜고 목록 보기', why: '다른 저장소를 모두 끄고 확인해야 정말 이 저장소만으로 되는지 알 수 있습니다.', blanks: ['--disablerepo="*"', '--enablerepo=myrepo'] },
      { cmd: 'dnf --disablerepo="*" --enablerepo=myrepo install -y httpd', desc: '이 저장소만으로 설치 시험' },
      { cmd: 'createrepo_c --update /srv/repo', desc: '나중에 RPM을 더 넣었을 때 목록 갱신', blanks: ['--update'] },
    ],
  },
  {
    slug: 'swap-file',
    date: '2026-12-22',
    title: '스왑 파일 추가하고 재부팅 후에도 유지하기',
    desc: '메모리가 모자란 작은 서버에 2GB 스왑 파일을 만들어 켜고, fstab에 등록해 재부팅 후에도 쓰게 합니다.',
    area: 'disk',
    shell: true,
    related: { learn: ['raspberry-pi-server-health', 'disk-full-troubleshooting'], tools: [] },
    steps: [
      { cmd: 'sudo -i', desc: '관리자(root)로 전환' },
      { cmd: 'free -h', desc: '지금 메모리와 스왑 크기 보기' },
      { cmd: 'dd if=/dev/zero of=/swapfile bs=1M count=2048', desc: '2GB짜리 빈 파일 만들기 (1MB × 2048)', why: 'XFS에서는 dd로 실제 공간을 채운 파일을 쓰는 것이 가장 안전합니다. of= 경로를 잘못 쓰면 그 파일을 덮어쓰니 두 번 확인합니다.', blanks: ['if=/dev/zero', 'bs=1M', 'count=2048'] },
      { cmd: 'chmod 600 /swapfile', desc: 'root만 읽고 쓰게 권한 바꾸기', why: '스왑에는 메모리 내용(비밀번호 등)이 그대로 쓰일 수 있어서 다른 사용자가 읽으면 안 됩니다.', blanks: ['600'] },
      { cmd: 'mkswap /swapfile', desc: '스왑 형식으로 만들기', blanks: ['mkswap'] },
      { cmd: 'swapon /swapfile', desc: '스왑 켜기', blanks: ['swapon'] },
      { cmd: 'swapon --show', desc: '켜진 스왑 목록 확인', blanks: ['--show'] },
      { cmd: 'free -h', desc: 'Swap 합계가 늘었는지 확인' },
      { cmd: 'echo "/swapfile none swap defaults 0 0" >> /etc/fstab', desc: '재부팅 후에도 켜지게 등록', blanks: ['none swap', '>>'] },
      { cmd: 'swapoff /swapfile', desc: 'fstab 시험을 위해 잠시 끄기' },
      { cmd: 'swapon -a', desc: 'fstab 대로 다시 켜기 (오류가 없어야 함)', blanks: ['-a'] },
    ],
  },
  {
    slug: 'static-ip-nmcli',
    date: '2026-12-22',
    title: 'nmcli로 고정 IP 바꾸기',
    desc: 'DHCP나 예전 주소를 쓰던 NIC에 고정 IP, 게이트웨이, DNS를 nmcli 한 줄로 넣고 적용합니다. 원격에서 바꿀 때 조심할 점도 함께 봅니다.',
    area: 'network',
    shell: true,
    related: { playbook: 'new-server-setup', learn: [], tools: ['subnet'] },
    steps: [
      { cmd: 'sudo -i', desc: '관리자(root)로 전환' },
      { cmd: 'nmcli con show', desc: '연결 이름 확인 (장치 이름과 다를 수 있음)', why: 'nmcli con mod 에는 장치(ens18)가 아니라 연결 이름(NAME 열)을 씁니다. 클라우드 이미지는 "System eth0" 같은 이름이 흔합니다.', blanks: ['con show'] },
      {
        cmd: 'nmcli con mod ens18 ipv4.method manual ipv4.addresses 192.0.2.50/24 ipv4.gateway 192.0.2.1 ipv4.dns "192.0.2.53 192.0.2.54"',
        desc: '고정 IP·게이트웨이·DNS 넣기',
        why: 'DNS 두 개는 따옴표로 묶거나 쉼표로 이어 씁니다. 이 명령만으로는 아직 적용되지 않습니다.',
        blanks: ['ipv4.method manual', 'ipv4.addresses', 'ipv4.gateway', 'ipv4.dns'],
      },
      { cmd: 'nmcli con up ens18', desc: '적용', why: 'SSH로 접속해서 바꾸는 중이라면 IP가 바뀌는 순간 접속이 끊깁니다. 콘솔에서 하거나, 새 주소로 다시 접속할 준비를 해 둡니다.' },
      { cmd: 'ip -br a show ens18', desc: '새 주소 확인', blanks: ['-br'] },
      { cmd: 'ip route', desc: '기본 게이트웨이 확인', why: 'default via 다음이 방금 넣은 게이트웨이여야 바깥으로 나갈 수 있습니다.' },
    ],
  },
  {
    slug: 'web-server-firewall',
    date: '2026-12-22',
    title: '웹 서버 올리고 방화벽 열어 접속 확인',
    desc: 'httpd를 설치해 켜고, 부팅 때 자동 시작, 방화벽 허용, 첫 페이지 작성, 접속 확인까지 한 번에 합니다. 서버 실기 문제의 기본 흐름입니다.',
    area: 'service',
    shell: true,
    related: { playbook: 'nginx-config-change', learn: ['linux-firewall-basics', 'linux-port-check-ss'], tools: ['ports', 'http'] },
    steps: [
      { cmd: 'sudo -i', desc: '관리자(root)로 전환' },
      { cmd: 'dnf install -y httpd', desc: '웹 서버 설치', blanks: ['-y'] },
      { cmd: 'systemctl enable --now httpd', desc: '지금 켜고 부팅 때도 자동 시작', why: 'enable 만 하면 다음 부팅부터, start 만 하면 지금만 켜집니다. --now 는 둘을 한 번에 합니다.', blanks: ['enable --now'] },
      { cmd: 'firewall-cmd --permanent --add-service=http', desc: '방화벽에 http 영구 허용', why: '--permanent 는 설정 파일에만 쓰고, 지금 돌고 있는 방화벽에는 아직 반영되지 않습니다.', blanks: ['--permanent', '--add-service=http'] },
      { cmd: 'firewall-cmd --reload', desc: '영구 설정을 지금 방화벽에 반영', blanks: ['--reload'] },
      { cmd: 'firewall-cmd --list-services', desc: 'http가 들어갔는지 확인' },
      { cmd: 'echo "hello from web01" > /var/www/html/index.html', desc: '첫 페이지 만들기', why: 'httpd 기본 문서 폴더는 /var/www/html 입니다. 다른 폴더를 쓰면 SELinux 표시(httpd_sys_content_t)도 맞춰야 403이 나지 않습니다.', blanks: ['/var/www/html'] },
      { cmd: 'curl localhost', desc: '서버 안에서 접속 확인' },
      { cmd: 'ss -tlnp | grep :80', desc: '80번 포트를 httpd가 듣고 있는지 확인', blanks: ['-tlnp'] },
    ],
  },
  {
    slug: 'lvm-add-extend',
    date: '2026-12-23',
    title: 'LVM으로 새 디스크 붙이고, 공간 모자라면 늘리기',
    desc: '새 디스크를 PV → VG → LV로 만들어 /data에 붙이고, 나중에 디스크를 하나 더 넣어 서비스를 멈추지 않고 용량을 늘립니다. 리눅스마스터 실기와 실무에서 가장 자주 나오는 작업입니다.',
    area: 'disk',
    shell: true,
    related: { learn: ['disk-full-troubleshooting'], tools: [] },
    steps: [
      { cmd: 'sudo -i', desc: '관리자(root)로 전환' },
      { cmd: 'lsblk', desc: '새 디스크 확인 (sdb 20G, sdc 10G)', why: '디스크 이름을 틀리면 OS 디스크를 지울 수 있습니다. 크기와 마운트 여부로 새 디스크가 맞는지 꼭 봅니다.' },
      { cmd: 'pvcreate /dev/sdb', desc: '디스크를 LVM용(PV)으로 준비', blanks: ['pvcreate'] },
      { cmd: 'vgcreate datavg /dev/sdb', desc: 'PV를 묶어 볼륨 그룹(VG) 만들기', why: 'VG는 여러 디스크를 하나의 큰 저장 공간으로 합친 것입니다. 나중에 디스크를 더 넣어 키울 수 있습니다.', blanks: ['vgcreate', 'datavg'] },
      { cmd: 'lvcreate -n datalv -L 10G datavg', desc: 'VG에서 10G짜리 논리 볼륨(LV) 떼어 내기', why: '-n 은 이름, -L 은 크기입니다. 남은 공간을 다 쓰려면 -l 100%FREE 를 씁니다. 처음부터 다 쓰지 않고 여유를 남겨 두면 나중에 늘리기 쉽습니다.', blanks: ['-n datalv', '-L 10G'] },
      { cmd: 'mkfs.xfs /dev/datavg/datalv', desc: 'LV에 XFS 파일시스템 만들기', why: 'Rocky·RHEL 기본 파일시스템은 XFS입니다. XFS는 늘릴 수는 있지만 줄일 수는 없다는 점을 기억해 둡니다.', blanks: ['mkfs.xfs'] },
      { cmd: 'mkdir /data', desc: '붙일 폴더 만들기' },
      { cmd: 'mount /dev/datavg/datalv /data', desc: '/data에 붙이기' },
      { cmd: 'df -h /data', desc: '10G로 붙었는지 확인', blanks: ['-h'] },
      { cmd: 'echo "/dev/datavg/datalv /data xfs defaults 0 0" >> /etc/fstab', desc: '재부팅 후에도 붙게 등록', why: 'LV 경로(/dev/VG/LV)는 바뀌지 않아서 fstab에 그대로 써도 됩니다. 일반 디스크(/dev/sdb1)는 순서가 바뀔 수 있어 blkid로 본 UUID=... 를 씁니다.', blanks: ['xfs defaults 0 0'] },
      { cmd: 'umount /data', desc: 'fstab 시험을 위해 잠시 해제' },
      { cmd: 'mount -a', desc: 'fstab 대로 다시 붙이기 (오류가 없어야 함)', blanks: ['-a'] },
      { cmd: 'vgextend datavg /dev/sdc', desc: '공간이 모자라면: 새 디스크를 VG에 추가', why: 'vgextend는 아직 PV가 아닌 디스크를 알아서 PV로 만들어 넣습니다.', blanks: ['vgextend'] },
      { cmd: 'lvextend -r -L +5G /dev/datavg/datalv', desc: 'LV를 5G 늘리고 파일시스템도 함께 늘리기', why: '-r 을 빼면 LV만 커지고 df는 그대로입니다. 그때는 xfs_growfs /data 를 따로 칩니다. +5G 의 + 를 빼면 "5G로 맞추기"가 되어 줄이려다 실패합니다.', blanks: ['-r', '-L +5G'] },
      { cmd: 'df -h /data', desc: '15G가 됐는지 확인 (마운트한 채로 늘어남)' },
    ],
  },
  {
    slug: 'nfs-share',
    date: '2026-12-23',
    title: 'NFS로 폴더 공유하고 다른 서버에서 붙이기',
    desc: '한 서버의 폴더를 네트워크로 공유하고, 다른 서버에서 내 디스크처럼 붙여 씁니다. 연습에서는 같은 서버가 서버와 클라이언트 역할을 함께 합니다.',
    area: 'service',
    shell: true,
    related: { learn: ['linux-firewall-basics'], tools: ['ports'] },
    steps: [
      { cmd: 'sudo -i', desc: '관리자(root)로 전환' },
      { cmd: 'dnf install -y nfs-utils', desc: 'NFS 패키지 설치 (서버·클라이언트 둘 다 필요)', blanks: ['nfs-utils'] },
      { cmd: 'mkdir -p /srv/share', desc: '공유할 폴더 만들기' },
      { cmd: 'echo "hello nfs" > /srv/share/hello.txt', desc: '확인용 파일 하나 넣기' },
      {
        cmd: 'echo "/srv/share 192.0.2.0/24(rw,sync)" >> /etc/exports',
        desc: '공유 목록에 등록: 어느 폴더를, 어느 대역에, 어떤 권한으로',
        why: '대역과 괄호 사이에 공백을 넣으면 안 됩니다. "192.0.2.0/24 (rw)" 처럼 쓰면 그 대역은 기본값(ro)이 되고, (rw)는 모든 호스트에 열립니다. 옵션을 안 쓰면 읽기 전용(ro)이 기본입니다.',
        blanks: ['/etc/exports', '(rw,sync)'],
      },
      { cmd: 'systemctl enable --now nfs-server', desc: 'NFS 서버 켜기', blanks: ['nfs-server'] },
      { cmd: 'exportfs -rav', desc: '공유 목록 다시 읽기', why: '/etc/exports를 고친 뒤에는 꼭 exportfs -r 을 해야 반영됩니다. -a 모두, -v 자세히.', blanks: ['-rav'] },
      { cmd: 'firewall-cmd --permanent --add-service=nfs --add-service=rpc-bind --add-service=mountd', desc: '방화벽 열기', why: 'NFSv4만 쓰면 nfs 하나로 충분하지만, 클라이언트에서 showmount 를 쓰려면 rpc-bind와 mountd도 열어야 합니다.', blanks: ['--add-service=nfs', '--add-service=rpc-bind', '--add-service=mountd'] },
      { cmd: 'firewall-cmd --reload', desc: '방화벽 반영' },
      { cmd: 'showmount -e localhost', desc: '공유 목록 확인 (클라이언트에서는 서버 IP를 씀)', blanks: ['-e'] },
      { cmd: 'mkdir -p /mnt/nfs', desc: '클라이언트: 붙일 폴더 만들기' },
      { cmd: 'mount -t nfs localhost:/srv/share /mnt/nfs', desc: '클라이언트: 공유 폴더 붙이기', why: '실제로는 localhost 자리에 서버 IP를 씁니다. 서버:경로 사이의 콜론(:)을 빼먹기 쉽습니다.', blanks: ['-t nfs', 'localhost:/srv/share'] },
      { cmd: 'cat /mnt/nfs/hello.txt', desc: '서버 파일이 보이는지 확인' },
      { cmd: 'df -h /mnt/nfs', desc: '네트워크 디스크로 붙었는지 확인' },
      { cmd: 'echo "localhost:/srv/share /mnt/nfs nfs defaults,_netdev 0 0" >> /etc/fstab', desc: '재부팅 후에도 붙게 등록', why: '_netdev 는 "네트워크가 올라온 뒤에 마운트"라는 뜻입니다. 빼먹으면 부팅 중 네트워크보다 먼저 마운트를 시도해 부팅이 늦어지거나 멈출 수 있습니다.', blanks: ['nfs', '_netdev'] },
    ],
  },
  {
    slug: 'git-first-push',
    date: '2026-12-22',
    title: 'Git 로컬 저장소 만들고 원격에 처음 올리기',
    desc: '프로젝트 폴더를 git 저장소로 만들고 첫 커밋을 한 뒤, GitHub 같은 원격 저장소에 올리기까지의 순서입니다.',
    area: 'dev',
    shell: false,
    related: { learn: ['jenkins-nginx-safe-deploy'], tools: [] },
    steps: [
      { cmd: 'mkdir myapp && cd myapp', desc: '프로젝트 폴더 만들고 들어가기', out: [] },
      { cmd: 'git init', desc: '이 폴더를 git 저장소로 만들기', why: '.git 폴더가 생기고, 여기에 모든 기록이 저장됩니다.', out: ['Initialized empty Git repository in /home/dev/myapp/.git/'] },
      { cmd: 'git config user.name "dev"', desc: '커밋에 남길 이름 (이 저장소만)', why: '--global 을 붙이면 이 컴퓨터의 모든 저장소에 적용됩니다.', blanks: ['user.name'], out: [] },
      { cmd: 'git config user.email "dev@example.com"', desc: '커밋에 남길 이메일', blanks: ['user.email'], out: [] },
      { cmd: 'echo "# myapp" > README.md', desc: '첫 파일 만들기', out: [] },
      { cmd: 'git status', desc: '아직 추적하지 않는 파일 보기', out: ['On branch master', '', 'No commits yet', '', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)', '\tREADME.md'] },
      { cmd: 'git add README.md', desc: '커밋할 목록(스테이지)에 올리기', why: 'git add . 은 폴더 안 바뀐 파일을 모두 올립니다. 비밀번호가 든 파일이 섞이지 않게 .gitignore 를 먼저 만들어 두는 습관이 좋습니다.', blanks: ['add'], out: [] },
      { cmd: 'git commit -m "first commit"', desc: '첫 커밋', blanks: ['-m'], out: ['[master (root-commit) 3f2a1c9] first commit', ' 1 file changed, 1 insertion(+)', ' create mode 100644 README.md'] },
      { cmd: 'git branch -M main', desc: '기본 브랜치 이름을 main으로', why: '예전 git은 master로 시작합니다. GitHub 기본값(main)에 맞춰 바꿉니다.', blanks: ['-M'], out: [] },
      { cmd: 'git remote add origin git@github.com:example/myapp.git', desc: '원격 저장소 주소 등록 (이름은 보통 origin)', blanks: ['remote add origin'], out: [] },
      { cmd: 'git push -u origin main', desc: '처음 올리기', why: '-u 는 이 브랜치의 기본 원격을 기억시켜서, 다음부터는 git push 만 쳐도 됩니다.', blanks: ['-u'], out: ['Enumerating objects: 3, done.', 'Writing objects: 100% (3/3), 222 bytes | 222.00 KiB/s, done.', 'To github.com:example/myapp.git', ' * [new branch]      main -> main', "branch 'main' set up to track 'origin/main'."] },
      { cmd: 'git log --oneline', desc: '기록 한 줄씩 보기', blanks: ['--oneline'], out: ['3f2a1c9 (HEAD -> main, origin/main) first commit'] },
    ],
  },
];

export const findDrill = (slug) => DRILLS.find((d) => d.slug === slug);

/** 비교용으로 공백과 따옴표 종류를 맞춘다 */
export const normalizeCmd = (s) => (s || '').trim().replace(/\s+/g, ' ').replace(/'/g, '"');

export const matches = (step, typed) => [step.cmd, ...(step.alt || [])].some((c) => normalizeCmd(c) === normalizeCmd(typed));

/** 2단계: blanks 부분을 같은 길이의 밑줄로 가린다 */
export const maskCmd = (step) => {
  let s = step.cmd;
  (step.blanks || []).forEach((b) => { s = s.split(b).join('_'.repeat(b.length)); });
  return s;
};

/** 처음 다른 글자의 위치 (같으면 -1) */
export const firstDiff = (target, typed) => {
  const a = normalizeCmd(target); const b = normalizeCmd(typed);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return i;
  return -1;
};
