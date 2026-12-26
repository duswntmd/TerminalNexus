// 현장 절차서: 서버 유지보수 현장에서 실제로 한 작업(HPE 서버·스토리지, VMware, 폐쇄망 패치, 보안 점검, 홈랩)을
// 일반화해 정리한 것. 고객사 이름·실제 IP·계정은 넣지 않고 192.0.2.x, example.com 같은 예시만 쓴다.
// 형식은 playbooks.js 와 같고 source: 'field' 로 표시한다.

const F = { source: 'field', date: '2026-12-24' };

export const FIELD_PLAYBOOKS = [
  {
    ...F,
    slug: 'offline-kernel-patch',
    title: '폐쇄망 서버 커널 보안 패치: RPM 반입부터 재부팅, 이전 커널로 되돌리기까지',
    desc: '인터넷이 안 되는 RHEL·Rocky 서버에 취약점 조치용 커널을 넣는 절차입니다. 받은 RPM이 맞는지, 의존성이 빠졌는지 미리 확인하고, 문제가 생기면 이전 커널로 바로 부팅합니다.',
    area: 'security',
    minutes: 60,
    risk: 'mid',
    env: 'RHEL·Rocky 8/9 (폐쇄망, 로컬 저장소 또는 RPM 묶음)',
    when: [
      '보안 점검에서 커널 CVE 조치 요청을 받았을 때',
      '고객이 커널 RPM 묶음을 USB나 파일로 넘겨줬을 때',
    ],
    before: [
      { text: '지금 버전과 설치된 커널 목록을 적어 둡니다. 되돌릴 때 이 이름이 필요합니다.', code: 'cat /etc/redhat-release\nuname -r\nrpm -q kernel kernel-core' },
      { text: '/boot 여유 공간을 봅니다. 커널 하나에 100MB 이상 쓰고, 꽉 차면 설치 중간에 실패합니다.', code: 'df -h /boot\ngrep installonly_limit /etc/dnf/dnf.conf' },
      { text: '받은 커널이 OS 마이너 버전과 맞는지 파일 이름의 el8_10, el9_6 같은 부분을 확인합니다. 8.6 서버에 el8_10 커널을 넣으면 linux-firmware 같은 의존성을 같이 올려야 합니다.' },
      { text: '서버 콘솔(iLO·iDRAC·VM 콘솔)로 들어갈 수 있는지 확인합니다. 새 커널로 부팅이 안 되면 GRUB 메뉴에서 이전 커널을 골라야 합니다.' },
    ],
    steps: [
      {
        title: 'RPM이 온전한지와 서명 확인',
        why: '옮기는 중에 깨진 파일이나 다른 배포판 파일이 섞이면 설치 뒤에야 알게 됩니다. 받은 해시값이 있으면 비교하고, 레드햇·Rocky 서명 키로 서명을 확인합니다.',
        code: 'cd /root/kernel_pkg\nsha256sum *.rpm\nrpm --import /etc/pki/rpm-gpg/RPM-GPG-KEY-redhat-release   # Rocky는 RPM-GPG-KEY-Rocky-9\nrpm -K *.rpm',
        expect: '모든 파일이 digests signatures OK',
      },
      {
        title: '설치하지 않고 의존성만 확인',
        why: '--assumeno는 설치 계획만 보여주고 멈춥니다. 여기서 "nothing provides ..." 가 나오면 빠진 RPM을 더 받아 와야 합니다. 이 단계를 건너뛰면 일부만 깔린 상태가 됩니다.',
        code: "dnf install --assumeno --disablerepo='*' ./kernel*.rpm\n# 무엇이 필요한지 직접 보기\nrpm -qpR kernel-core-*.rpm | sort -u | head -30",
        expect: '설치 예정 목록만 나오고 Operation aborted 로 끝남 (오류 없음)',
      },
      {
        title: '빠진 의존성 채우기 (필요할 때만)',
        why: '마이너 버전이 다른 커널은 linux-firmware, dracut 같은 패키지도 새 버전을 요구합니다. 같은 버전 설치 ISO가 있으면 거기서 가져오는 게 가장 빠릅니다.',
        code: 'mount -o loop,ro rhel-8.10-x86_64-dvd.iso /mnt\ncp /mnt/BaseOS/Packages/linux-firmware-*.rpm /root/kernel_pkg/\numount /mnt',
      },
      {
        title: '설치',
        why: "인터넷 저장소나 엉뚱한 외부 저장소(예: PostgreSQL 저장소)가 켜져 있으면 접속 오류로 멈춥니다. --disablerepo='*' 로 지금 폴더의 파일만 씁니다. kernel은 기존 것을 지우지 않고 나란히 설치됩니다.",
        code: "dnf install --disablerepo='*' ./*.rpm",
        expect: 'Complete!',
      },
      {
        title: '기본 부팅 커널 확인 후 재부팅',
        why: '설치가 끝나도 기본 부팅 항목이 바뀌지 않았으면 재부팅해도 옛 커널로 올라옵니다.',
        code: 'grubby --default-kernel\nreboot',
        expect: '새로 넣은 버전의 /boot/vmlinuz-... 경로',
      },
    ],
    verify: [
      { text: '새 커널로 올라왔는지 봅니다.', code: 'uname -r' },
      { text: '조치 대상 CVE가 들어 있는지 변경 이력에서 찾습니다 (CVE 번호는 받은 요청서 기준).', code: "rpm -q --changelog kernel-core-$(uname -r) | grep -m3 CVE-" },
      { text: '서비스와 드라이버(HBA, 백신, 백업 에이전트)가 정상인지 봅니다.', code: 'systemctl --failed\nlsmod | head -20' },
    ],
    rollback: [
      { text: '부팅이 안 되면 콘솔의 GRUB 메뉴에서 이전 커널을 골라 들어온 뒤, 기본값을 이전 커널로 돌립니다.', code: 'rpm -q kernel-core\ngrubby --set-default /boot/vmlinuz-<이전 버전>\ngrubby --default-kernel\nreboot' },
      { text: '새 커널을 지울 때는 지금 쓰는 커널이 아닌지 확인한 뒤 지웁니다.', code: 'uname -r\ndnf remove kernel-core-<새 버전>' },
    ],
    pitfalls: [
      '오래된 커널은 installonly_limit(기본 3)를 넘을 때 자동으로 지워집니다. 점검표에 "이전 커널 삭제"가 있으면 dnf remove --oldinstallonly 로 정리하되, 바로 이전 하나는 되돌릴 때를 위해 남겨 둡니다.',
      'subscription-manager release 로 마이너 버전이 고정돼 있으면 온라인 저장소에서도 새 커널이 안 보입니다.',
      'Secure Boot가 켜진 서버에서 서명이 다른 커널을 넣으면 "bad shim signature" 로 부팅이 멈춥니다. mokutil --sb-state 로 미리 확인합니다.',
      'RHEL과 Rocky 커널은 서명 키가 다릅니다. 고객이 준 파일이 서버 배포판과 같은지 파일 이름과 rpm -qpi 의 Vendor로 확인합니다.',
    ],
    related: { learn: [], tools: [] },
  },

  {
    ...F,
    slug: 'offline-rpm-dependencies',
    title: '폐쇄망에 패키지 넣기: 의존성까지 한 번에 받아 옮기고 설치하기',
    desc: 'Java 8처럼 로컬 저장소(설치 ISO)에 없는 패키지를 폐쇄망 서버에 넣는 방법입니다. 같은 버전 PC에서 의존성까지 받아 옮기고, 빠진 것 없이 설치됐는지 확인합니다.',
    area: 'server',
    minutes: 40,
    risk: 'low',
    env: 'RHEL·Rocky 8/9/10, 인터넷 되는 같은 버전 VM 한 대',
    when: [
      '폐쇄망 서버에 ISO에 없는 패키지(java-1.8.0-openjdk, php 새 버전 등)를 설치해야 할 때',
      'rpm -ivh 로 깔다가 "Failed dependencies" 가 줄줄이 나올 때',
    ],
    before: [
      { text: '대상 서버의 OS와 마이너 버전을 정확히 적습니다. 받는 쪽 PC도 같은 버전이어야 의존성이 맞습니다.', code: 'cat /etc/os-release | head -2\nuname -m' },
      { text: '로컬 저장소에 이미 있는지 먼저 찾습니다. 있으면 그냥 dnf install 로 끝납니다.', code: "dnf list --available 'java*'\ndnf provides '*/bin/java'" },
    ],
    steps: [
      {
        title: '인터넷 되는 같은 버전 VM에서 의존성까지 받기',
        why: '--resolve 는 받는 PC에 아직 없는 의존성만 같이 받습니다. 최소 설치 상태의 깨끗한 VM에서 받아야 대상 서버에 필요한 것이 빠지지 않습니다.',
        code: 'mkdir -p /root/pkgs && cd /root/pkgs\ndnf download --resolve --destdir=/root/pkgs java-1.8.0-openjdk java-1.8.0-openjdk-devel\nls | wc -l',
      },
      {
        title: '묶고 해시 만들기',
        why: 'USB나 파일 전송 중 깨지는 일이 꽤 있습니다. 해시를 같이 옮겨 도착한 쪽에서 비교합니다.',
        code: 'cd /root && tar czf pkgs.tar.gz pkgs\nsha256sum pkgs.tar.gz > pkgs.tar.gz.sha256',
      },
      {
        title: '대상 서버로 옮기고 풀기',
        why: 'Windows PC를 거쳐 옮길 때는 pscp·WinSCP를 씁니다. 풀기 전에 해시부터 확인합니다.',
        code: '# Windows에서\npscp pkgs.tar.gz pkgs.tar.gz.sha256 root@192.0.2.20:/root/\n# 대상 서버에서\ncd /root && sha256sum -c pkgs.tar.gz.sha256 && tar xzf pkgs.tar.gz',
        expect: 'pkgs.tar.gz: OK',
      },
      {
        title: '빠진 의존성이 있는지 미리 보기',
        why: '설치 전에 각 RPM이 요구하는 것이 서버나 묶음에 있는지 확인합니다. "없음" 으로 나온 것만 더 받아 오면 됩니다.',
        code: "cd /root/pkgs\nfor d in $(rpm -qpR *.rpm | grep -v -e '^rpmlib' -e '^/' | awk '{print $1}' | sort -u); do\n  rpm -q --whatprovides \"$d\" >/dev/null 2>&1 || ls *.rpm | xargs rpm -qp --provides 2>/dev/null | grep -q \"^$d\" || echo \"없음: $d\"\ndone",
      },
      {
        title: '로컬 파일로만 설치',
        why: "rpm -ivh 는 의존성을 풀어 주지 않고, --nodeps 는 나중에 실행이 안 되는 상태를 만듭니다. dnf 로 폴더의 RPM을 함께 넘기면 서로의 의존성을 알아서 맞춥니다.",
        code: "dnf install --disablerepo='*' /root/pkgs/*.rpm",
        expect: 'Complete!',
      },
    ],
    verify: [
      { text: '설치와 실행을 확인합니다.', code: 'rpm -q java-1.8.0-openjdk\njava -version' },
      { text: '깨진 의존성이 없는지 확인합니다.', code: 'dnf check' },
      { text: '자바가 여러 개면 기본값을 고릅니다.', code: 'alternatives --config java' },
    ],
    rollback: [
      { text: '방금 한 설치를 통째로 되돌립니다.', code: 'dnf history list | head -5\ndnf history undo last' },
    ],
    pitfalls: [
      '받는 PC에 이미 깔린 패키지는 --resolve 로 받아지지 않습니다. 개발 도구가 잔뜩 깔린 PC에서 받으면 대상 서버에서 빠진 것이 생깁니다.',
      '파일을 일반 계정 홈으로 옮긴 뒤 root로 설치하면 소유자가 달라 헷갈립니다. 설치 전 chown -R root:root 로 정리합니다.',
      '자주 넣을 패키지라면 createrepo_c 로 폴더를 저장소로 만들어 두면 다음부터 dnf install 한 줄로 됩니다.',
    ],
    related: { learn: ['tar-gzip-guide', 'linux-find-command'], tools: ['transfer', 'hash'] },
  },

  {
    ...F,
    slug: 'linux-security-hardening',
    title: '리눅스 보안 취약점 점검 조치: root 원격 접속, 비밀번호 정책, 계정 잠금, 세션 시간',
    desc: '주요정보통신기반시설 기준 점검에서 자주 "취약" 으로 나오는 항목을 RHEL·Rocky 8 이상에 맞게 조치하는 순서입니다. 적용 전후 증빙을 남기고, 스스로 잠기지 않게 순서를 지킵니다.',
    area: 'security',
    minutes: 60,
    risk: 'mid',
    env: 'RHEL·Rocky 8/9/10 (authselect 사용)',
    when: [
      '고객사 보안 점검 결과서를 받고 조치해야 할 때',
      '새 서버를 납품하기 전에 기본 보안 설정을 맞출 때',
    ],
    before: [
      { text: '점검 스크립트를 조치 전에 한 번 돌려 결과 파일을 남깁니다. 나중에 같은 스크립트로 다시 돌려 비교합니다.', code: 'bash check.sh > /root/before.txt 2>&1\ngrep -c "취약" /root/before.txt' },
      { text: '바꿀 파일을 날짜를 붙여 백업합니다.', code: 'D=$(date +%F)\nfor f in /etc/ssh/sshd_config /etc/security/pwquality.conf /etc/security/faillock.conf /etc/login.defs /etc/pam.d/su; do cp -p $f $f.bak_$D; done' },
      { text: 'root가 아닌 관리 계정이 있고, 그 계정으로 SSH 접속과 su(또는 sudo)가 되는지 먼저 확인합니다. root 원격 접속을 막은 뒤에는 이 계정이 유일한 길입니다.', code: 'id admin\ngetent group wheel' },
    ],
    steps: [
      {
        title: 'root 원격 접속 막기 (U-01)',
        why: '설정 파일이 여러 개면 먼저 읽힌 값이 이깁니다. 본 파일만 고치면 sshd_config.d 안의 01-permitrootlogin.conf 같은 파일 때문에 적용이 안 되는 일이 흔합니다. sshd -T 로 실제 적용값을 봅니다.',
        code: "grep -ri permitrootlogin /etc/ssh/sshd_config /etc/ssh/sshd_config.d/\necho 'PermitRootLogin no' > /etc/ssh/sshd_config.d/00-root.conf\nsshd -t && systemctl restart sshd\nsshd -T | grep -i permitrootlogin",
        expect: 'permitrootlogin no',
      },
      {
        title: '비밀번호 복잡도와 기간',
        why: 'RHEL 8 이상은 pam_cracklib 대신 pwquality.conf 를 씁니다. 기간 값은 새로 만드는 계정에만 적용되므로 기존 계정은 chage 로 따로 맞춥니다.',
        code: "cat >> /etc/security/pwquality.conf <<'EOF'\nminlen = 8\ndcredit = -1\nucredit = -1\nlcredit = -1\nocredit = -1\nenforce_for_root\nEOF\nsed -i 's/^PASS_MAX_DAYS.*/PASS_MAX_DAYS   90/; s/^PASS_MIN_DAYS.*/PASS_MIN_DAYS   1/' /etc/login.defs\nchage -M 90 -m 1 admin",
      },
      {
        title: '로그인 실패 시 계정 잠금',
        why: 'pam_tally2 는 RHEL 8부터 없습니다. 인터넷에 도는 /etc/pam.d/system-auth 직접 수정 방법은 authselect 가 덮어써서 사라지므로, authselect 기능을 켜고 faillock.conf 에 값을 둡니다.',
        code: "authselect current\nauthselect enable-feature with-faillock\nsed -i 's/^#\\? *deny *=.*/deny = 5/; s/^#\\? *unlock_time *=.*/unlock_time = 600/' /etc/security/faillock.conf\ngrep -E '^(deny|unlock_time)' /etc/security/faillock.conf",
        expect: 'deny = 5, unlock_time = 600',
      },
      {
        title: 'su 를 wheel 그룹만 쓰게',
        why: '아무 계정이나 su 로 root 비밀번호를 대입해 볼 수 없게 합니다. 관리 계정을 wheel 에 넣은 뒤 켜야 합니다.',
        code: "usermod -aG wheel admin\nsed -i 's/^#\\s*\\(auth\\s\\+required\\s\\+pam_wheel.so use_uid\\)/\\1/' /etc/pam.d/su\ngrep -v '^\\s*#' /etc/pam.d/su | grep pam_wheel",
        expect: 'auth required pam_wheel.so use_uid',
      },
      {
        title: '세션 자동 종료 (TMOUT)',
        why: '자리를 비운 터미널을 다른 사람이 쓰지 못하게 합니다. readonly 로 두면 사용자가 풀 수 없습니다.',
        code: "cat > /etc/profile.d/tmout.sh <<'EOF'\nTMOUT=600\nreadonly TMOUT\nexport TMOUT\nEOF\nchmod 644 /etc/profile.d/tmout.sh",
      },
    ],
    verify: [
      { text: '새 창에서 관리 계정으로 접속해 su - 가 되는지, root 직접 접속은 거절되는지 확인합니다.', code: 'ssh admin@192.0.2.20\nsu -' },
      { text: '점검 스크립트를 다시 돌려 전후를 비교합니다. 증빙으로 두 파일과 diff 결과를 남깁니다.', code: "bash check.sh > /root/after.txt 2>&1\nf='/U-[0-9]+/{match($0,/U-[0-9]+/); c=substr($0,RSTART,RLENGTH)} /양호|취약/{print c, $NF}'\ndiff <(awk \"$f\" /root/before.txt) <(awk \"$f\" /root/after.txt)" },
    ],
    rollback: [
      { text: '잠겼거나 접속이 안 되면 콘솔로 들어가 백업을 되돌립니다.', code: 'D=<백업 날짜>\nrm -f /etc/ssh/sshd_config.d/00-root.conf\nfor f in /etc/security/pwquality.conf /etc/security/faillock.conf /etc/login.defs /etc/pam.d/su; do cp -p $f.bak_$D $f; done\nauthselect disable-feature with-faillock\nsystemctl restart sshd' },
      { text: '계정이 잠긴 것만 풀려면 faillock 기록을 지웁니다.', code: 'faillock --user admin\nfaillock --user admin --reset' },
    ],
    pitfalls: [
      '점검 기준서의 예시는 RHEL 6·7(pam_tally2, /etc/pam.d 직접 수정) 기준인 경우가 많습니다. 버전에 맞는 경로로 조치하고 결과서에 "OS 버전에 맞게 대체 적용" 이라고 적습니다.',
      '조치할 수 없는 항목(업무상 필요한 서비스 등)은 "조치 불가" 와 사유, 고객이 판단할 항목은 "고객사 확인 필요" 로 나눠 적습니다.',
      'faillock 은 root 에게는 기본으로 적용되지 않습니다(even_deny_root 를 넣어야 적용). 점검 항목이 root 포함인지 확인합니다.',
      '/etc/profile 에 직접 넣은 TMOUT 과 profile.d 의 값이 다르면 나중에 읽힌 값이 남습니다. grep -r TMOUT /etc/profile /etc/profile.d /etc/bashrc 로 한 곳만 남깁니다.',
    ],
    related: { learn: ['ssh-hardening', 'linux-user-group-sudo', 'sed-config-edit', 'selinux-basics-fix-not-disable'], tools: ['sshd'] },
  },

  {
    ...F,
    slug: 'closed-network-ntp',
    title: '폐쇄망 시간 동기화: 내부 NTP 서버 하나 세우고 나머지 서버 붙이기',
    desc: '외부로 나갈 수 없는 망에서 chrony로 시간을 맞추는 방법입니다. 시간이 어긋나면 로그 분석, 인증서, 클러스터가 모두 꼬이고, 보안 점검의 NTP 항목도 취약으로 나옵니다.',
    area: 'server',
    minutes: 20,
    risk: 'low',
    env: 'RHEL·Rocky 8/9 (chrony), Proxmox·Ubuntu 클라이언트 공통',
    when: [
      'chronyc sources 에 ^? 만 보이고 동기화가 안 될 때',
      '보안 점검에서 "NTP 서비스 설정 및 동기화" 가 취약으로 나왔을 때',
    ],
    before: [
      { text: '외부 NTP가 정말 막혔는지, 이름만 안 풀리는지 구분합니다. IP로는 되는데 이름이 안 되면 DNS 문제입니다.', code: "ip route | grep default\ngetent hosts time.google.com\nchronyd -Q 'server 216.239.35.0 iburst'" },
      { text: '고객사에 내부 NTP 서버(보통 코어 스위치, 도메인 컨트롤러, 방화벽)가 있는지 먼저 묻습니다. 있으면 아래 1·2단계 없이 3단계만 하면 됩니다.' },
    ],
    steps: [
      {
        title: '기준이 될 서버에서 NTP 서버 역할 켜기',
        why: 'local stratum 은 상위 서버가 없어도 자기 시계를 기준으로 시간을 나눠 주게 합니다. allow 로 받을 대역만 엽니다.',
        code: "cat >> /etc/chrony.conf <<'EOF'\nallow 192.0.2.0/24\nlocal stratum 10\nEOF\nsystemctl restart chronyd\nfirewall-cmd --permanent --add-service=ntp && firewall-cmd --reload",
      },
      {
        title: '서버가 123/udp 로 듣는지 확인',
        why: 'chrony 는 allow 가 없으면 서버로 동작하지 않아 포트가 안 열립니다.',
        code: 'ss -ulnp | grep :123',
        expect: 'chronyd 가 0.0.0.0:123 에서 대기',
      },
      {
        title: '나머지 서버를 내부 NTP로',
        why: '기존 pool 줄을 그대로 두면 계속 외부를 찾느라 로그가 쌓이고 점검에서도 지적받습니다. 주석 처리하고 내부 서버만 둡니다.',
        code: "sed -i 's/^pool /#pool /; s/^server /#server /' /etc/chrony.conf\necho 'server 192.0.2.10 iburst' >> /etc/chrony.conf\nsystemctl restart chronyd",
      },
      {
        title: '시간대 맞추기',
        why: '동기화는 UTC 기준이라 시간대가 틀려도 "synchronized: yes" 가 나옵니다. 로그 시각을 맞추려면 따로 설정합니다.',
        code: 'timedatectl set-timezone Asia/Seoul',
      },
    ],
    verify: [
      { text: '내부 서버 앞에 ^* 가 붙으면 동기화 중입니다.', code: 'chronyc sources -v\nchronyc tracking | head -4' },
      { text: '시스템 시계가 동기화됐는지 봅니다.', code: 'timedatectl | grep -E "Time zone|synchronized"' },
    ],
    rollback: [
      { text: '백업해 둔 설정을 되돌립니다.', code: 'cp -p /etc/chrony.conf.bak /etc/chrony.conf\nsystemctl restart chronyd' },
    ],
    pitfalls: [
      'Rocky·RHEL 서비스 이름은 chronyd, Ubuntu·Proxmox(Debian)는 chrony 이고 설정 파일도 /etc/chrony/chrony.conf 입니다.',
      '시간이 크게 틀어져 있으면 chrony 가 조금씩만 맞춥니다. 한 번에 맞추려면 chronyc makestep 을 씁니다.',
      '점검 스크립트가 특정 서버 이름을 찾는 경우가 있습니다. 스크립트가 무엇을 확인하는지 grep 으로 먼저 보고 맞춥니다.',
    ],
    related: { learn: ['systemd-service', 'linux-firewall-basics'], tools: ['ports'] },
  },

  {
    ...F,
    slug: 'hpe-spp-firmware-update',
    title: 'HPE 서버 펌웨어·드라이버 일괄 업데이트 (SPP): 오프라인 부팅과 OS 안에서 돌리기',
    desc: 'HPE ProLiant 서버의 BIOS, iLO, RAID 컨트롤러, NIC 펌웨어를 SPP 한 장으로 올리는 순서입니다. 세대와 OS에 따라 ISO로 부팅할지, OS 안에서 SUM을 띄울지가 갈립니다.',
    area: 'hardware',
    minutes: 90,
    risk: 'mid',
    env: 'HPE ProLiant Gen10·Gen11·Gen12, iLO 5/6/7, RHEL·Rocky 또는 Windows Server',
    when: [
      '납품 전 펌웨어를 최신으로 맞출 때',
      '하드웨어 장애 조치 뒤 HPE에서 펌웨어 업데이트를 요청했을 때',
    ],
    before: [
      { text: 'SPP 릴리스 노트에서 이 서버 세대와 OS가 지원 목록에 있는지 봅니다. 최신 SPP가 이전 세대를 빼는 경우가 있습니다.' },
      { text: '받은 ISO의 해시를 HPE 사이트 값과 비교합니다.', code: 'certutil -hashfile P1234_SPP.iso SHA256   # Windows\nsha256sum P1234_SPP.iso                  # Linux' },
      { text: 'iLO 웹에 접속해 현재 펌웨어 목록을 캡처해 둡니다 (Firmware & OS Software). 작업 보고서의 "작업 전" 증빙입니다.' },
      { text: '운영 중인 서버라면 서비스 중단 시간과 재부팅 횟수(보통 1~2회)를 미리 알립니다.' },
    ],
    steps: [
      {
        title: '방식 고르기',
        why: 'Gen10·Gen11은 iLO 가상 미디어로 SPP ISO를 연결해 부팅하면 OS와 상관없이 펌웨어만 올릴 수 있습니다. Gen12는 SPP의 오프라인 부팅을 지원하지 않는 경우가 있어 OS 안에서 SUM으로 돌립니다(릴리스 노트로 확인).',
        code: '# 오프라인: iLO > Remote Console > Virtual Media > CD/DVD 에 ISO 연결 > 재부팅 > F11 부팅 메뉴에서 가상 CD 선택\n# 온라인: 아래 단계대로 OS 안에서 실행',
      },
      {
        title: 'OS 안에서 ISO 연결',
        why: 'GUI 가 있는 리눅스는 /run/media/<사용자>/ 아래에 자동으로 붙고, 없으면 직접 마운트합니다.',
        code: 'lsblk\nmount /dev/sr0 /mnt   # 또는 mount -o loop SPP.iso /mnt\nls /mnt/launch_sum.sh',
      },
      {
        title: 'SUM 실행',
        why: 'SUM은 서버 안에서 웹 화면을 띄웁니다. 브라우저로 127.0.0.1:63002 가 열리고, 대상 장치를 찾은 뒤 올릴 항목을 보여 줍니다.',
        code: 'cd /mnt\n./launch_sum.sh\n# Windows 는 ISO 를 열고 launch_sum.bat 실행',
        expect: 'Localhost Guided Update 화면',
      },
      {
        title: 'Localhost Guided Update 로 목록 확인 후 배포',
        why: 'Interactive 를 고르면 올라갈 항목과 현재·새 버전을 볼 수 있습니다. 버전이 같은 것은 건너뛰고, 다운그레이드 표시가 있으면 이유를 확인합니다.',
        code: '# Interactive 선택 > Inventory 끝날 때까지 대기 > Review > Deploy',
      },
      {
        title: '재부팅',
        why: 'BIOS·NIC 같은 펌웨어는 재부팅해야 적용됩니다. iLO 펌웨어는 iLO 만 재시작되므로 원격 콘솔이 잠깐 끊깁니다.',
        code: 'reboot',
      },
    ],
    verify: [
      { text: 'iLO 의 Firmware & OS Software 화면을 다시 캡처해 작업 전과 비교합니다.' },
      { text: '리눅스에서 RAID 컨트롤러와 디스크가 정상인지 봅니다 (도구가 설치돼 있을 때).', code: 'ssacli ctrl all show status\nstorcli64 /c0 show' },
      { text: 'iLO 의 Integrated Management Log 에 새 오류가 없는지 확인합니다.' },
    ],
    rollback: [
      { text: '펌웨어 다운그레이드는 iLO 의 Firmware & OS Software > Update Firmware 에서 이전 버전 파일(.fwpkg, .bin)을 올려 할 수 있습니다. iLO 에는 이전 BIOS 를 담는 백업 영역도 있어 System ROM 을 이전 버전으로 바꿀 수 있습니다.' },
    ],
    pitfalls: [
      'OS 안에서 SUM 이 iLO 를 못 찾아 "로그인 실패" 처럼 보일 때가 있습니다. iLO 가상 NIC(호스트 쪽 16.1.15.2, iLO 쪽 16.1.15.1)가 NetworkManager 에서 unmanaged 이면 nmcli device set <장치> managed yes 로 올린 뒤 다시 시도합니다.',
      'Firefox 가 예전 인증서 기록 때문에 127.0.0.1:63002 를 막으면 사설 창으로 열거나 다른 브라우저를 씁니다.',
      '최신 SPP 바로 전 버전을 써도 되는지는 서버 세대와 OS 지원 목록만 맞으면 됩니다. 고객이 버전을 지정했으면 그 버전을 씁니다.',
      '스토리지 연결(HBA)이 있는 서버는 HBA 펌웨어가 스토리지 호환 목록에 맞는지 확인하고 올립니다.',
    ],
    related: { learn: ['raid-levels-compared', 'log-analysis-grep-awk'], tools: ['hash'] },
  },

  {
    ...F,
    slug: 'raid-rebuild-data-volume',
    title: '데이터 디스크 RAID 바꾸기 (RAID 1 → RAID 5): 백업, 해제, 재구성, 다시 붙이기',
    desc: 'OS 디스크는 그대로 두고 /data 용 디스크의 RAID 레벨을 바꾸는 절차입니다. 논리 드라이브를 지우면 그 위 데이터가 모두 사라지므로 백업과 fstab 정리 순서가 핵심입니다.',
    area: 'hardware',
    minutes: 120,
    risk: 'high',
    env: 'HPE(MR·SR 컨트롤러) 또는 Dell PERC, RHEL·Rocky 8/9',
    when: [
      '디스크를 추가해 데이터 영역 용량을 늘리면서 RAID 레벨도 바꿔야 할 때',
      '설치할 때 잘못 잡은 RAID 를 고칠 때',
    ],
    before: [
      { text: '/data 에 실제 데이터가 있는지, 쓰고 있는 프로세스가 있는지 봅니다.', code: 'df -h /data\ndu -sh /data/* 2>/dev/null | sort -h | tail\nlsof +D /data | head' },
      { text: '데이터가 있으면 다른 서버나 외장 디스크에 권한·ACL·SELinux 표시까지 보존해 백업하고, 파일 수를 비교해 둡니다.', code: 'rsync -aAXh --info=progress2 /data/ backup@192.0.2.30:/backup/data/\nfind /data -type f | wc -l' },
      { text: 'OS 디스크와 데이터 디스크가 어느 논리 드라이브인지 컨트롤러 화면과 lsblk 크기로 맞춰 봅니다. 엉뚱한 것을 지우면 OS가 사라집니다.', code: 'lsblk -o NAME,SIZE,TYPE,MOUNTPOINT' },
    ],
    steps: [
      {
        title: '/data 내리고 fstab 에서 빼기',
        why: 'fstab 에 남아 있으면 RAID 를 지운 뒤 부팅할 때 없는 장치를 기다리다 긴급 모드로 떨어집니다.',
        code: "umount /data\ncp -p /etc/fstab /etc/fstab.bak\nsed -i '/[[:space:]]\\/data[[:space:]]/ s/^/#/' /etc/fstab\ngrep data /etc/fstab\nsystemctl daemon-reload\nshutdown -h now",
        expect: '/data 줄 앞에 # 이 붙음',
      },
      {
        title: '컨트롤러에서 논리 드라이브 다시 만들기',
        why: 'HPE 는 부팅 중 F9(System Utilities) > System Configuration > 컨트롤러, Gen11 이후는 iLO 의 Storage 화면에서도 할 수 있습니다. 데이터용 논리 드라이브만 지우고, 새 디스크를 포함해 RAID 5 로 만듭니다.',
        code: '# 1) 데이터용 LD(예: 2.4TB RAID1) 삭제\n# 2) 남은 디스크 전체 선택 > RAID 5 > Strip size 기본값 > 생성\n# 3) OS 용 LD 는 건드리지 않음',
      },
      {
        title: '새 장치 확인',
        why: '부팅 뒤 새 논리 드라이브가 어떤 이름(sdb 등)으로 잡혔는지 크기로 확인합니다.',
        code: 'lsblk -o NAME,SIZE,TYPE,MOUNTPOINT',
        expect: '새 RAID 5 크기의 디스크 (마운트 없음)',
      },
      {
        title: '파티션과 파일시스템 만들기',
        why: '2TB 가 넘는 디스크는 GPT 가 필요합니다. 장치 이름을 다시 한 번 확인하고 실행합니다.',
        code: 'parted -s /dev/sdb mklabel gpt mkpart data xfs 0% 100%\nmkfs.xfs /dev/sdb1\nblkid /dev/sdb1',
      },
      {
        title: 'UUID 로 fstab 등록 후 붙이기',
        why: '/dev/sdb 같은 이름은 디스크를 더 꽂으면 바뀔 수 있어 UUID 로 적습니다. 옛 /data 줄은 지웁니다.',
        code: "sed -i '/^#.*[[:space:]]\\/data[[:space:]]/d' /etc/fstab\necho \"UUID=$(blkid -s UUID -o value /dev/sdb1) /data xfs defaults 0 0\" >> /etc/fstab\nmkdir -p /data && mount -a",
      },
    ],
    verify: [
      { text: '크기와 마운트를 확인합니다.', code: 'df -hT /data\nfindmnt /data' },
      { text: '재부팅해도 붙는지 확인합니다 (점검 시간에 가능하면).', code: 'reboot\ndf -h /data' },
      { text: '백업을 되돌렸다면 파일 수를 비교합니다.', code: 'rsync -aAXh backup@192.0.2.30:/backup/data/ /data/\nfind /data -type f | wc -l' },
    ],
    rollback: [
      { text: 'RAID 를 지운 뒤에는 이전 상태로 되돌릴 수 없습니다. 백업에서 복원하는 것이 유일한 방법이라 사전 점검의 백업 확인을 건너뛰지 않습니다.' },
      { text: '부팅이 긴급 모드로 떨어지면 fstab 을 되돌리거나 문제 줄을 주석 처리합니다.', code: 'mount -o remount,rw /\ncp -p /etc/fstab.bak /etc/fstab\nsed -i \'/[[:space:]]\\/data[[:space:]]/ s/^/#/\' /etc/fstab\nreboot' },
    ],
    pitfalls: [
      '일부 컨트롤러는 데이터를 둔 채로 RAID 레벨 변환(마이그레이션)을 지원하지만 수 시간~하루가 걸리고 그 사이 성능이 떨어집니다. 데이터가 없거나 백업이 있으면 지우고 새로 만드는 편이 빠릅니다.',
      'RAID 5 는 디스크가 3개 이상 필요하고, 대용량 HDD 에서는 재구성 시간이 길어 RAID 6 를 권하는 경우도 있습니다.',
      'fstab 에 nofail 을 붙이면 디스크가 없어도 부팅은 됩니다. 데이터 디스크에는 붙여 두는 것도 방법입니다.',
    ],
    related: { learn: ['disk-full-troubleshooting'], tools: ['fstab'] },
  },

  {
    ...F,
    slug: '3par-disk-replace',
    title: 'HPE 3PAR 고장 디스크 교체: servicemag 로 안전하게 빼고 넣기',
    desc: 'HPE 3PAR(StoreServ 7000/8000) 스토리지의 고장 디스크를 CLI로 확인하고 교체하는 순서입니다. 뽑아도 되는 상태인지 확인하는 단계를 건너뛰지 않는 것이 핵심입니다.',
    area: 'storage',
    minutes: 60,
    risk: 'mid',
    env: 'HPE 3PAR StoreServ 7000·8000 (HPE 3PAR OS 3.x CLI)',
    when: [
      '모니터링이나 고객 연락으로 디스크 고장 알림을 받았을 때',
      'HPE 에서 교체용 디스크가 도착해 현장에 나갈 때',
    ],
    before: [
      { text: '접속 방법을 정합니다. 관리 IP 로 SSH 가 가장 편하고, 안 되면 서비스 프로세서(SP)나 노드 시리얼 콘솔로 들어갑니다. 계정은 고객사에서 받습니다.', code: 'ssh 3paradm@192.0.2.40' },
      { text: '교체할 디스크와 새 디스크의 종류·용량·부품 번호가 같은지 확인합니다.' },
      { text: '작업 전 상태를 남깁니다. 이 출력이 보고서의 작업 전 증빙입니다.', code: 'showsys\ncheckhealth\nshowpd -failed -degraded' },
    ],
    steps: [
      {
        title: '고장 디스크 찾기',
        why: 'PDID(디스크 번호)와 CagePos(케이지:매거진:디스크 위치)를 적습니다. 다른 디스크도 이상하면 교체 전에 HPE 지원과 먼저 상의합니다.',
        code: 'showpd -failed -degraded\nshowpd -i <PDID>',
        expect: '고장 디스크 하나만 failed 로 나옴',
      },
      {
        title: '데이터가 다 옮겨졌는지 확인',
        why: '3PAR 는 디스크가 고장 나면 남은 데이터를 다른 디스크로 옮깁니다(servicemag). 이 작업이 끝나기 전에 뽑으면 위험합니다. Succeeded 가 보일 때 뽑습니다.',
        code: 'servicemag status -d\nshowpd -space <PDID>',
        expect: 'servicemag 상태 Succeeded, 남은 사용량 0',
      },
      {
        title: '자동으로 시작되지 않았으면 직접 시작',
        why: '고장으로 표시만 되고 servicemag 가 안 돌았다면 직접 시작합니다. 끝날 때까지 상태를 반복해 봅니다.',
        code: 'servicemag start -pdid <PDID>\nservicemag status -d',
      },
      {
        title: '자리 표시등 켜고 교체',
        why: '같은 모양 디스크가 줄지어 있어 다른 디스크를 뽑는 실수가 가장 큽니다. LED 를 켜서 위치를 눈으로 확인하고 뽑습니다.',
        code: 'locatecage -t 300 cage1 5\n# LED 가 깜빡이는 자리의 디스크를 빼고 새 디스크를 끝까지 밀어 넣음',
      },
      {
        title: '복구(resume) 확인',
        why: '새 디스크를 넣으면 보통 자동으로 servicemag resume 이 돌아 데이터를 다시 나눕니다. 자동으로 안 되면 케이지·매거진 번호로 직접 돌립니다.',
        code: 'servicemag status -d\n# 자동으로 시작되지 않았을 때만\nservicemag resume 1 5',
      },
    ],
    verify: [
      { text: '새 디스크가 normal 이고 고장 디스크가 더 없는지 확인합니다.', code: 'showpd -s\nshowpd -failed -degraded' },
      { text: '전체 상태와 알림을 봅니다.', code: 'checkhealth\nshowalert' },
    ],
    rollback: [
      { text: '새 디스크가 인식되지 않거나 failed 로 나오면 다시 빼고 고장 디스크를 넣지 말고, 출력과 시리얼을 정리해 HPE 지원에 문의합니다. 고장 디스크는 반납용으로 보관합니다.' },
    ],
    pitfalls: [
      'failed 와 degraded 는 다릅니다. degraded 는 아직 쓰이는 중일 수 있어 servicemag 확인 없이 빼면 안 됩니다.',
      'servicemag status 가 Failed 로 끝났다면 데이터 이동이 실패한 것이라 교체하지 말고 원인을 먼저 봅니다.',
      'resume 이 끝날 때까지 몇 시간이 걸릴 수 있습니다. 끝나기 전에 철수할 때는 고객에게 진행 중임을 알립니다.',
    ],
    related: { learn: [], tools: [] },
  },

  {
    ...F,
    slug: 'msa-fc-zoning-mapping',
    title: 'HPE MSA 스토리지 볼륨을 FC로 서버에 붙이기: 조닝, 호스트 등록, 멀티패스',
    desc: 'MSA 2060 같은 FC 스토리지에 볼륨을 만들고, FC 스위치 조닝과 호스트 매핑을 거쳐 서버에서 멀티패스 디스크로 보이게 하는 전체 흐름입니다.',
    area: 'storage',
    minutes: 120,
    risk: 'mid',
    env: 'HPE MSA 2060 (FC), Brocade 계열 FC 스위치, RHEL·Rocky 8/9 또는 ESXi',
    when: [
      '새 스토리지를 설치하고 서버에 처음 연결할 때',
      '기존 스토리지에 서버를 한 대 더 붙일 때',
    ],
    before: [
      { text: '서버 HBA 포트의 WWN(WWPN)을 모읍니다. 조닝과 호스트 등록에 필요합니다.', code: '# 리눅스\ncat /sys/class/fc_host/host*/port_name\n# Windows PowerShell\nGet-InitiatorPort | Select NodeAddress,PortAddress' },
      { text: '스토리지 컨트롤러 A·B 관리 IP 와 스위치 관리 IP, 계정을 고객사와 정합니다.' },
      { text: '서버 HBA 펌웨어·드라이버가 스토리지 호환 목록에 맞는지 확인합니다.' },
    ],
    steps: [
      {
        title: '스토리지 상태 확인',
        why: '디스크·컨트롤러·포트가 모두 정상인지 먼저 봅니다. FC 포트 링크가 안 올라오면 케이블이나 SFP 문제입니다.',
        code: 'ssh manage@192.0.2.50\nshow system\nshow controllers\nshow disks\nshow ports',
      },
      {
        title: '디스크 그룹(풀)과 볼륨 만들기',
        why: 'MSA 6세대는 MSA-DP+ 를 쓰면 디스크 여러 개를 한 그룹으로 묶고 재구성이 빠릅니다. 웹 관리 화면(SMU)의 Provisioning 에서도 같은 작업을 할 수 있습니다.',
        code: 'add disk-group type virtual level msa-dp+ disks 0.1-12 pool a\ncreate volume name VOL01 size 20TB pool a\nshow volumes',
      },
      {
        title: 'FC 스위치 조닝',
        why: '조닝은 어느 서버 포트가 어느 스토리지 포트를 볼 수 있는지 정하는 것입니다. 서버 포트 하나와 스토리지 포트를 한 존에 넣는 방식(단일 이니시에이터)이 기본입니다. 스위치가 두 대(패브릭 A·B)면 양쪽 모두 합니다.',
        code: 'switchshow\nnsshow\nalicreate "SRV1_P1", "10:00:00:90:fa:00:00:01"\nalicreate "MSA_A1", "20:70:00:c0:ff:00:00:01"\nalicreate "MSA_B1", "24:70:00:c0:ff:00:00:01"\nzonecreate "Z_SRV1_P1_MSA", "SRV1_P1; MSA_A1; MSA_B1"\ncfgadd "CFG_FAB_A", "Z_SRV1_P1_MSA"     # 처음이면 cfgcreate\ncfgsave\ncfgenable "CFG_FAB_A"',
      },
      {
        title: '스토리지에 호스트 등록과 볼륨 연결',
        why: '조닝이 되면 스토리지가 서버 WWN 을 봅니다. 알아보기 쉬운 이름을 붙여 호스트로 묶고, SMU 의 Hosts 화면에서 볼륨을 연결(Attach)합니다.',
        code: 'show initiators\nset initiator id 10:00:00:90:fa:00:00:01 nickname SRV1_P1\ncreate host name SRV1 initiators SRV1_P1,SRV1_P2\n# SMU > Hosts > SRV1 > Attach Volumes > VOL01\nshow maps',
      },
      {
        title: '서버에서 멀티패스 켜기',
        why: '경로가 여러 개면 같은 볼륨이 sdb, sdc ... 로 여러 번 보입니다. 멀티패스가 이를 하나(mpatha)로 묶고, 한 경로가 끊겨도 다른 경로로 계속 씁니다.',
        code: 'dnf install device-mapper-multipath\nmpathconf --enable --with_multipathd y\nrescan-scsi-bus.sh   # sg3_utils, 또는 재부팅\nmultipath -ll',
        expect: '볼륨 하나에 경로 여러 개(active ready running)',
      },
    ],
    verify: [
      { text: '경로 수와 상태를 확인합니다. 패브릭 하나를 끊어도(케이블 분리 시험) 볼륨이 계속 보여야 합니다.', code: 'multipath -ll\nlsblk' },
      { text: '스토리지 쪽에서 매핑과 이벤트를 봅니다.', code: 'show maps\nshow events last 20' },
    ],
    rollback: [
      { text: '서버에서 볼륨을 쓰지 않게 한 뒤 연결을 풀고, 존을 설정에서 뺍니다.', code: 'cfgremove "CFG_FAB_A", "Z_SRV1_P1_MSA"\ncfgenable "CFG_FAB_A"\nzonedelete "Z_SRV1_P1_MSA"' },
    ],
    pitfalls: [
      'cfgenable 은 패브릭 전체 설정을 바꿉니다. 운영 중인 스위치라면 cfgshow 로 기존 설정을 먼저 저장해 두고, 다른 존을 건드리지 않았는지 확인합니다.',
      'MSA 의 WWN 은 컨트롤러 A·B 포트마다 다릅니다. 한쪽 컨트롤러만 존에 넣으면 컨트롤러 장애 때 경로가 모두 끊깁니다.',
      'ESXi 는 멀티패스가 기본으로 켜져 있어 스토리지 어댑터 다시 검색(rescan)만 하면 됩니다. 경로 정책은 스토리지 권장값을 따릅니다.',
      '/etc/multipath.conf 예시는 /usr/share/doc/device-mapper-multipath/multipath.conf 에 있습니다.',
    ],
    related: { learn: ['multipath-basics'], tools: [] },
  },

  {
    ...F,
    slug: 'esxi-patch-esxcli',
    title: 'ESXi 호스트 업데이트 (esxcli): 유지보수 모드, 미리 점검, 적용, 확인',
    desc: '벤더 맞춤 이미지(HPE·Dell) 번들로 ESXi 를 업데이트하는 CLI 절차입니다. install 대신 update 를 쓰는 이유와 dry-run 으로 미리 보는 방법을 함께 정리했습니다.',
    area: 'virt',
    minutes: 45,
    risk: 'mid',
    env: 'VMware ESXi 7.0·8.0, 벤더 오프라인 번들(zip)',
    when: [
      '보안 패치나 드라이버 문제로 ESXi 버전을 올려야 할 때',
      'vCenter 의 Lifecycle Manager 를 쓸 수 없는 단독 호스트일 때',
    ],
    before: [
      { text: '현재 버전과 설정을 백업합니다. 설정 백업은 나중에 같은 버전으로 다시 설치했을 때 복원할 수 있습니다.', code: 'vmware -vl\nvim-cmd hostsvc/firmware/backup_config' },
      { text: '번들(zip)을 데이터스토어에 올리고, 받은 사이트의 해시와 비교합니다. 단일 ISO 가 아니라 오프라인 번들(depot zip)이 필요합니다.', code: 'ls -lh /vmfs/volumes/datastore1/ISO/' },
      { text: '이 호스트의 VM 을 다른 호스트로 옮기거나 끕니다. 단독 호스트면 VM 종료 시간을 고객과 정합니다.' },
    ],
    steps: [
      {
        title: '유지보수 모드로',
        why: '실행 중인 VM 이 있으면 유지보수 모드로 들어가지 않습니다. vCenter VM 이 이 호스트에 있으면 마지막에 끄고 호스트 클라이언트에서 진행합니다.',
        code: 'esxcli system maintenanceMode set --enable true\nesxcli system maintenanceMode get',
        expect: 'Enabled',
      },
      {
        title: '번들 안의 프로필 이름 확인',
        why: '번들에는 standard, no-tools 같은 프로필이 여러 개 있습니다. 보통 standard 를 고릅니다.',
        code: 'esxcli software sources profile list -d /vmfs/volumes/datastore1/ISO/VMware-ESXi-8.0U3-depot.zip',
      },
      {
        title: '미리 점검 (dry-run)',
        why: '실제로 바꾸지 않고 설치·제거될 VIB 목록만 보여 줍니다. 여기서 쓰고 있는 드라이버가 제거 목록에 있으면 멈추고 원인을 봅니다.',
        code: 'esxcli software profile update -d /vmfs/volumes/datastore1/ISO/VMware-ESXi-8.0U3-depot.zip -p <프로필명> --dry-run',
      },
      {
        title: '업데이트 적용 후 재부팅',
        why: 'profile install 은 프로필에 없는 VIB(벤더 드라이버 등)를 지웁니다. 기존 구성을 유지하려면 update 를 씁니다.',
        code: 'esxcli software profile update -d /vmfs/volumes/datastore1/ISO/VMware-ESXi-8.0U3-depot.zip -p <프로필명>\nreboot',
        expect: 'The update completed successfully, Reboot Required: true',
      },
      {
        title: '유지보수 모드 해제',
        why: '해제해야 VM 을 다시 켜거나 옮겨 올 수 있습니다.',
        code: 'esxcli system maintenanceMode set --enable false',
      },
    ],
    verify: [
      { text: '버전과 빌드 번호를 확인합니다.', code: 'vmware -vl' },
      { text: 'NIC·스토리지 어댑터가 모두 보이는지 봅니다.', code: 'esxcli network nic list\nesxcli storage core adapter list' },
    ],
    rollback: [
      { text: '부팅 중 Shift+R 을 누르면 이전 부트뱅크(업데이트 전 이미지)로 되돌릴 수 있습니다. 한 번만 가능하므로 바로 확인합니다.' },
    ],
    pitfalls: [
      'HPE 맞춤 이미지는 벤더 애드온이 들어 있습니다. VMware 기본 번들로 업데이트하면 HPE 드라이버·에이전트가 빠질 수 있어 vib update 로 애드온을 따로 올리기도 합니다.',
      '하드웨어 호환 목록(HCL)에서 CPU 세대가 빠지는 버전이 있습니다. 경고가 나오면 무시하지 말고 확인합니다.',
      '중첩 가상화 실습(ESXi 위 ESXi)은 동작은 하지만 실제 서버와 드라이버가 달라 업데이트 결과가 다를 수 있습니다.',
    ],
    related: { learn: [], tools: [] },
  },

  {
    ...F,
    slug: 'vmware-datastore-migration',
    title: 'VMware 공유 스토리지 교체: 기존 LUN 안전하게 분리하고 새 스토리지 붙이기',
    desc: '여러 ESXi 호스트가 함께 쓰는 스토리지를 새 장비로 바꿀 때의 순서입니다. LUN 을 스토리지에서 먼저 빼면 호스트가 멈출 수 있어서, 호스트에서 마운트 해제와 분리를 먼저 합니다.',
    area: 'virt',
    minutes: 180,
    risk: 'high',
    env: 'VMware vSphere 7·8 클러스터, FC·iSCSI 공유 스토리지',
    when: [
      '노후 스토리지를 새 스토리지로 바꾸는 점검 작업',
      '데이터스토어 하나를 정리(폐기)할 때',
    ],
    before: [
      { text: '구성을 그림으로 정리합니다: 호스트 몇 대, 어떤 데이터스토어를 누가 쓰는지, vCenter VM 이 어디 있는지. vCenter 가 옮길 스토리지 위에 있으면 순서가 달라집니다.' },
      { text: '데이터스토어와 실제 장치(naa 번호)를 짝지어 적습니다.', code: 'esxcli storage vmfs extent list' },
      { text: '옮길 데이터스토어에 VM, 템플릿, ISO, HA 하트비트, 스크래치·로그 위치가 남아 있지 않은지 확인합니다. 하나라도 있으면 분리가 실패합니다.' },
    ],
    steps: [
      {
        title: 'VM 이전 또는 종료',
        why: 'Storage vMotion 이 되면 서비스 중단 없이 새 데이터스토어로 옮깁니다. 안 되는 구성이면 VM 을 끄고 진행합니다. vCLS VM 은 retreat 모드로 내립니다.',
        code: '# vSphere Client > VM > Migrate > Change storage only\n# 또는 VM 종료',
      },
      {
        title: '호스트마다 데이터스토어 마운트 해제',
        why: '모든 호스트에서 해제해야 합니다. 한 호스트라도 붙어 있으면 LUN 을 빼는 순간 그 호스트에 경로 오류(APD)가 납니다.',
        code: 'esxcli storage filesystem unmount -l <데이터스토어이름>\nesxcli storage filesystem list | grep <데이터스토어이름>',
      },
      {
        title: '장치 분리 (detach)',
        why: '분리하면 호스트가 그 LUN 을 더 이상 찾지 않습니다. 이 상태에서 스토리지 쪽 매핑을 빼야 안전합니다.',
        code: 'esxcli storage core device set --state=off -d naa.<번호>\nesxcli storage core device detached list',
        expect: 'State: off',
      },
      {
        title: '스토리지에서 기존 LUN 매핑 해제, 새 LUN 매핑',
        why: '스토리지 엔지니어나 스토리지 관리 화면에서 진행합니다. 새 LUN 은 모든 호스트에 같은 LUN 번호로 보이게 합니다.',
        code: '# 기존 스토리지: 호스트 그룹에서 LUN 매핑 제거\n# 새 스토리지: 호스트 그룹 만들고 LUN 매핑',
      },
      {
        title: '모든 호스트 다시 검색',
        why: '새 LUN 이 보이고, 기존 LUN 경로가 사라졌는지 확인합니다. 데이터를 스토리지 쪽에서 복제했다면 기존 서명을 유지해 마운트할지(keep), 새 서명을 줄지 정해야 합니다.',
        code: 'esxcli storage core adapter rescan --all\nesxcli storage vmfs snapshot list\nesxcli storage filesystem list',
      },
    ],
    verify: [
      { text: '모든 호스트에서 새 데이터스토어가 같은 이름으로 보이는지 확인합니다.', code: 'esxcli storage filesystem list' },
      { text: 'VM 을 켜고 서비스를 확인합니다. 하루 정도 호스트 로그에 경로 오류가 없는지 봅니다.', code: 'grep -i "path" /var/log/vmkernel.log | tail' },
      { text: '분리했던 장치 기록을 정리합니다.', code: 'esxcli storage core device detached remove -d naa.<번호>' },
    ],
    rollback: [
      { text: '스토리지 매핑을 빼기 전이라면 장치를 다시 붙이고 마운트합니다.', code: 'esxcli storage core device set --state=on -d naa.<번호>\nesxcli storage filesystem mount -l <데이터스토어이름>' },
    ],
    pitfalls: [
      '유지보수 모드가 몇 %에서 멈추면 그 호스트에 남은 VM(꺼진 VM 포함)이나 vCLS, vCenter VM 이 원인인 경우가 많습니다.',
      'vCenter VM 을 끄면 vSphere Client 를 쓸 수 없습니다. 이후 작업은 각 호스트의 Host Client 나 SSH 로 합니다.',
      'Storage vMotion 은 vCenter 라이선스에 따라 쓸 수 없을 수 있습니다. 작업 전에 확인합니다.',
    ],
    related: { learn: ['multipath-basics', 'raid-levels-compared'], tools: [] },
  },

  {
    ...F,
    slug: 'windows-server-nic-teaming',
    title: 'Windows Server NIC 이중화(티밍): Hyper-V 가 없을 때와 있을 때',
    desc: 'Windows Server 2022·2025 에서 랜카드 두 개를 묶는 방법입니다. Hyper-V 를 쓰면 예전 방식(LBFO) 대신 가상 스위치에 내장된 SET 를 써야 하는 이유와 명령을 정리했습니다.',
    area: 'windows',
    minutes: 30,
    risk: 'mid',
    env: 'Windows Server 2022·2025 (PowerShell 관리자)',
    when: [
      '납품 요구 사항에 "네트워크 이중화" 가 있을 때',
      'Hyper-V 호스트의 업링크를 두 개로 만들 때',
    ],
    before: [
      { text: 'NIC 이름과 지금 IP 설정을 적어 둡니다. 묶으면 기존 NIC 의 IP 설정이 사라지므로 새 팀 인터페이스에 다시 넣어야 합니다.', code: 'Get-NetAdapter\nGet-NetIPConfiguration' },
      { text: '원격 데스크톱으로 작업 중이면 끊깁니다. iLO·iDRAC 같은 원격 콘솔로 작업합니다.' },
      { text: '스위치 쪽 설정을 확인합니다. LACP 를 쓰려면 스위치에서도 포트를 묶어야 하고, 스위치 독립 모드는 스위치 설정이 필요 없습니다.' },
    ],
    steps: [
      {
        title: 'Hyper-V 가 없을 때: LBFO 팀',
        why: '일반 서버(파일·DB·웹)는 LBFO 로 충분합니다. 스위치 독립 모드는 한쪽 스위치가 죽어도 동작합니다.',
        code: 'New-NetLbfoTeam -Name "Team1" -TeamMembers "Ethernet","Ethernet 2" `\n  -TeamingMode SwitchIndependent -LoadBalancingAlgorithm Dynamic',
      },
      {
        title: 'Hyper-V 가 있을 때: SET 가상 스위치',
        why: 'Windows Server 2022 부터 LBFO 팀 위에 Hyper-V 가상 스위치를 만드는 것을 지원하지 않습니다. SET 는 가상 스위치 안에서 NIC 를 묶고, LACP 는 지원하지 않습니다(스위치 독립만).',
        code: 'New-VMSwitch -Name "SETswitch" -NetAdapterName "Ethernet0","Ethernet1" `\n  -EnableEmbeddedTeaming $true -AllowManagementOS $true\nSet-VMSwitchTeam -Name "SETswitch" -LoadBalancingAlgorithm HyperVPort',
      },
      {
        title: '팀 인터페이스에 IP 넣기',
        why: '호스트용 인터페이스 이름은 LBFO 면 "Team1", SET 면 "vEthernet (SETswitch)" 입니다.',
        code: 'New-NetIPAddress -InterfaceAlias "vEthernet (SETswitch)" `\n  -IPAddress 192.0.2.50 -PrefixLength 24 -DefaultGateway 192.0.2.1\nSet-DnsClientServerAddress -InterfaceAlias "vEthernet (SETswitch)" -ServerAddresses 192.0.2.53',
      },
    ],
    verify: [
      { text: '구성원과 상태를 봅니다.', code: 'Get-NetLbfoTeam            # LBFO\nGet-VMSwitchTeam -Name "SETswitch" | fl   # SET' },
      { text: '케이블을 하나씩 뽑으며 ping 이 이어지는지 시험합니다 (이중화 시험 증빙).', code: 'ping -t 192.0.2.1' },
    ],
    rollback: [
      { text: '팀이나 스위치를 지우면 NIC 가 원래대로 돌아옵니다. IP 는 다시 넣어야 합니다.', code: 'Remove-NetLbfoTeam -Name "Team1"\nRemove-VMSwitch -Name "SETswitch" -Force' },
    ],
    pitfalls: [
      'Hyper-V 를 VM 안(ESXi 위 Windows)에 설치하려면 ESXi 에서 그 VM 의 "하드웨어 가상화를 게스트 OS 에 노출" 을 켜야 합니다. 안 켜면 Hyper-V 역할 설치가 실패합니다.',
      '물리 서버에서 Hyper-V 가 안 깔리면 BIOS 의 가상화(Intel VT-x, VT-d) 설정을 확인합니다.',
      'ESXi 위 VM 에서 티밍을 시험하면 vSwitch 보안 설정(MAC 주소 변경, 위조 전송) 때문에 장애 전환이 안 될 수 있습니다.',
    ],
    related: { learn: [], tools: [] },
  },

  {
    ...F,
    slug: 'windows-offline-patch',
    title: 'Windows Server 폐쇄망 보안 패치: MSU 직접 설치와 빌드 번호로 확인',
    desc: '인터넷이 안 되는 Windows Server 에 누적 업데이트(LCU)와 .NET 업데이트를 넣는 절차입니다. 설치 순서, 재부팅 횟수, 적용 여부를 빌드 번호와 KB 로 확인하는 방법을 정리했습니다.',
    area: 'windows',
    minutes: 60,
    risk: 'mid',
    env: 'Windows Server 2019·2022·2025',
    when: [
      '보안 점검에서 최신 누적 업데이트 미적용으로 지적받았을 때',
      'WSUS 나 인터넷이 없는 망의 서버를 패치할 때',
    ],
    before: [
      { text: '지금 빌드와 최근 설치된 KB 를 캡처합니다 (작업 전 증빙).', code: 'winver\nGet-HotFix | Sort-Object InstalledOn -Descending | Select -First 5' },
      { text: 'Microsoft Update 카탈로그에서 OS 버전·아키텍처에 맞는 MSU 를 받습니다. 업데이트 안내 페이지에 "먼저 설치해야 하는 업데이트(체크포인트, SSU)" 가 있는지 확인합니다.' },
      { text: 'C: 여유 공간이 10GB 이상인지 봅니다. VM 이면 스냅샷을 떠 둡니다.' },
    ],
    steps: [
      {
        title: '필요한 선행 업데이트부터',
        why: 'Windows Server 2025 같은 최신 버전은 체크포인트 업데이트가 이미 깔려 있어야 다음 누적 업데이트가 설치됩니다. 빌드가 기준보다 높으면 이미 있는 것이라 건너뜁니다.',
        code: '(Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion").CurrentBuild\n(Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion").UBR',
      },
      {
        title: '누적 업데이트 설치',
        why: 'wusa 는 더블클릭과 같은 방식이고, DISM 은 오류 내용을 더 자세히 보여 줍니다. 둘 중 하나를 씁니다.',
        code: 'wusa.exe C:\\Patch\\windows-kb5xxxxxx-x64.msu /quiet /norestart\n# 또는\nDISM /Online /Add-Package /PackagePath:C:\\Patch\\windows-kb5xxxxxx-x64.msu',
      },
      {
        title: '재부팅 후 빌드 확인, 필요하면 한 번 더',
        why: '일부 누적 업데이트는 처음엔 중간 단계까지만 올라가고, 다시 실행해야 목표 빌드가 됩니다. 빌드가 목표와 다르면 같은 파일로 한 번 더 설치합니다.',
        code: 'Restart-Computer\n# 재부팅 후\nwinver\ndism /online /get-packages | findstr <KB 번호 숫자>',
        expect: '목표 빌드 번호, 패키지 상태 Installed',
      },
      {
        title: '.NET 업데이트',
        why: '.NET 업데이트는 OS 빌드 번호를 바꾸지 않아 winver 로는 확인이 안 됩니다. KB 로 확인합니다.',
        code: 'wusa.exe C:\\Patch\\windows-kb5yyyyyy-ndp481-x64.msu /quiet /norestart\nGet-HotFix -Id KB5yyyyyy',
      },
    ],
    verify: [
      { text: '대상 KB 가 모두 보이는지 확인하고 캡처합니다 (작업 후 증빙).', code: 'Get-HotFix -Id KB5xxxxxx, KB5yyyyyy\nwinver' },
      { text: '서비스와 이벤트 로그에 새 오류가 없는지 봅니다.', code: 'Get-Service | Where-Object {$_.StartType -eq "Automatic" -and $_.Status -ne "Running"}' },
    ],
    rollback: [
      { text: '문제가 생기면 업데이트를 제거합니다. 누적 업데이트는 제거가 안 되는 경우도 있어 VM 은 스냅샷 복원이 가장 확실합니다.', code: 'wusa.exe /uninstall /kb:5xxxxxx\n# DISM 으로 제거할 때는 패키지 이름 확인 후\ndism /online /get-packages | findstr 5xxxxxx\ndism /online /remove-package /packagename:<패키지 이름>' },
    ],
    pitfalls: [
      'Install Pending 상태면 재부팅만 하면 됩니다. 재부팅 없이 다시 설치하면 "이미 설치됨" 처럼 보여 헷갈립니다.',
      '인터넷이 되는데도 Windows Update 가 안 되면 그룹 정책(WSUS 지정), 프록시(netsh winhttp show proxy), SoftwareDistribution 폴더 손상을 차례로 봅니다.',
      '체크포인트·SSU 순서가 틀리면 0x800f0823 같은 오류가 납니다. 업데이트 안내 페이지의 선행 조건을 다시 봅니다.',
    ],
    related: { learn: [], tools: ['hash', 'transfer'] },
  },

  {
    ...F,
    slug: 'bonding-no-network',
    title: '본딩 만들고 통신이 안 될 때: 본딩 문제인지 네트워크 문제인지 가르기',
    desc: '본딩 설정 뒤 ping 이 안 되면 대부분 본딩이 아니라 IP·게이트웨이·VLAN 이 틀린 경우입니다. 현장에서 실제로 원인을 찾은 순서대로 정리했습니다.',
    area: 'incident',
    minutes: 20,
    risk: 'low',
    env: 'RHEL·Rocky 8/9 (NetworkManager), 물리 서버·VM 공통',
    when: [
      'bond0 에 IP 를 넣었는데 게이트웨이 ping 이 Destination Host Unreachable 일 때',
      '본딩은 up 인데 외부로 나가지 않을 때',
    ],
    before: [
      { text: '네트워크 담당자에게 받은 정보(IP, 서브넷, 게이트웨이, VLAN)를 다시 확인합니다. 받은 정보가 틀린 경우가 생각보다 많습니다.' },
    ],
    steps: [
      {
        title: '본딩 자체 상태',
        why: '슬레이브 두 개가 모두 MII Status: up 이고 Currently Active Slave 가 있으면 본딩은 정상입니다.',
        code: 'cat /proc/net/bonding/bond0\nwatch -n 1 cat /proc/net/bonding/bond0   # 케이블 뺄 때 실시간',
      },
      {
        title: 'IP·라우트 확인',
        why: 'default via 줄이 없거나 게이트웨이가 내 서브넷 밖이면 밖으로 못 나갑니다.',
        code: 'ip -br a show bond0\nip route\nnmcli -f ipv4.addresses,ipv4.gateway,ipv4.dns con show bond0',
      },
      {
        title: 'ARP 로 게이트웨이가 보이는지',
        why: 'FAILED 면 게이트웨이까지 2계층에서 닿지 않는 것입니다. IP 대역이나 VLAN 이 틀렸을 가능성이 큽니다.',
        code: 'ping -c 3 192.0.2.1\nip neigh show',
        expect: '게이트웨이 항목이 REACHABLE',
      },
      {
        title: '선 위에 무엇이 흐르는지 보기',
        why: '다른 대역의 ARP 요청이 보이면 포트가 예상과 다른 VLAN 에 있다는 단서입니다. 그 대역 정보를 네트워크 담당자와 맞춰 봅니다.',
        code: 'tcpdump -ni bond0 arp -c 20',
      },
      {
        title: '게이트웨이나 IP 고치고 다시 올리기',
        why: '설정을 바꾼 뒤 연결을 다시 올려야 적용됩니다.',
        code: 'nmcli con mod bond0 ipv4.addresses 192.0.2.20/24 ipv4.gateway 192.0.2.1\nnmcli con up bond0',
      },
    ],
    verify: [
      { text: '게이트웨이, 외부 IP, 이름 순으로 확인합니다.', code: 'ping -c 3 192.0.2.1\nping -c 3 8.8.8.8\nping -c 3 example.com' },
      { text: '케이블을 하나씩 빼며 Active Slave 가 바뀌고 ping 이 이어지는지 시험합니다.', code: 'cat /proc/net/bonding/bond0 | grep -E "Active Slave|MII Status"' },
    ],
    rollback: [
      { text: '본딩을 지우고 단일 NIC 로 돌아갑니다.', code: 'nmcli con delete bond0 bond0-port1 bond0-port2\nnmcli con up ens192' },
    ],
    pitfalls: [
      'ESXi 위 VM 에서 본딩을 시험할 때는 포트 그룹 보안 설정(MAC 주소 변경, 위조 전송)을 허용해야 장애 전환이 됩니다.',
      'active-backup 은 스위치 설정이 필요 없지만 802.3ad(LACP)는 스위치에서도 포트를 묶어야 합니다.',
      '테스트한다고 firewalld 를 끄고 setenforce 0 을 한 채로 두면 보안 점검에서 그대로 지적됩니다. 원인을 찾으면 다시 켭니다.',
      '주 NIC 를 정하려면 bond.options 에 primary=<NIC> 를 넣습니다.',
    ],
    related: { learn: ['linux-port-check-ss', 'linux-firewall-basics'], tools: ['subnet'] },
  },

  {
    ...F,
    slug: 'proxmox-homelab-setup',
    title: 'Proxmox 홈랩 처음 설정: 무료 저장소, 메모리 제한, 사용자 권한, ISO 올리기',
    desc: '미니 PC 에 Proxmox VE 를 설치한 직후 하는 설정입니다. 유료 저장소 오류를 없애고, ZFS 가 메모리를 다 쓰지 않게 하고, 다른 사람에게 VM 만 쓸 수 있는 계정을 줍니다.',
    area: 'homelab',
    minutes: 30,
    risk: 'low',
    env: 'Proxmox VE 8 (Debian 12 기반)',
    when: [
      'Proxmox 를 막 설치해 apt update 에서 401 오류가 날 때',
      '가족·친구에게 VM 하나만 관리하게 하고 싶을 때',
    ],
    before: [
      { text: '웹 화면(https://<IP>:8006)과 SSH 로 root 접속이 되는지 확인합니다.' },
      { text: '버전을 확인합니다. 9 버전부터는 저장소 파일 형식(.sources)이 달라집니다.', code: 'pveversion' },
    ],
    steps: [
      {
        title: '유료(enterprise) 저장소 끄고 무료 저장소 켜기',
        why: '구독이 없으면 enterprise 저장소에서 401 오류가 나 업데이트가 안 됩니다. 무료(no-subscription) 저장소로 바꿉니다.',
        code: "sed -i 's/^deb/#deb/' /etc/apt/sources.list.d/pve-enterprise.list /etc/apt/sources.list.d/ceph.list\necho 'deb http://download.proxmox.com/debian/pve bookworm pve-no-subscription' > /etc/apt/sources.list.d/pve-no-subscription.list\napt update && apt full-upgrade",
      },
      {
        title: 'ZFS 메모리(ARC) 상한 정하기',
        why: 'ZFS 는 기본으로 메모리 절반까지 캐시로 씁니다. 메모리가 작은 미니 PC 에서는 VM 에 줄 메모리가 모자라 보입니다.',
        code: 'echo "options zfs zfs_arc_max=4294967296" > /etc/modprobe.d/zfs.conf   # 4GB\nupdate-initramfs -u -k all\nreboot',
      },
      {
        title: '일반 사용자 만들고 VM 하나만 권한 주기',
        why: '역할(Role)을 경로(Path)에 붙여 권한을 줍니다. / 에 주면 데이터센터 전체가 보이므로, 특정 VM 경로(/vms/101)에만 줍니다.',
        code: 'pveum user add friend@pve\npveum passwd friend@pve\npveum acl modify /vms/101 --users friend@pve --roles PVEVMUser\npveum acl modify /storage/local --users friend@pve --roles PVEDatastoreUser',
      },
      {
        title: 'ISO 올리기',
        why: '웹 화면의 local > ISO Images > Upload 와 같은 위치입니다. 큰 파일은 scp 로 바로 넣는 게 빠릅니다.',
        code: 'scp Rocky-9-x86_64-dvd.iso root@192.0.2.60:/var/lib/vz/template/iso/',
      },
    ],
    verify: [
      { text: '업데이트 오류가 없는지 봅니다.', code: 'apt update' },
      { text: 'ARC 상한이 적용됐는지 봅니다.', code: 'grep -E "^c_max" /proc/spl/kstat/zfs/arcstats' },
      { text: '새 계정으로 로그인해 VM 101 만 보이는지 확인합니다 (Realm: Proxmox VE authentication server).' },
    ],
    rollback: [
      { text: '저장소 설정을 되돌리고, 권한을 지웁니다.', code: 'rm /etc/apt/sources.list.d/pve-no-subscription.list\nsed -i \'s/^#deb/deb/\' /etc/apt/sources.list.d/pve-enterprise.list\npveum acl delete /vms/101 --users friend@pve --roles PVEVMUser' },
    ],
    pitfalls: [
      '로그인 화면의 Realm 을 Linux PAM 으로 두면 @pve 계정은 로그인이 안 됩니다.',
      'VM 안에서 ISO 를 로컬 저장소로 쓰려면 VM 의 CD/DVD 에 ISO 를 연결한 뒤 VM 안에서 mount /dev/sr0 로 붙입니다.',
      '중첩 가상화(VM 안에 ESXi·Hyper-V)를 하려면 VM 의 CPU 종류를 host 로 바꿉니다: qm set <VMID> --cpu host',
    ],
    related: { learn: [], tools: [] },
  },

  {
    ...F,
    slug: 'nas-exposure-check',
    title: '외부에 열어 둔 NAS·홈서버 침해 흔적 점검',
    desc: '포트포워딩으로 오래 열어 둔 TrueNAS 같은 홈서버가 털리지 않았는지 확인하는 순서입니다. 열린 포트, 로그인 기록, 계정·키, 자동 실행, 수상한 프로세스를 차례로 봅니다.',
    area: 'homelab',
    minutes: 40,
    risk: 'low',
    env: 'TrueNAS SCALE·일반 리눅스 홈서버',
    when: [
      'NAS 관리 화면이나 SSH 를 포트포워딩으로 외부에 열어 둔 적이 있을 때',
      'CPU 사용량이 이유 없이 높거나 모르는 파일이 보일 때',
    ],
    before: [
      { text: '공유기의 포트포워딩 목록을 캡처합니다. 무엇을 열었는지가 점검 범위입니다.' },
      { text: '중요한 데이터는 점검 전에 외부 디스크로 한 번 더 백업합니다.' },
    ],
    steps: [
      {
        title: '밖에서 보이는 포트 확인',
        why: '집 밖(휴대폰 핫스팟 등)에서 내 공인 IP 를 검사해야 실제로 열린 포트가 보입니다.',
        code: 'nmap -Pn -p- <공인 IP>\n# 서버 안에서 듣는 포트\nss -tlnp',
      },
      {
        title: '로그인 기록',
        why: '모르는 IP 에서 성공한 로그인이 있으면 침해로 보고 대응합니다. 실패 기록이 많으면 대입 공격을 받고 있다는 뜻입니다.',
        code: 'last -a | head -30\nlastb -a | head -30\ngrep -i "failed password" /var/log/auth.log | tail',
      },
      {
        title: '계정과 SSH 키',
        why: '공격자는 다시 들어오려고 계정이나 키를 심어 둡니다. UID 0 계정이 root 하나뿐인지, 모르는 키가 없는지 봅니다.',
        code: "awk -F: '$3==0' /etc/passwd\ncat /root/.ssh/authorized_keys /home/*/.ssh/authorized_keys 2>/dev/null",
      },
      {
        title: '자동 실행과 수상한 파일',
        why: '재부팅해도 살아남도록 cron, systemd, 컨테이너에 숨기는 경우가 많습니다.',
        code: 'crontab -l; ls -la /etc/cron.* /var/spool/cron/crontabs 2>/dev/null\nsystemctl list-unit-files --state=enabled | head -40\ndocker ps -a\nls -la /tmp /var/tmp /dev/shm',
      },
      {
        title: '프로세스와 외부 연결',
        why: '채굴 프로그램은 CPU 를 계속 많이 쓰고, 원격 조종 프로그램은 바깥으로 연결을 유지합니다.',
        code: 'top -o %CPU\nss -tunap | grep ESTAB',
      },
    ],
    verify: [
      { text: '스냅샷이 몰래 지워지지 않았는지(랜섬웨어 흔적) 봅니다.', code: 'zfs list -t snapshot | tail -20' },
      { text: '관리 화면·SSH 는 외부에서 닫고 VPN(WireGuard 등)으로만 들어오게 바꾼 뒤, 다시 바깥에서 nmap 으로 확인합니다.' },
    ],
    rollback: [
      { text: '점검 자체는 바꾸는 것이 없습니다. 포트를 닫은 뒤 외부 접속이 필요한 서비스가 있으면 VPN 으로 접속하도록 안내하고, 꼭 필요한 포트만 다시 엽니다.' },
    ],
    pitfalls: [
      '침해 흔적이 나오면 지우지 말고 먼저 네트워크를 끊고 증거(로그, 파일)를 복사해 둡니다. 깨끗하게 다시 설치하는 것이 가장 안전합니다.',
      '관리 화면을 외부에 꼭 열어야 하면 기본 포트를 바꾸는 것보다 2단계 인증과 접속 IP 제한이 효과가 큽니다.',
      'lastb 는 root 권한이 필요하고, TrueNAS 웹 로그인 기록은 /var/log/middlewared.log 에 남습니다.',
    ],
    related: { learn: ['ssh-hardening', 'linux-firewall-basics'], tools: ['ports'] },
  },
  {
    ...F,
    slug: 'root-password-reset',
    title: 'root 비밀번호를 잊었거나 잠겼을 때: 콘솔에서 rd.break 로 재설정',
    desc: 'RHEL·Rocky 8/9 에서 root 로 들어갈 수 없을 때 부팅 메뉴에서 비밀번호를 다시 정하는 방법입니다. SELinux 라벨을 다시 붙이는 마지막 단계를 빼먹으면 로그인이 계속 안 됩니다.',
    area: 'incident',
    minutes: 20,
    risk: 'mid',
    env: 'RHEL·Rocky 8/9 (GRUB2, 콘솔 접근 필요)',
    when: [
      '인수인계받은 서버의 root 비밀번호를 아무도 모를 때',
      '로그인 실패가 쌓여 계정이 잠겼는데 다른 관리 계정도 없을 때',
    ],
    before: [
      { text: '서버 화면을 직접 볼 수 있어야 합니다. 물리 서버는 iLO·iDRAC 원격 콘솔, VM 은 가상화 콘솔을 엽니다. SSH 로는 할 수 없습니다.' },
      { text: '고객 서버라면 재부팅 승인을 받습니다. 서비스가 잠깐 멈춥니다.' },
      { text: 'GRUB 에 비밀번호가 걸려 있으면 이 방법이 막힙니다. 그때는 설치 ISO 의 복구 모드(Troubleshooting > Rescue)로 부팅합니다.' },
    ],
    steps: [
      {
        title: '부팅 메뉴에서 커널 줄 고치기',
        why: '재부팅해 GRUB 메뉴가 보이면 바로 e 를 누릅니다. linux 로 시작하는 줄 끝에 rd.break 를 붙이면 실제 시스템으로 넘어가기 직전 램디스크 셸에서 멈춥니다.',
        code: '# GRUB 메뉴에서 e\n# linux ... 줄 끝에 추가 (VM 콘솔이 안 보이면 console=tty0 도 함께)\nrd.break\n# Ctrl+X 로 부팅',
        expect: 'switch_root:/# 프롬프트',
      },
      {
        title: '실제 디스크를 쓰기 가능으로 붙이고 들어가기',
        why: '이 시점의 실제 루트는 /sysroot 에 읽기 전용으로 붙어 있습니다.',
        code: 'mount -o remount,rw /sysroot\nchroot /sysroot',
      },
      {
        title: '비밀번호 바꾸기',
        why: 'passwd 는 잠긴 계정도 같이 풀어 줍니다. 실패 잠금(faillock)이 걸려 있었다면 기록도 지웁니다.',
        code: 'passwd root\nfaillock --user root --reset 2>/dev/null',
      },
      {
        title: 'SELinux 라벨 다시 붙이기 예약',
        why: '램디스크에서 바꾼 /etc/shadow 는 SELinux 표시가 틀어져 있어, 이대로 부팅하면 새 비밀번호로도 로그인이 안 됩니다. 이 파일을 만들면 다음 부팅 때 전체 라벨을 다시 붙입니다.',
        code: 'touch /.autorelabel\nexit\nexit',
        expect: '라벨 작업 뒤 자동으로 한 번 더 재부팅',
      },
    ],
    verify: [
      { text: '콘솔에서 root 로 로그인합니다. 원격 접속은 정책(PermitRootLogin no)에 따라 막혀 있을 수 있습니다.' },
      { text: 'SELinux 가 정상 모드인지 봅니다.', code: 'getenforce' },
    ],
    rollback: [
      { text: '바꾼 것은 비밀번호뿐이라 되돌릴 설정은 없습니다. 새 비밀번호는 고객사 관리 대장에 등록하고, 앞으로는 root 대신 wheel 관리 계정을 하나 더 만들어 둡니다.', code: 'useradd -m admin\npasswd admin\nusermod -aG wheel admin' },
    ],
    pitfalls: [
      'touch /.autorelabel 을 빼먹는 실수가 가장 흔합니다. 이미 부팅했다면 같은 방법으로 다시 들어가 파일을 만들거나, 들어갈 수 있으면 restorecon -v /etc/shadow 를 실행합니다.',
      '라벨 작업은 파일이 많은 서버에서 수 분 이상 걸립니다. 멈춘 줄 알고 전원을 끄지 않습니다.',
      'RHEL 6·7 의 single 모드(init=/bin/bash)와 순서가 다릅니다. 인터넷 자료의 버전을 확인합니다.',
    ],
    related: { learn: ['linux-user-group-sudo'], tools: [] },
  },

  {
    ...F,
    slug: 'ssh-port-change',
    title: 'SSH 포트 바꾸기 (22 → 다른 번호): SELinux·방화벽까지 잠기지 않게',
    desc: '보안 요구로 SSH 포트를 바꿀 때 sshd 설정만 바꾸면 SELinux 와 방화벽에 막혀 접속이 끊깁니다. 새 포트로 접속을 확인한 뒤에 22 를 닫는 순서를 지킵니다.',
    area: 'security',
    minutes: 15,
    risk: 'mid',
    env: 'RHEL·Rocky 8/9 (SELinux enforcing, firewalld)',
    when: [
      '고객사 정책으로 SSH 를 22 가 아닌 포트로 열어야 할 때',
      '포트를 바꿨더니 sshd 가 안 뜨거나 접속이 안 될 때',
    ],
    before: [
      { text: '콘솔(iLO·iDRAC·VM 콘솔) 접근을 확인하고, 지금 SSH 창은 끝날 때까지 닫지 않습니다.' },
      { text: 'semanage 명령이 있는지 봅니다. 없으면 policycoreutils-python-utils 를 설치합니다.', code: 'which semanage || dnf install policycoreutils-python-utils' },
    ],
    steps: [
      {
        title: '새 포트를 22 와 함께 열기',
        why: '처음에는 22 를 남겨 둡니다. 새 포트가 안 되더라도 지금 방식으로 다시 들어올 수 있습니다.',
        code: "cp -p /etc/ssh/sshd_config /etc/ssh/sshd_config.bak\nprintf 'Port 22\\nPort 2222\\n' > /etc/ssh/sshd_config.d/00-port.conf",
      },
      {
        title: 'SELinux 에 새 포트 등록',
        why: 'SELinux 는 sshd 가 ssh_port_t 로 표시된 포트만 쓰게 합니다. 등록하지 않으면 sshd 가 "Permission denied" 로 시작하지 못합니다.',
        code: 'semanage port -a -t ssh_port_t -p tcp 2222\nsemanage port -l | grep ssh_port_t',
        expect: 'ssh_port_t tcp 2222, 22',
      },
      {
        title: '방화벽 열기',
        why: 'firewalld 의 ssh 서비스는 22 만 엽니다. 새 포트를 따로 엽니다.',
        code: 'firewall-cmd --permanent --add-port=2222/tcp\nfirewall-cmd --reload',
      },
      {
        title: '검사 후 재시작',
        why: '문법이 틀리면 재시작이 실패해 새 접속이 모두 막힙니다.',
        code: 'sshd -t && systemctl restart sshd\nss -tnlp | grep sshd',
        expect: '22 와 2222 모두 LISTEN',
      },
      {
        title: '새 창에서 새 포트로 접속한 뒤 22 닫기',
        why: '새 포트로 들어가지는 것을 확인한 다음에만 22 를 지웁니다.',
        code: "ssh -p 2222 admin@192.0.2.20\n# 확인되면\nprintf 'Port 2222\\n' > /etc/ssh/sshd_config.d/00-port.conf\nfirewall-cmd --permanent --remove-service=ssh && firewall-cmd --reload\nsshd -t && systemctl restart sshd",
      },
    ],
    verify: [
      { text: '실제 적용값과 열린 포트를 확인합니다.', code: 'sshd -T | grep -i ^port\nfirewall-cmd --list-all | grep -E "services|ports"' },
      { text: '22 로는 접속이 거절되는지 확인합니다.', code: 'ssh -p 22 admin@192.0.2.20' },
    ],
    rollback: [
      { text: '콘솔에서 추가한 파일을 지우고 22 를 다시 엽니다.', code: 'rm -f /etc/ssh/sshd_config.d/00-port.conf\nfirewall-cmd --permanent --add-service=ssh && firewall-cmd --reload\nsystemctl restart sshd' },
    ],
    pitfalls: [
      '이미 다른 표시로 등록된 포트면 semanage port -a 가 실패합니다. 그때는 -m 으로 바꿉니다.',
      '접속이 안 되면 journalctl -u sshd -n 20 에서 "error: Bind to port 2222 ... Permission denied" 가 SELinux, 연결 시간 초과가 방화벽입니다.',
      'Ubuntu 24.04 는 ssh.socket 이 포트를 정하므로 systemctl daemon-reload 와 ssh.socket 재시작이 필요합니다.',
      '포트 변경은 자동 스캔을 줄일 뿐 보안 대책은 아닙니다. 키 로그인과 접속 IP 제한을 함께 둡니다.',
    ],
    related: { learn: ['ssh-hardening', 'linux-firewall-basics', 'selinux-basics-fix-not-disable'], tools: ['sshd', 'ports'] },
  },

  {
    ...F,
    slug: 'windows-server-baseline',
    title: 'Windows Server 납품 전 기본 보안 설정: 계정 정책, 감사, 로그 보관, 기본 공유',
    desc: '보안 점검 체크리스트에 자주 나오는 Windows Server 항목을 PowerShell 로 한 번에 맞추는 순서입니다. 적용 전후 정책을 내보내 증빙을 남깁니다.',
    area: 'windows',
    minutes: 40,
    risk: 'mid',
    env: 'Windows Server 2019·2022·2025 (도메인에 가입하지 않은 단독 서버)',
    when: [
      '새 Windows 서버를 고객사에 납품하기 전',
      '보안 점검 결과서의 Windows 항목을 조치할 때',
    ],
    before: [
      { text: '관리자 PowerShell 을 열고, 지금 보안 정책을 파일로 내보냅니다 (작업 전 증빙).', code: 'secedit /export /cfg C:\\secpol_before.inf' },
      { text: '도메인에 가입된 서버라면 그룹 정책이 로컬 설정을 덮어씁니다. 도메인 관리자와 먼저 상의합니다.' },
      { text: 'Administrator 말고 쓸 관리자 계정이 있는지 확인합니다. 잠금 정책을 걸기 전에 필요합니다.' },
    ],
    steps: [
      {
        title: '관리자 계정 만들고 Guest 끄기',
        why: '기본 Administrator 이름은 공격 대상이 되므로 따로 관리자 계정을 두고, Guest 는 끕니다. 비밀번호는 창에 직접 입력합니다.',
        code: 'New-LocalUser opsadmin -Password (Read-Host -AsSecureString "PW")\nAdd-LocalGroupMember Administrators opsadmin\nDisable-LocalUser Guest',
      },
      {
        title: '비밀번호와 계정 잠금 정책',
        why: '점검표 기준(예: 9자 이상, 90일, 5회 실패 잠금)에 맞춥니다. 숫자는 고객 기준이 있으면 그 값을 씁니다.',
        code: 'net accounts /minpwlen:9 /maxpwage:90 /minpwage:1 /uniquepw:4\nnet accounts /lockoutthreshold:5 /lockoutduration:30 /lockoutwindow:30\nnet accounts',
      },
      {
        title: '로그온 감사와 이벤트 로그 크기',
        why: '사고가 나면 누가 언제 로그인했는지가 가장 먼저 필요합니다. 로그가 금방 덮어써지지 않게 크기를 늘리고 가득 차면 보관하게 합니다.',
        code: 'auditpol /set /category:"{69979850-797A-11D9-BED3-505054503030}" /success:enable /failure:enable\nauditpol /set /category:"{69979849-797A-11D9-BED3-505054503030}" /success:enable /failure:enable\n"Security","System","Application" | % { wevtutil sl $_ /ms:1073741824 /rt:true /ab:true }',
      },
      {
        title: '마지막 사용자 이름 숨김, 기본 공유 끄기',
        why: '로그인 화면에 계정 이름이 보이지 않게 하고, C$ 같은 관리 공유가 자동으로 생기지 않게 합니다(재부팅 후 적용).',
        code: '$p="HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System"\nSet-ItemProperty $p DontDisplayLastUserName 1\nNew-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" AutoShareServer -Value 0 -PropertyType DWord -Force',
      },
      {
        title: '방화벽 켜기와 불필요한 기능 확인',
        why: '설치 중 꺼 둔 방화벽을 다시 켭니다. SNMP·Telnet·FTP 같은 기능이 깔려 있으면 쓰는지 확인하고 지웁니다.',
        code: 'Set-NetFirewallProfile -All -Enabled True\nGet-WindowsFeature *SNMP*, *Telnet*, *FTP*, Web-Server | Where Installed',
      },
    ],
    verify: [
      { text: '적용 후 정책을 내보내 전후를 비교합니다.', code: 'secedit /export /cfg C:\\secpol_after.inf\nCompare-Object (Get-Content C:\\secpol_before.inf) (Get-Content C:\\secpol_after.inf)' },
      { text: '재부팅 뒤 기본 공유가 사라졌는지 봅니다 (IPC$ 는 남는 것이 정상).', code: 'Get-SmbShare' },
      { text: '새 관리자 계정으로 원격 데스크톱 로그인이 되는지 확인합니다.' },
    ],
    rollback: [
      { text: '내보내 둔 이전 정책을 다시 적용합니다. 레지스트리 값은 따로 되돌립니다.', code: 'secedit /configure /db C:\\Windows\\security\\local.sdb /cfg C:\\secpol_before.inf\nRemove-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" AutoShareServer' },
    ],
    pitfalls: [
      '잠금 정책은 Administrator 에도 적용될 수 있습니다. 대입 공격으로 관리자까지 잠기면 콘솔로만 들어갈 수 있으니 관리자 계정을 둘 둡니다.',
      'auditpol 의 이름 지정(/category:"로그온/로그오프")은 OS 언어에 따라 다릅니다. GUID 를 쓰면 한글·영문 서버 모두 같은 명령이 됩니다.',
      '공개된 점검 스크립트를 쓸 때는 Set-ExecutionPolicy -Scope Process Bypass 로 이 창에서만 허용하고, 받은 파일은 Unblock-File 로 차단을 풉니다.',
    ],
    related: { learn: [], tools: [] },
  },

  {
    ...F,
    slug: 'windows-remote-access',
    title: 'Windows Server 원격 데스크톱·SSH 접속이 안 될 때: 켜기와 원인 가르기',
    desc: '설치 직후의 Windows Server 에 원격 데스크톱(RDP)과 OpenSSH 를 켜고, 그래도 안 되면 서버 서비스·방화벽·네트워크 중 어디서 막혔는지 순서대로 확인합니다.',
    area: 'windows',
    minutes: 20,
    risk: 'low',
    env: 'Windows Server 2022·2025 (물리 서버 또는 VM)',
    when: [
      '서버 관리자에서 원격 데스크톱을 켰는데도 접속이 안 될 때',
      'PuTTY·MobaXterm 으로 Windows 서버에 SSH 접속하고 싶을 때',
    ],
    before: [
      { text: '서버 콘솔(iLO·VM 콘솔)로 관리자 로그인을 해 둡니다. 아래 명령은 서버의 관리자 PowerShell 에서 칩니다.' },
      { text: '서버 IP 와 내 PC IP 가 같은 대역인지, 아니면 라우팅이 되는지 확인합니다.', code: 'ipconfig' },
    ],
    steps: [
      {
        title: '원격 데스크톱 켜기와 방화벽 규칙',
        why: '방화벽 규칙 그룹을 이름("원격 데스크톱")으로 지정하면 영문 서버에서 안 맞습니다. 그룹 ID 로 지정하면 언어와 상관없이 동작합니다.',
        code: 'Set-ItemProperty "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server" -Name fDenyTSConnections -Value 0\nEnable-NetFirewallRule -Group "@FirewallAPI.dll,-28752"',
      },
      {
        title: 'OpenSSH 서버 켜기',
        why: 'Windows Server 2025 에는 OpenSSH 서버가 들어 있지만 꺼져 있습니다. 이전 버전은 기능을 먼저 추가합니다.',
        code: "Get-WindowsCapability -Online | Where-Object Name -like 'OpenSSH.Server*'\n# State 가 NotPresent 면\nAdd-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0\nStart-Service sshd\nSet-Service sshd -StartupType Automatic\nif (!(Get-NetFirewallRule -Name 'OpenSSH-Server-In-TCP' -ErrorAction SilentlyContinue)) { New-NetFirewallRule -Name sshd-in -DisplayName 'OpenSSH Server' -Protocol TCP -LocalPort 22 -Action Allow }",
      },
      {
        title: '서버 안에서 듣고 있는지',
        why: '여기서 안 보이면 서비스 문제, 보이면 그 바깥(방화벽·네트워크) 문제입니다.',
        code: 'Get-Service TermService, sshd\nnetstat -ano | findstr ":3389 :22"',
        expect: '둘 다 Running, 0.0.0.0:3389 와 0.0.0.0:22 LISTENING',
      },
      {
        title: '내 PC 에서 포트까지 닿는지',
        why: 'ping 은 막혀 있어도 포트는 열려 있을 수 있습니다. 포트로 직접 시험합니다.',
        code: 'Test-NetConnection 192.0.2.60 -Port 3389\nTest-NetConnection 192.0.2.60 -Port 22',
        expect: 'TcpTestSucceeded : True',
      },
    ],
    verify: [
      { text: 'mstsc 로 원격 데스크톱, PuTTY 로 22 번 접속을 확인합니다. 파일은 원격 데스크톱의 "로컬 리소스 > 드라이브" 로 내 PC 드라이브를 붙여 옮길 수 있습니다.' },
    ],
    rollback: [
      { text: '원격 접속을 다시 막을 때입니다.', code: 'Set-ItemProperty "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server" -Name fDenyTSConnections -Value 1\nStop-Service sshd; Set-Service sshd -StartupType Disabled' },
    ],
    pitfalls: [
      'TcpTestSucceeded 가 False 인데 서버는 LISTENING 이면 원인은 방화벽 프로필(공용 네트워크로 잡힘)이나 중간 장비입니다. 원인 확인용으로만 잠깐 Set-NetFirewallProfile -All -Enabled False 로 시험하고 바로 다시 켭니다.',
      'VM 이면 가상 NIC 가 연결 안 됨 상태이거나 다른 포트 그룹·VLAN 에 붙어 있지 않은지 봅니다.',
      '게이트웨이가 비어 있으면 같은 대역에서는 되고 다른 대역에서는 안 됩니다.',
      '원격 데스크톱 사용자 그룹에 없는 일반 계정은 연결 후 거부됩니다.',
    ],
    related: { learn: [], tools: ['ports'] },
  },

  {
    ...F,
    slug: 'windows-update-repair',
    title: '인터넷은 되는데 Windows Update 가 안 될 때: 정책·프록시 확인과 구성 요소 초기화',
    desc: 'ping 과 웹은 되는데 업데이트 검색이 실패하거나 멈출 때 확인하는 순서입니다. 그룹 정책(WSUS 지정), 프록시, 업데이트 캐시 손상을 차례로 봅니다.',
    area: 'windows',
    minutes: 30,
    risk: 'low',
    env: 'Windows Server 2019·2022·2025',
    when: [
      '업데이트 확인을 누르면 오류 코드(0x8024..., 0x80072...)가 나올 때',
      '다운로드가 0% 에서 오래 멈춰 있을 때',
    ],
    before: [
      { text: '오류 코드와 화면을 캡처해 둡니다. 코드로 원인을 좁힐 수 있습니다.' },
      { text: '회사 정책으로 WSUS 를 쓰는 서버인지 담당자에게 확인합니다. 그렇다면 인터넷 업데이트가 막힌 것이 정상입니다.' },
    ],
    steps: [
      {
        title: '업데이트 서버가 정책으로 지정됐는지',
        why: 'WUServer 값이 있으면 내부 WSUS 를 바라봅니다. 그 서버가 없어졌는데 정책만 남으면 업데이트가 계속 실패합니다.',
        code: 'reg query "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate" /s',
      },
      {
        title: '프록시와 업데이트 서버 연결',
        why: '브라우저는 되는데 업데이트만 안 되면 시스템(WinHTTP) 프록시 설정이 다른 경우가 많습니다.',
        code: 'netsh winhttp show proxy\nTest-NetConnection fe2.update.microsoft.com -Port 443\nTest-NetConnection download.windowsupdate.com -Port 443',
      },
      {
        title: '관련 서비스 상태',
        why: 'BITS, 암호화 서비스가 꺼져 있으면 다운로드와 서명 확인이 안 됩니다.',
        code: 'Get-Service wuauserv, bits, cryptsvc, UsoSvc | ft Name, Status, StartType',
      },
      {
        title: '업데이트 캐시 초기화',
        why: '받다가 깨진 파일이 남아 있으면 같은 오류가 반복됩니다. 폴더 이름만 바꿔 두면 새로 받고, 문제가 생기면 이름을 되돌리면 됩니다.',
        code: 'net stop wuauserv; net stop bits; net stop cryptsvc\nren C:\\Windows\\SoftwareDistribution SoftwareDistribution.old\nren C:\\Windows\\System32\\catroot2 catroot2.old\nnet start cryptsvc; net start bits; net start wuauserv',
      },
      {
        title: '시스템 파일 점검',
        why: '구성 요소 저장소가 손상된 경우 DISM 이 Windows Update 에서 정상 파일을 받아 고칩니다.',
        code: 'DISM /Online /Cleanup-Image /RestoreHealth\nsfc /scannow',
      },
    ],
    verify: [
      { text: '설정 > Windows 업데이트에서 다시 확인하고, 업데이트 이벤트 로그를 봅니다.', code: 'Get-WinEvent -LogName Microsoft-Windows-WindowsUpdateClient/Operational -MaxEvents 10 | ft TimeCreated, Id, Message -Wrap' },
    ],
    rollback: [
      { text: '이름을 바꾼 폴더는 업데이트가 정상인 것을 확인한 뒤 지웁니다. 되돌릴 때는 서비스를 멈추고 이름을 원래대로 바꿉니다.', code: 'net stop wuauserv; net stop bits; net stop cryptsvc\nRemove-Item C:\\Windows\\SoftwareDistribution -Recurse -Force\nren C:\\Windows\\SoftwareDistribution.old SoftwareDistribution\nnet start cryptsvc; net start bits; net start wuauserv' },
    ],
    pitfalls: [
      '폐쇄망이거나 업데이트 서버에 닿을 수 없으면 이 절차로는 해결되지 않습니다. MSU 파일을 받아 직접 설치합니다 (폐쇄망 패치 절차서).',
      '초기화 뒤 첫 검색은 오래 걸립니다. 기록 화면이 비어 보이는 것은 정상입니다.',
      '정책 값을 지울 때는 담당자 확인 후에 합니다. 다음 그룹 정책 갱신 때 다시 생길 수 있습니다.',
    ],
    related: { learn: [], tools: ['hash'] },
  },

  {
    ...F,
    slug: 'nginx-upload-413',
    title: '파일 올리면 413 Request Entity Too Large: nginx 와 Spring Boot 크기 제한 맞추기',
    desc: '동영상이나 큰 첨부를 올릴 때 413 이 나는 원인과 고치는 순서입니다. nginx 기본 한도(1MB)와 Spring Boot 업로드 한도를 같은 값으로 맞추고, 프록시 시간 초과도 함께 봅니다.',
    area: 'web',
    minutes: 15,
    risk: 'low',
    env: 'nginx 리버스 프록시 + Spring Boot 3',
    when: [
      '작은 파일은 올라가는데 큰 파일만 413 이 날 때',
      '413 은 사라졌는데 큰 파일에서 500 이나 504 가 날 때',
    ],
    before: [
      { text: '413 을 누가 돌려주는지 봅니다. 응답의 Server 헤더나 오류 페이지 모양이 nginx 면 nginx 한도, 앱의 JSON 오류면 Spring 한도입니다.', code: 'curl -sI -X POST https://example.com/api/upload | head -3' },
      { text: '서비스에서 허용할 최대 크기를 정합니다. 무작정 크게 열면 디스크와 메모리를 쉽게 채울 수 있습니다.' },
    ],
    steps: [
      {
        title: 'nginx 한도 늘리기',
        why: 'client_max_body_size 기본값은 1m 입니다. 업로드 경로에만 크게 주는 것이 안전합니다.',
        code: 'location /api/upload {\n    client_max_body_size 500m;\n    proxy_request_buffering off;\n    proxy_read_timeout 300s;\n    proxy_pass http://127.0.0.1:8080;\n}',
      },
      {
        title: '검사 후 reload',
        why: '문법 오류가 있으면 reload 가 적용되지 않습니다.',
        code: 'sudo nginx -t && sudo systemctl reload nginx',
      },
      {
        title: 'Spring Boot 업로드 한도',
        why: '기본값은 파일 1MB, 요청 10MB 입니다. nginx 를 늘려도 앱에서 MaxUploadSizeExceededException 이 납니다.',
        code: 'spring.servlet.multipart.max-file-size=500MB\nspring.servlet.multipart.max-request-size=500MB',
      },
      {
        title: '앱 재시작',
        why: '설정 파일 변경은 재시작해야 반영됩니다.',
        code: 'sudo systemctl restart myapp\njournalctl -u myapp -n 20 --no-pager',
      },
    ],
    verify: [
      { text: '한도 근처 크기의 시험 파일로 올려 봅니다.', code: 'truncate -s 400M /tmp/test.bin\ncurl -s -o /dev/null -w "%{http_code}\\n" -F "file=@/tmp/test.bin" https://example.com/api/upload' },
      { text: 'nginx 오류 로그에 client intended to send too large body 가 더 없는지 봅니다.', code: 'sudo grep "too large body" /var/log/nginx/error.log | tail -3' },
    ],
    rollback: [
      { text: '바꾼 줄을 지우거나 이전 값으로 돌리고 reload·재시작합니다.', code: 'sudo nginx -t && sudo systemctl reload nginx\nsudo systemctl restart myapp' },
    ],
    pitfalls: [
      'Cloudflare 같은 프록시를 앞에 두면 그쪽 한도(무료 요금제 100MB)가 먼저 걸립니다.',
      '413 이 사라진 뒤 504 가 나면 업로드 시간이 proxy_read_timeout 을 넘은 것입니다.',
      '도커로 nginx 를 돌리면 컨테이너 안 설정 파일을 고쳐야 하고, 볼륨으로 붙인 파일인지 확인합니다.',
    ],
    related: { learn: ['nginx-502-503-504', 'nginx-reverse-proxy-https'], tools: [] },
  },

  {
    ...F,
    slug: 'fstab-emergency-mode',
    title: 'fstab 한 줄 실수로 응급 모드(emergency mode)에 빠졌을 때: 콘솔에서 살리기',
    desc: '디스크를 붙이고 /etc/fstab 에 줄을 넣은 뒤 재부팅했더니 "You are in emergency mode" 화면에서 멈출 때 되살리는 순서입니다. 다음부터 같은 일이 없게 넣기 전 검사하는 방법도 함께 정리합니다.',
    area: 'incident',
    minutes: 20,
    risk: 'mid',
    env: 'RHEL·Rocky 8/9 (systemd), 콘솔 접근 필요',
    when: [
      '재부팅 뒤 "Give root password for maintenance (or press Control-D to continue)" 화면이 나올 때',
      '디스크를 빼거나 LUN 매핑을 바꾼 뒤 부팅이 멈출 때',
    ],
    before: [
      { text: 'iLO·iDRAC·VM 콘솔을 엽니다. SSH 는 아직 올라오지 않은 상태입니다.' },
      { text: 'root 비밀번호가 필요합니다. 모르면 root 비밀번호 재설정 절차서(rd.break)로 먼저 들어갑니다.' },
    ],
    steps: [
      {
        title: 'root 로 들어가 원인 줄 찾기',
        why: 'systemd 가 어떤 마운트에서 실패했는지 로그에 남깁니다. 보통 UUID 오타, 없는 장치, 파일시스템 종류 틀림 중 하나입니다.',
        code: 'journalctl -xb | grep -iE "mount|timed out|dependency failed" | tail -20\ncat /etc/fstab',
        expect: 'Timed out waiting for device /dev/disk/by-uuid/... 또는 mount: wrong fs type',
      },
      {
        title: '루트를 쓰기 가능으로',
        why: '응급 모드에서는 루트가 읽기 전용일 수 있어 fstab 을 저장할 수 없습니다.',
        code: 'mount -o remount,rw /',
      },
      {
        title: '문제 줄을 주석 처리',
        why: '지우지 않고 주석으로 남겨 두면 원인을 고친 뒤 되살리기 쉽습니다.',
        code: 'cp -p /etc/fstab /etc/fstab.bak\nvi /etc/fstab      # 문제 줄 맨 앞에 #',
      },
      {
        title: '실제 장치와 UUID 확인',
        why: '디스크를 다시 붙여 쓰려면 지금 장치의 UUID 와 파일시스템 종류를 확인해 줄을 고칩니다.',
        code: 'lsblk -f\nblkid',
      },
      {
        title: '검사하고 재부팅',
        why: 'findmnt --verify 는 fstab 의 문법, 없는 장치, 틀린 종류를 부팅 전에 잡아 줍니다.',
        code: 'systemctl daemon-reload\nfindmnt --verify\nmount -a\nreboot',
        expect: 'findmnt --verify 결과에 오류 없음 (0 parse errors, 0 errors)',
      },
    ],
    verify: [
      { text: '부팅 뒤 마운트 상태를 봅니다.', code: 'findmnt -s\ndf -h' },
    ],
    rollback: [
      { text: '고친 fstab 이 또 문제면 백업으로 되돌리고 그 줄만 주석으로 둡니다.', code: 'cp -p /etc/fstab.bak /etc/fstab' },
    ],
    pitfalls: [
      '데이터 디스크 줄에는 nofail 을 붙이면 디스크가 없어도 부팅은 끝까지 갑니다. 단, 앱이 빈 폴더에 데이터를 쓰기 시작할 수 있으니 서비스 쪽에 마운트 의존성(RequiresMountsFor=)을 둡니다.',
      'iSCSI·NFS 처럼 네트워크가 있어야 붙는 장치는 _netdev 를 붙입니다.',
      '/dev/sdb 같은 이름은 디스크를 추가·교체하면 바뀝니다. fstab 에는 UUID 나 /dev/mapper 이름을 씁니다.',
      'fstab 을 고친 뒤에는 재부팅 전에 반드시 mount -a 와 findmnt --verify 로 검사합니다.',
    ],
    related: { learn: [], tools: ['fstab'] },
  },

  {
    ...F,
    slug: 'multipath-san-lun',
    title: 'SAN LUN 을 리눅스에 붙이기: 스캔, multipath, LVM, 마운트',
    desc: '스토리지에서 LUN 매핑을 마친 뒤 리눅스 서버에서 새 디스크를 인식시키고, 경로 여러 개를 multipath 장치 하나로 묶어 파일시스템을 올리는 순서입니다.',
    area: 'storage',
    minutes: 40,
    risk: 'high',
    env: 'RHEL·Rocky 8/9, FC 또는 iSCSI 로 연결된 HPE MSA·3PAR 등',
    when: [
      '스토리지 담당이 LUN 매핑을 끝냈다고 알려 왔을 때',
      'lsblk 에 같은 크기의 디스크가 여러 개(sdb, sdc, sdd, sde) 보일 때',
    ],
    before: [
      { text: 'LUN 의 WWN(WWID), 크기, 매핑된 호스트 이름을 스토리지 쪽에서 받아 둡니다.' },
      { text: '서버 HBA 의 WWPN 이 스토리지에 등록된 값과 같은지 확인합니다.', code: 'cat /sys/class/fc_host/host*/port_name' },
      { text: 'multipath 패키지가 있는지 봅니다. 폐쇄망이면 미리 반입합니다.', code: 'rpm -q device-mapper-multipath' },
    ],
    steps: [
      {
        title: 'multipath 켜기',
        why: 'mpathconf 가 기본 설정 파일을 만들고 서비스를 켭니다. user_friendly_names 를 켜면 mpatha 같은 짧은 이름이 붙습니다.',
        code: 'mpathconf --enable --with_multipathd y --user_friendly_names y\nsystemctl status multipathd',
      },
      {
        title: '새 LUN 스캔',
        why: '재부팅 없이 HBA 에 새 LUN 을 다시 찾게 합니다. rescan-scsi-bus.sh 는 sg3_utils 패키지에 있습니다.',
        code: 'rescan-scsi-bus.sh\n# 없으면\nfor h in /sys/class/scsi_host/host*; do echo "- - -" > $h/scan; done\nlsblk',
        expect: '같은 크기의 새 sd 장치가 경로 수만큼 보임',
      },
      {
        title: '경로가 하나로 묶였는지 확인',
        why: '같은 WWID 의 디스크들이 mpath 장치 하나 아래로 들어가야 합니다. 경로 상태가 active ready 인지 봅니다.',
        code: 'multipath -ll',
        expect: 'mpatha (3600c0ff000...) dm-3 HPE,MSA 2060 ... |- 1:0:0:1 sdb active ready running',
      },
      {
        title: '알아보기 쉬운 이름 붙이기 (선택)',
        why: '서버에 LUN 이 여러 개면 mpatha, mpathb 보다 용도 이름이 안전합니다.',
        code: "cat >> /etc/multipath.conf <<'EOF'\nmultipaths {\n    multipath {\n        wwid  3600c0ff000aabbccdd0011223344556677\n        alias data01\n    }\n}\nEOF\nmultipathd reconfigure\nmultipath -ll data01",
      },
      {
        title: 'LVM 과 파일시스템',
        why: '반드시 /dev/sdX 가 아니라 /dev/mapper 장치에 만듭니다. 경로 하나에 직접 쓰면 경로 장애 때 멈춥니다.',
        code: 'pvcreate /dev/mapper/data01\nvgcreate datavg /dev/mapper/data01\nlvcreate -n datalv -l 100%FREE datavg\nmkfs.xfs /dev/datavg/datalv',
      },
      {
        title: 'fstab 등록과 마운트',
        why: '검사까지 끝낸 뒤 마운트합니다.',
        code: 'mkdir -p /data\necho "/dev/mapper/datavg-datalv /data xfs defaults 0 0" >> /etc/fstab\nfindmnt --verify && mount -a\ndf -h /data',
      },
    ],
    verify: [
      { text: '경로 수와 상태를 기록해 둡니다. 가능하면 스위치나 케이블 하나를 빼 경로 장애 시험을 하고 I/O 가 계속되는지 봅니다.', code: 'multipath -ll\nmultipathd show paths' },
    ],
    rollback: [
      { text: 'LUN 을 떼어 낼 때는 역순입니다. 마운트 해제, LVM 제거, multipath 장치 정리 뒤 경로 장치를 지우고 나서 스토리지에서 매핑을 끊습니다.', code: 'umount /data\nvgchange -an datavg\nmultipath -f data01\nfor d in sdb sdc sdd sde; do echo 1 > /sys/block/$d/device/delete; done' },
    ],
    pitfalls: [
      '스토리지에서 매핑을 먼저 끊으면 서버에 죽은 경로가 남아 I/O 가 걸립니다. 떼어 낼 때는 서버 쪽을 먼저 정리합니다.',
      'multipath.conf 의 blacklist 에 로컬 부팅 디스크를 넣지 않으면 부팅 디스크까지 multipath 로 잡히는 경우가 있습니다.',
      '장비 회사가 권장하는 device 설정(path_grouping_policy 등)이 있으면 장비 문서 값을 따릅니다.',
    ],
    related: { learn: ['multipath-basics'], tools: ['fstab'] },
  },

  {
    ...F,
    slug: 'support-log-collection',
    title: '장비 회사 지원에 보낼 로그 모으기: sosreport, iLO AHS, ESXi vm-support',
    desc: '장애 원인을 하드웨어·OS 회사에 물어볼 때 처음 요구받는 로그를 한 번에 모으는 방법입니다. 고객 정보가 담기므로 보내기 전 확인할 점도 정리합니다.',
    area: 'hardware',
    minutes: 30,
    risk: 'low',
    env: 'RHEL·Rocky 8/9, HPE iLO 5·6, VMware ESXi 7·8',
    when: [
      '서버가 혼자 재부팅됐거나 멈췄는데 원인을 모를 때',
      '하드웨어 회사에 케이스를 열고 로그를 첨부해 달라는 요청을 받았을 때',
    ],
    before: [
      { text: '장애 시각을 정확히 적어 둡니다. 로그를 볼 범위가 줄어듭니다.' },
      { text: '로그를 외부로 보내도 되는지 고객사 승인을 받습니다. 폐쇄망이면 반출 절차를 따릅니다.' },
      { text: '/var/tmp 에 여유 공간이 있는지 봅니다. sosreport 는 수백 MB 가 나올 수 있습니다.', code: 'df -h /var/tmp' },
    ],
    steps: [
      {
        title: '리눅스: sos report',
        why: '설정, 로그, 하드웨어 정보, 패키지 목록을 한 파일로 묶습니다. RHEL 8 이상은 sos report 명령을 씁니다.',
        code: 'dnf install -y sos      # 없으면\nsos report --batch --case-id 01234567\nls -lh /var/tmp/sosreport-*',
        expect: '/var/tmp/sosreport-호스트명-01234567-날짜.tar.xz 와 .sha256',
      },
      {
        title: '리눅스: 멈췄던 부팅의 로그',
        why: 'journal 이 디스크에 저장되게 설정돼 있어야 이전 부팅 로그가 남습니다. 없으면 다음 장애를 위해 켜 둡니다.',
        code: 'journalctl --list-boots\njournalctl -b -1 -p warning --no-pager | tail -50\n# 저장이 안 되면\nmkdir -p /var/log/journal && systemctl restart systemd-journald',
      },
      {
        title: 'HPE 서버: iLO 의 AHS 로그',
        why: 'AHS(Active Health System) 로그는 하드웨어 오류 기록이 담겨 HPE 지원이 가장 먼저 요구합니다. iLO 웹 화면 Information > Active Health System Log 에서 기간을 정해 받습니다.',
        code: '# 웹: iLO > Information > Active Health System Log > Download\n# 명령: iLO 에 SSH 로 접속한 뒤 이벤트 기록 확인\nshow /system1/log1/record1\n# IML(통합 관리 로그)은 웹의 Integrated Management Log 에서 CSV 로 저장',
      },
      {
        title: 'ESXi: vm-support',
        why: 'ESXi 호스트의 로그와 설정을 묶습니다. vCenter 를 쓰면 vSphere Client 의 Export System Logs 로도 받을 수 있습니다.',
        code: 'vm-support -w /vmfs/volumes/datastore1\nls -lh /vmfs/volumes/datastore1/esx-*.tgz',
      },
      {
        title: '받은 파일 정리',
        why: '파일 이름에 장비·날짜를 남기고 해시를 같이 보내면 전달 중 손상 여부를 확인할 수 있습니다.',
        code: 'sha256sum /var/tmp/sosreport-*.tar.xz',
      },
    ],
    verify: [
      { text: '압축이 정상인지 목록만 열어 봅니다.', code: 'tar -tJf /var/tmp/sosreport-*.tar.xz | head' },
    ],
    rollback: [
      { text: '보낸 뒤에는 서버에 남은 로그 묶음을 지워 공간과 정보 노출을 줄입니다.', code: 'rm -f /var/tmp/sosreport-*' },
    ],
    pitfalls: [
      'sos report 에는 호스트 이름, IP, 사용자 이름이 들어갑니다. --clean 옵션으로 가린 사본을 만들 수 있지만 지원 회사가 원본을 요구하기도 하니 고객사와 먼저 정합니다.',
      'AHS 는 전체 기간을 받으면 매우 큽니다. 장애 전후 며칠로 범위를 줄입니다.',
      '디스크가 가득 찬 상태에서 sos report 를 돌리면 서비스까지 멈출 수 있습니다. 공간을 먼저 확인합니다.',
    ],
    related: { learn: ['log-analysis-grep-awk', 'tar-gzip-guide'], tools: ['hash', 'transfer'] },
  },

  {
    ...F,
    slug: 'ilo-network-setup',
    title: 'HPE iLO 관리 IP 잡기: 부팅 화면(RBSU), OS 안에서, 그리고 처음 할 보안 설정',
    desc: '새 HPE 서버의 iLO 에 관리 IP 를 넣고 원격 콘솔로 들어가는 순서입니다. 현장에 다시 오지 않으려면 납품 때 꼭 해 둘 설정입니다.',
    area: 'hardware',
    minutes: 20,
    risk: 'low',
    env: 'HPE ProLiant Gen10·Gen11 (iLO 5·6)',
    when: [
      '서버를 랙에 장착하고 관리망 케이블을 꽂은 직후',
      'iLO IP 를 몰라 원격 콘솔을 쓸 수 없을 때',
    ],
    before: [
      { text: '관리망 IP, 서브넷, 게이트웨이를 고객사에서 받습니다.' },
      { text: '서버 앞이나 위쪽에 붙은 태그에서 iLO 기본 계정(Administrator)과 비밀번호를 확인합니다.' },
      { text: 'iLO 전용 포트(서버 뒤 iLO 표시 포트)에 관리망 케이블을 꽂습니다.' },
    ],
    steps: [
      {
        title: '방법 1: 부팅 화면에서',
        why: 'OS 가 없어도 됩니다. 서버를 켜고 F9 로 System Utilities 에 들어갑니다.',
        code: '# F9 > System Configuration > iLO 5(6) Configuration Utility\n#   > Network Options\n#     DHCP Enable: OFF\n#     IP Address / Subnet Mask / Gateway IP Address 입력\n# F10 저장 > iLO 재시작 안내에 Yes',
      },
      {
        title: '방법 2: 리눅스 안에서 (hponcfg)',
        why: 'OS 가 이미 깔려 있으면 재부팅 없이 바꿀 수 있습니다. hponcfg 는 HPE 에서 받는 도구입니다.',
        code: "cat > ilo_ip.xml <<'EOF'\n<RIBCL VERSION=\"2.0\">\n <LOGIN USER_LOGIN=\"x\" PASSWORD=\"x\">\n  <RIB_INFO MODE=\"write\">\n   <MOD_NETWORK_SETTINGS>\n    <DHCP_ENABLE VALUE=\"N\"/>\n    <IP_ADDRESS VALUE=\"192.0.2.101\"/>\n    <SUBNET_MASK VALUE=\"255.255.255.0\"/>\n    <GATEWAY_IP_ADDRESS VALUE=\"192.0.2.1\"/>\n   </MOD_NETWORK_SETTINGS>\n  </RIB_INFO>\n </LOGIN>\n</RIBCL>\nEOF\nhponcfg -f ilo_ip.xml",
        expect: 'Script succeeded (iLO 가 재시작되며 1분쯤 응답 없음)',
      },
      {
        title: '접속 확인',
        why: '관리망 PC 에서 웹으로 들어가 봅니다.',
        code: 'ping 192.0.2.101\n# 브라우저: https://192.0.2.101',
      },
      {
        title: '처음 할 보안 설정',
        why: '기본 계정 비밀번호는 태그에 적혀 있어 누구나 볼 수 있습니다. 관리 계정을 새로 만들고 기본 계정 비밀번호를 바꿉니다.',
        code: '# iLO 웹 > Administration > User Administration\n#   새 관리자 계정 추가, Administrator 비밀번호 변경\n# Security > Access Settings: 쓰지 않는 IPMI over LAN 끄기\n# Network > SNTP: 시간 서버 지정 (로그 시각이 맞아야 원인 분석이 쉬움)',
      },
    ],
    verify: [
      { text: '원격 콘솔(HTML5 Integrated Remote Console)이 열리는지, 전원 버튼 제어가 되는지 봅니다.' },
      { text: '관리 대장에 iLO IP, 펌웨어 버전, 계정 담당자를 적습니다 (비밀번호는 고객 보안 규칙에 따라 따로 보관).' },
    ],
    rollback: [
      { text: '잘못 넣어 접속이 끊겼으면 F9 화면에서 다시 바꾸거나, Network Options 에서 DHCP 로 돌립니다.' },
    ],
    pitfalls: [
      'Shared Network Port(서버 NIC 공유) 모드로 돼 있으면 전용 포트에 꽂아도 응답이 없습니다. F9 화면의 Network Interface Adapter 값을 확인합니다.',
      'iLO 를 인터넷에 직접 노출하면 안 됩니다. 관리망을 분리하고 접근 IP 를 제한합니다.',
      'hponcfg XML 에 적은 비밀번호는 실행 뒤 파일과 함께 지웁니다.',
    ],
    related: { learn: [], tools: ['subnet'] },
  },

  {
    ...F,
    slug: 'xfs-repair',
    title: 'XFS 파일시스템 손상: 마운트가 안 되거나 입출력 오류가 날 때 xfs_repair',
    desc: '정전·스토리지 장애 뒤 "Structure needs cleaning", "mount: wrong fs type, bad superblock" 이 나올 때 데이터를 최대한 살리며 복구하는 순서입니다.',
    area: 'incident',
    minutes: 30,
    risk: 'high',
    env: 'RHEL·Rocky 8/9, XFS 데이터 볼륨',
    when: [
      '데이터 볼륨이 마운트되지 않고 dmesg 에 XFS 오류가 보일 때',
      '파일을 읽거나 쓸 때 Input/output error, Structure needs cleaning 이 날 때',
    ],
    before: [
      { text: '먼저 디스크·경로 자체가 정상인지 봅니다. 하드웨어가 죽어 가는데 repair 를 돌리면 더 망가집니다.', code: 'dmesg -T | grep -iE "xfs|i/o error|sd[a-z]" | tail -30\nmultipath -ll 2>/dev/null' },
      { text: '가능하면 블록 장치 전체를 다른 곳에 떠 둡니다(스냅샷, dd 이미지). 고객 데이터가 걸린 작업이라 승인을 받습니다.' },
      { text: '그 볼륨을 쓰는 서비스를 멈춥니다.' },
    ],
    steps: [
      {
        title: '마운트 해제',
        why: 'xfs_repair 는 마운트된 파일시스템에는 돌지 않습니다. 사용 중이면 무엇이 잡고 있는지 확인합니다.',
        code: 'umount /data || fuser -vm /data',
      },
      {
        title: '먼저 검사만 (-n)',
        why: '-n 은 아무것도 고치지 않고 무엇이 잘못됐는지만 보여 줍니다.',
        code: 'xfs_repair -n /dev/datavg/datalv',
      },
      {
        title: '로그 재생을 위해 한 번 마운트',
        why: '"log needs to be replayed" 라고 나오면 마운트하면서 저널을 반영하는 것이 먼저입니다. 마운트가 되면 바로 해제하고 repair 합니다.',
        code: 'mount /dev/datavg/datalv /data && umount /data',
      },
      {
        title: '복구 실행',
        why: '찾아낸 문제를 고칩니다. 끝나면 이름을 잃은 파일은 lost+found 에 들어갑니다.',
        code: 'xfs_repair /dev/datavg/datalv',
      },
      {
        title: '마지막 수단: 로그 지우기 (-L)',
        why: '마운트도 안 되고 repair 가 로그 때문에 멈출 때만 씁니다. 저널에 있던 최근 변경이 사라질 수 있어 고객 승인 뒤에 합니다.',
        code: 'xfs_repair -L /dev/datavg/datalv',
      },
    ],
    verify: [
      { text: '마운트하고 lost+found 와 주요 데이터를 확인합니다.', code: 'mount -a && df -h /data\nls -la /data/lost+found | head' },
      { text: 'DB 같은 앱은 앱 자체 점검(예: 테이블 검사)까지 해야 끝입니다.' },
    ],
    rollback: [
      { text: 'repair 는 되돌릴 수 없습니다. 미리 떠 둔 이미지나 백업에서 복원하는 것이 유일한 되돌리기입니다.' },
    ],
    pitfalls: [
      'XFS 에는 fsck 가 아무 일도 하지 않습니다(fsck.xfs 는 그냥 성공을 반환). 반드시 xfs_repair 를 씁니다.',
      '루트(/) 파일시스템은 마운트된 채 고칠 수 없습니다. 설치 ISO 의 복구 모드로 부팅해 진행합니다.',
      '-L 을 처음부터 쓰는 실수가 흔합니다. 마운트로 로그 재생을 먼저 시도합니다.',
      '같은 오류가 반복되면 파일시스템이 아니라 디스크·컨트롤러·경로 문제입니다. 하드웨어 로그를 함께 봅니다.',
    ],
    related: { learn: ['disk-full-troubleshooting', 'raid-levels-compared'], tools: [] },
  },


  {
    ...F,
    date: '2026-12-25',
    slug: 'vm-disk-grow-lvm',
    title: 'VM 디스크를 늘린 뒤 리눅스에서 용량 늘리기: growpart, pvresize, lvextend -r',
    desc: 'vCenter 에서 디스크 크기를 키웠는데 df 에는 그대로일 때, 파티션 → PV → LV → 파일시스템 순서로 재부팅 없이 늘리는 방법입니다. 새 디스크를 붙여 늘리는 방법도 함께 둡니다.',
    area: 'storage',
    minutes: 20,
    risk: 'mid',
    env: 'VMware VM, RHEL·Rocky 8/9 (LVM + XFS, ext4 도 같음)',
    when: [
      '루트(/)나 데이터 볼륨이 꽉 차서 VM 디스크를 늘려 달라는 요청을 받았을 때',
      'vCenter 에서 디스크를 키웠는데 OS 의 lsblk·df 에 반영되지 않을 때',
    ],
    before: [
      { text: '지금 구조를 기록합니다. 어떤 디스크의 몇 번 파티션이 LVM PV 인지가 핵심입니다.', code: 'lsblk\ndf -hT\npvs; vgs; lvs' },
      { text: 'VM 에 스냅샷이 있으면 vCenter 가 디스크 크기 변경을 막습니다. 스냅샷 용도를 확인하고 정리한 뒤 진행합니다(절차서 "VMware 스냅샷 정리" 참고).' },
      { text: '백업이 최근에 성공했는지 확인합니다. 늘리는 작업은 보통 안전하지만, 파티션 표를 고치는 단계가 있어 되돌릴 수단이 있어야 합니다.' },
    ],
    steps: [
      {
        title: 'vCenter 에서 디스크 크기 늘리기',
        why: 'VM 설정 편집 > 하드 디스크 크기를 키웁니다. 켜진 채로 됩니다. 줄이는 것은 VMware 도 리눅스(XFS)도 안 되므로 필요한 만큼만 늘립니다. PowerCLI 로는 아래와 같습니다(web01 은 예시 VM 이름).',
        code: "Get-HardDisk -VM web01 | Where-Object Name -eq 'Hard disk 1' | Set-HardDisk -CapacityGB 120 -Confirm:$false",
      },
      {
        title: 'OS 가 새 크기를 다시 읽게 하기',
        why: '재부팅하지 않으면 커널은 예전 크기를 그대로 알고 있습니다. 해당 디스크만 다시 읽힙니다(sda 는 예시).',
        code: 'echo 1 > /sys/class/block/sda/device/rescan\nlsblk /dev/sda',
      },
      {
        title: '파티션 끝을 디스크 끝까지 늘리기',
        why: 'growpart 는 cloud-utils-growpart 패키지에 있습니다. 폐쇄망이라 패키지가 없으면 parted 로 같은 일을 합니다. 숫자 3 은 PV 가 들어 있는 파티션 번호입니다.',
        code: 'growpart /dev/sda 3\n# growpart 가 없으면\nparted /dev/sda resizepart 3 100%\nlsblk /dev/sda',
      },
      {
        title: 'PV 늘리기',
        why: '파티션이 커져도 LVM 은 PV 크기를 따로 기억합니다. pvresize 뒤에 VG 의 여유(VFree)가 늘어난 것을 봅니다.',
        code: 'pvresize /dev/sda3\npvs; vgs',
      },
      {
        title: 'LV 와 파일시스템을 한 번에 늘리기',
        why: '-r 을 붙이면 LV 를 늘린 뒤 파일시스템(XFS 는 xfs_growfs, ext4 는 resize2fs)까지 늘려 줍니다. 빼먹으면 LV 만 커지고 df 는 그대로입니다. LV 이름은 lvs 로 확인합니다(Rocky 는 rl, RHEL 은 rhel 이 흔함).',
        code: 'lvextend -r -l +100%FREE /dev/rl/root',
      },
      {
        title: '다른 방법: 새 디스크를 붙여 늘리기',
        why: 'PV 파티션 뒤에 다른 파티션이 있거나(스왑 등) MBR 2TB 한계에 걸리면 파티션을 늘릴 수 없습니다. 이때는 새 디스크를 추가해 VG 에 넣습니다. 파티션 표를 건드리지 않아 더 안전합니다.',
        code: 'echo "- - -" > /sys/class/scsi_host/host0/scan\nlsblk\npvcreate /dev/sdb\nvgextend rl /dev/sdb\nlvextend -r -l +100%FREE /dev/rl/root',
      },
    ],
    verify: [
      { text: '파일시스템 크기가 늘었는지 봅니다.', code: 'df -hT /\nlsblk' },
      { text: '재부팅해도 그대로인지가 마지막 확인입니다. 운영 중이면 다음 정기 점검 때 재부팅으로 확인합니다.' },
    ],
    rollback: [
      { text: 'XFS 는 줄일 수 없고 VMware 디스크도 줄일 수 없습니다. 늘린 것을 되돌리는 방법은 없으니 그대로 두는 것이 정상입니다.' },
      { text: '파티션 단계에서 문제가 생겼다면 바로 재부팅하지 말고 lsblk·parted print 로 상태를 기록한 뒤 백업 복원을 준비합니다.' },
    ],
    pitfalls: [
      'lvextend 에 -r 을 빼먹고 "df 가 안 늘었다"고 헤매는 경우가 가장 흔합니다. 늦게 알았으면 xfs_growfs / 를 따로 실행하면 됩니다.',
      'MBR(msdos) 파티션 표는 2TB 를 넘길 수 없습니다. parted print 의 Partition Table 이 msdos 이고 2TB 를 넘기려면 새 디스크 방식을 씁니다.',
      '예전 설치는 확장 파티션(sda2) 안에 논리 파티션(sda5)이 들어 있기도 합니다. 이때는 바깥 sda2 를 먼저 늘리고 sda5 를 늘립니다.',
      '스냅샷이 있는 채로 디스크를 키우려 하면 vCenter 가 막습니다. 스냅샷을 정리하는 게 먼저입니다.',
    ],
    related: { learn: ['disk-full-troubleshooting'], tools: [] },
  },

  {
    ...F,
    date: '2026-12-25',
    slug: 'server-slow-triage',
    title: '서버가 느리다는 연락을 받았을 때: CPU·메모리·디스크·네트워크 중 어디인지 가르기',
    desc: 'uptime, vmstat, iostat, free, ss 로 10분 안에 병목이 어디인지 가르는 순서입니다. 재부팅으로 덮기 전에 증거부터 남깁니다.',
    area: 'incident',
    minutes: 20,
    risk: 'low',
    env: 'RHEL·Rocky 8/9, Ubuntu (sysstat 패키지)',
    when: [
      '"서버가 느리다", "화면이 안 뜬다"는 연락을 받았을 때',
      '감시 도구에서 load average 경고가 왔을 때',
    ],
    before: [
      { text: '언제부터, 무엇이 느린지 묻습니다. 서버 전체인지, 특정 화면·서비스만인지에 따라 볼 곳이 다릅니다.' },
      { text: '지금 상태를 파일로 남깁니다. 재부팅하거나 프로세스를 죽이면 원인을 다시 볼 수 없습니다.', code: 'f=/tmp/slow-$(date +%F-%H%M).txt\n{ date; uptime; free -h; df -h; top -b -n1 | head -40; } > $f\necho $f' },
    ],
    steps: [
      {
        title: '한눈에 보기: load 와 vmstat',
        why: 'load average 를 CPU 개수(nproc)와 비교합니다. vmstat 에서 r 이 CPU 개수보다 계속 크면 CPU 부족, b 와 wa 가 크면 디스크 대기, si·so 가 0 이 아니면 메모리가 모자라 스왑을 쓰는 중입니다.',
        code: 'nproc; uptime\nvmstat 1 5',
      },
      {
        title: 'CPU: 누가 쓰고 있나',
        why: '%CPU 는 코어 하나를 100% 로 셉니다(4코어면 최대 400%). 가상 머신에서 top 의 st(steal) 가 높으면 OS 안이 아니라 ESXi 호스트가 바쁜 것입니다.',
        code: "ps -eo pid,user,%cpu,%mem,etime,cmd --sort=-%cpu | head -15\ntop -b -n1 | head -5",
      },
      {
        title: '메모리: available 과 OOM',
        why: 'free 의 free 가 작은 것은 정상입니다(캐시로 씀). available 이 작고 스왑이 늘고 있으면 부족입니다. OOM killer 가 프로세스를 죽였는지도 봅니다.',
        code: "free -h\nps -eo pid,user,rss,cmd --sort=-rss | head -10\njournalctl -k --since '-2h' | grep -iE 'out of memory|killed process'",
      },
      {
        title: '디스크: 어느 장치가 밀리나',
        why: 'iostat -x 의 %util 이 100% 가깝고 r_await·w_await 가 수십 ms 이상이면 디스크가 병목입니다. pidstat -d 로 어떤 프로세스가 읽고 쓰는지 봅니다.',
        code: 'iostat -xz 1 5\npidstat -d 1 5',
      },
      {
        title: '네트워크와 의존 대상',
        why: '연결 수가 폭증했는지, 인터페이스 오류가 쌓였는지 봅니다. 앱이 느린 원인은 DB·DNS 같은 바깥인 경우가 많아 이름 풀이 시간도 잽니다.',
        code: 'ss -s\nip -s link\ntime getent hosts example.com',
      },
      {
        title: '언제부터였나: sar 기록',
        why: 'sysstat 이 켜져 있으면 10분 단위 기록이 남습니다. 문제 시작 시각과 그때 무엇이 튀었는지가 보고서의 핵심입니다. DD 는 날짜(일)입니다.',
        code: 'sar -u -f /var/log/sa/saDD\nsar -r -f /var/log/sa/saDD\nsar -d -f /var/log/sa/saDD',
      },
    ],
    verify: [
      { text: '조치 뒤(원인 프로세스 정리, 설정 변경 등) 같은 명령으로 다시 봅니다.', code: 'vmstat 1 5\niostat -xz 1 3' },
      { text: '사용자 쪽 응답 시간을 숫자로 확인합니다.', code: "curl -o /dev/null -s -w '%{time_total}\\n' http://localhost/" },
    ],
    rollback: [
      { text: '이 절차의 명령은 모두 읽기만 합니다. 프로세스를 끝낼 때는 승인을 받고 kill -15(정상 종료)부터 씁니다.' },
    ],
    pitfalls: [
      'load average 는 CPU 사용률이 아닙니다. 디스크·NFS 를 기다리는 D 상태 프로세스도 셉니다. NFS 가 멈추면 CPU 는 놀아도 load 가 수십이 됩니다.',
      '가상 머신은 OS 안만 보면 원인을 못 찾을 때가 많습니다. steal 이 높거나 디스크 대기가 크면 vCenter 에서 호스트 CPU ready, 데이터스토어 지연을 같이 봅니다.',
      '급하다고 재부팅부터 하면 원인이 사라져 같은 일이 또 납니다. 최소한 위 증거 파일은 남기고 재부팅합니다.',
      'sysstat 은 설치만 하고 켜지 않은 경우가 많습니다. 평소에 systemctl enable --now sysstat 해 두면 다음 장애 때 기록이 있습니다.',
    ],
    related: { learn: ['load-average-vmstat', 'linux-process-ps-top-kill', 'log-analysis-grep-awk', 'linux-port-check-ss', 'disk-full-troubleshooting'], tools: ['logs'] },
  },

  {
    ...F,
    date: '2026-12-25',
    slug: 'vmware-snapshot-cleanup',
    title: 'VMware 스냅샷 정리: 오래된 스냅샷 삭제와 "디스크 통합 필요" 경고 처리',
    desc: '데이터스토어가 차오르거나 VM 이 느려졌을 때, 남아 있는 스냅샷을 안전하게 지우고 통합(Consolidate)까지 마치는 순서입니다. 삭제와 되돌리기(Revert)를 헷갈리지 않는 것이 핵심입니다.',
    area: 'virt',
    minutes: 40,
    risk: 'mid',
    env: 'vSphere 7/8 (vCenter 또는 ESXi Host Client)',
    when: [
      '데이터스토어 용량 경고가 왔을 때',
      'VM 에 "가상 머신 디스크 통합이 필요합니다(Virtual machine disks consolidation is needed)" 경고가 뜰 때',
      '백업 솔루션이 지우지 못한 스냅샷이 남아 있을 때',
    ],
    before: [
      { text: '스냅샷 목록, 만든 날짜, 설명을 확인합니다. 누가 왜 만들었는지 고객에게 확인하고 지워도 된다는 답을 받습니다.' },
      { text: 'ESXi 셸에서도 볼 수 있습니다. 데이터스토어의 -000001.vmdk, -sesparse.vmdk 파일 크기로 스냅샷이 얼마나 커졌는지 가늠합니다.', code: 'vim-cmd vmsvc/getallvms\nvim-cmd vmsvc/snapshot.get <vmid>\nls -lh /vmfs/volumes/<데이터스토어>/<VM이름>/' },
      { text: '백업 작업 시간과 겹치지 않게 잡습니다. 큰 스냅샷은 지우는 동안 VM 디스크가 느려질 수 있어 업무 시간 밖이 좋습니다.' },
    ],
    steps: [
      {
        title: '스냅샷 목록과 크기 보기',
        why: '화면에서는 VM > 스냅샷 > 스냅샷 관리입니다. 여기서 누르는 버튼이 "삭제(Delete)"인지 "되돌리기(Revert)"인지 두 번 확인합니다. 되돌리기를 누르면 스냅샷 이후의 데이터가 사라집니다. PowerCLI 로 전체 VM 의 스냅샷을 한 번에 볼 수 있습니다.',
        code: 'Get-VM | Get-Snapshot | Select-Object VM, Name, Created, SizeGB | Sort-Object Created',
      },
      {
        title: '스냅샷 삭제',
        why: '삭제는 그 시점으로 돌아가는 것이 아니라, 스냅샷 동안 쌓인 변경을 원래 디스크에 합치는 일입니다. 하나만 지우거나 "모두 삭제"를 고릅니다. 셸에서는 아래 명령으로 같은 일을 합니다.',
        code: 'vim-cmd vmsvc/snapshot.removeall <vmid>\n# 하나만: vim-cmd vmsvc/snapshot.remove <vmid> <snapshotId>',
      },
      {
        title: '진행 지켜보기',
        why: '오래되어 커진 스냅샷은 수십 분에서 몇 시간 걸립니다. 최근 작업(Recent Tasks)에서 진행률을 보고, 멈춘 것처럼 보여도 취소하지 않습니다. 셸에서는 진행 중인 작업 목록으로 봅니다.',
        code: 'vim-cmd vimsvc/task_list\n# PowerCLI: Get-Task -Status Running',
      },
      {
        title: '통합(Consolidate)',
        why: '삭제가 끝났는데 "통합 필요" 경고가 남으면, 목록에서는 사라졌지만 디스크 파일이 아직 합쳐지지 않은 것입니다. 화면에서는 VM > 스냅샷 > 통합입니다.',
        code: '$vm = Get-VM web01\n$vm.ExtensionData.Runtime.ConsolidationNeeded\n$vm.ExtensionData.ConsolidateVMDisks()',
      },
      {
        title: '디스크 파일 이름 확인',
        why: 'VM 설정 편집 > 하드 디스크 > 디스크 파일이 VM이름.vmdk(번호 없는 원본)로 돌아왔는지 봅니다. 아직 -000001.vmdk 를 가리키면 정리가 덜 된 것입니다.',
        code: 'Get-HardDisk -VM web01 | Select-Object Name, Filename\n# ESXi 셸: grep -i vmdk /vmfs/volumes/<데이터스토어>/<VM이름>/<VM이름>.vmx',
      },
    ],
    verify: [
      { text: '스냅샷이 없고 통합 경고가 사라졌는지, 데이터스토어 여유가 늘었는지 봅니다.', code: 'vim-cmd vmsvc/snapshot.get <vmid>\nesxcli storage filesystem list' },
      { text: '다음 백업 작업이 정상으로 끝나는지 확인합니다. 백업이 스냅샷을 남기는 원인이었다면 백업 쪽 오류부터 고쳐야 다시 생기지 않습니다.' },
    ],
    rollback: [
      { text: '지운 스냅샷은 되돌릴 수 없습니다. 그 시점으로 돌아갈 일이 남아 있다면 지우지 않는 것이 맞습니다. 그래서 사전 확인이 이 작업의 전부입니다.' },
    ],
    pitfalls: [
      '스냅샷은 백업이 아닙니다. 원본 디스크가 깨지면 스냅샷도 같이 못 씁니다.',
      'VMware 권장은 스냅샷 하나를 72시간 넘게 두지 않는 것이고, 체인은 최대 32개지만 실무에서는 2~3개 이내로 둡니다. 오래 둘수록 커지고 지우는 시간도 길어집니다.',
      '데이터스토어가 꽉 차면 그 위의 VM 들이 멈춥니다(질문 상태로 일시 중지). 공간이 거의 없을 때는 다른 VM 을 옮기거나 불필요한 파일을 먼저 지워 여유를 만든 뒤 삭제합니다.',
      '데이터스토어 브라우저에서 -000001.vmdk 같은 델타 파일을 손으로 지우면 VM 디스크가 깨집니다. 반드시 스냅샷 관리 화면이나 vim-cmd 로 지웁니다.',
    ],
    related: { learn: ['disk-full-troubleshooting'], tools: [] },
  },
];
