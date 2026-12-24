// 학습 경로: 글·절차서·연습을 "이 순서로 보면 된다"로 묶은 것. /paths 와 홈 "어디서부터 볼까요"
// step: [종류, slug, 한 줄 이유] — 종류 learn(글) · playbook(절차서) · drill(명령 연습)
// content-test 가 slug 가 모두 있는지 확인한다
export const PATHS = [
  {
    slug: 'first-server',
    title: '처음 리눅스 서버를 맡았을 때',
    desc: '인수인계 받은 서버에 처음 들어가서 상태를 보고, 계정·프로세스·포트·서비스·디스크를 손에 익히는 순서입니다.',
    level: '입문',
    steps: [
      ['drill', 'server-first-check', '들어가자마자 볼 명령을 손에 익힙니다'],
      ['learn', 'linux-user-group-sudo', '누가 무엇을 할 수 있는지부터'],
      ['learn', 'linux-process-ps-top-kill', '느릴 때 무엇이 CPU·메모리를 먹는지'],
      ['learn', 'linux-port-check-ss', '어떤 서비스가 어느 포트로 듣는지'],
      ['learn', 'systemd-service', '서비스 켜고 끄고 부팅 때 올리기'],
      ['playbook', 'new-server-setup', '새 서버 기본 설정을 한 번에'],
      ['drill', 'static-ip-nmcli', '고정 IP 를 nmcli 로'],
      ['learn', 'disk-full-troubleshooting', '디스크가 찼을 때 찾는 순서'],
    ],
  },
  {
    slug: 'security-audit',
    title: '보안 점검 지적사항 조치',
    desc: '주요정보통신기반시설 점검처럼 서버 보안 점검에서 자주 나오는 항목을 리눅스와 Windows Server 에서 조치하는 순서입니다.',
    level: '실무',
    steps: [
      ['playbook', 'linux-security-hardening', '리눅스 점검 항목 전체 흐름'],
      ['drill', 'linux-hardening-check', '조치 명령을 직접 쳐 보기'],
      ['learn', 'ssh-hardening', 'SSH 설정 항목이 왜 지적되는지'],
      ['drill', 'account-lock-policy', '계정 잠금·비밀번호 기간'],
      ['playbook', 'ssh-port-change', '포트 변경은 SELinux·방화벽까지'],
      ['learn', 'selinux-basics-fix-not-disable', 'SELinux 는 끄지 말고 고치기'],
      ['learn', 'linux-firewall-basics', '방화벽 규칙 정리'],
      ['playbook', 'windows-server-baseline', 'Windows Server 기본 보안'],
      ['drill', 'windows-baseline-ps', 'PowerShell 로 같은 조치'],
    ],
  },
  {
    slug: 'closed-network',
    title: '폐쇄망 서버 운영',
    desc: '인터넷이 안 되는 서버에 패키지를 넣고, 커널을 올리고, 시간을 맞추는 순서입니다.',
    level: '실무',
    steps: [
      ['drill', 'local-repo-iso', 'ISO 로 로컬 저장소 만들기'],
      ['playbook', 'offline-rpm-dependencies', '의존성까지 한 번에 받아 오기'],
      ['drill', 'offline-rpm-repo', '받아 온 RPM 으로 저장소 만들기'],
      ['learn', 'tar-gzip-guide', '묶어서 옮기고 푸는 법'],
      ['playbook', 'offline-kernel-patch', '커널 패치와 되돌리기'],
      ['drill', 'offline-kernel-patch', '커널 패치 명령 순서 연습'],
      ['playbook', 'closed-network-ntp', '내부 NTP 로 시간 맞추기'],
    ],
  },
  {
    slug: 'storage-disk',
    title: '스토리지·디스크 장애 대응',
    desc: 'RAID 와 LVM 기초부터 fstab 실수로 부팅이 멈췄을 때, XFS 복구, SAN multipath, 3PAR 디스크 교체까지 이어지는 순서입니다.',
    level: '실무',
    steps: [
      ['learn', 'raid-levels-compared', 'RAID 레벨별 차이'],
      ['drill', 'lvm-add-extend', '디스크 붙이고 LVM 늘리기'],
      ['drill', 'fstab-check', '재부팅 전에 fstab 검사'],
      ['playbook', 'fstab-emergency-mode', '응급 모드로 떨어졌을 때'],
      ['playbook', 'xfs-repair', 'XFS 파일시스템 복구'],
      ['learn', 'multipath-basics', '같은 디스크가 여러 개로 보이는 이유'],
      ['playbook', 'multipath-san-lun', 'SAN LUN 을 multipath 로 붙이기'],
      ['playbook', '3par-disk-replace', '3PAR 고장 디스크 교체'],
    ],
  },
  {
    slug: 'web-deploy',
    title: '웹 서비스 올리고 배포하기',
    desc: 'nginx 리버스 프록시와 HTTPS, 스프링 부트 서비스, Docker Compose 배포와 되돌리기, 자주 나는 502·413 오류까지입니다.',
    level: '입문~실무',
    steps: [
      ['learn', 'nginx-reverse-proxy-https', 'nginx 앞단 구성 이해'],
      ['drill', 'web-server-firewall', '웹 서버 설치와 방화벽'],
      ['playbook', 'nginx-config-change', '설정 바꿀 때 끊기지 않게'],
      ['playbook', 'https-certbot', '인증서 발급과 자동 갱신'],
      ['playbook', 'spring-boot-systemd', '자바 서비스를 systemd 로'],
      ['learn', 'docker-compose-basics', 'Compose 기초'],
      ['playbook', 'docker-compose-update-rollback', '업데이트와 되돌리기'],
      ['learn', 'nginx-502-503-504', '502·503·504 원인 찾기'],
      ['playbook', 'nginx-upload-413', '업로드 413 오류'],
    ],
  },
  {
    slug: 'virt-homelab',
    title: '가상화와 홈랩',
    desc: 'VMware ESXi 패치와 데이터스토어 이전, Proxmox 로 홈랩을 꾸리고 NAS 를 안전하게 여는 순서입니다.',
    level: '실무',
    steps: [
      ['playbook', 'esxi-patch-esxcli', 'ESXi 패치 절차'],
      ['drill', 'esxi-patch-esxcli', 'esxcli 명령 연습'],
      ['playbook', 'vmware-datastore-migration', '데이터스토어 옮기기'],
      ['playbook', 'proxmox-homelab-setup', 'Proxmox 설치와 기본 설정'],
      ['drill', 'proxmox-vm-cli', 'qm·vzdump 로 VM 다루기'],
      ['playbook', 'nas-exposure-check', 'NAS 를 밖에 열기 전 점검'],
    ],
  },
];

export const findPath = (slug) => PATHS.find((p) => p.slug === slug);
export const stepPath = ([kind, slug]) => `/${kind}/${slug}`;
