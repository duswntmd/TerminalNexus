// 오류 사전 → 장애 대응 실전 상황 연결. 제목은 incident.js 의 SCENARIOS 와 같아야 한다 (content-test 가 확인).
// incident.js 는 크기가 커서 오류 화면에서 바로 불러오지 않고, 이 작은 표만 쓴다.
export const INCIDENT_BY_ERROR = {
  'no-space-left-on-device': ['disk', '주문 저장 실패'],
  'lvm-insufficient-free-space': ['lvm', '/data 가 꽉 차서 파일이 안 올라감'],
  'could-not-resolve-host': ['dns', '내부 서버 이름이 안 풀림'],
  'connection-refused': ['net', '다른 PC 에서 접속 불가'],
  'no-route-to-host': ['net', '다른 PC 에서 접속 불가'],
  'connection-timed-out': ['net', '다른 PC 에서 접속 불가'],
  'selinux-avc-denied': ['web', '웹 폴더 이동 뒤 403'],
  'nginx-permission-denied-13': ['web', '웹 폴더 이동 뒤 403'],
  'account-locked-faillock': ['lock', '계정으로 로그인 불가'],
  'wrong-fs-type': ['fstab', '재부팅 전 fstab 점검'],
  'systemd-job-failed': ['conf', '설정 바꾼 뒤 웹 서비스 안 뜸'],
  'permission-denied': ['perm', 'root 로 한 번 돌린 뒤 서비스가 안 뜸'],
  'sudoers-parse-error': ['sudo', 'sudoers 고친 뒤 아무도 sudo 가 안 됨'],
  'not-in-sudoers': ['sudo', 'sudoers 고친 뒤 아무도 sudo 가 안 됨'],
  'address-already-in-use': ['port', '점검 재부팅 뒤 홈페이지 대신 테스트 페이지가 나옴'],
  'dnf-cannot-download-repomd': ['repo', '폐쇄망 서버에 패키지 설치가 안 됨'],
  'ssh-permission-denied-publickey': ['sshkey', '배포 계정 키 로그인이 갑자기 안 됨'],
  'nginx-connect-upstream-refused': ['proxy', 'nginx 를 앞에 붙였더니 502 Bad Gateway'],
  'too-many-open-files': ['nofile', '접속이 몰리면 게이트웨이가 죽음'],
  'bad-interpreter': ['cron', '새벽 백업이 사흘째 안 생김'],
  'ssl-certificate-problem': ['cert', '홈페이지에 인증서 경고가 뜸'],
  'oom-killed-process': ['oom', '밤마다 배치가 죽어 있음'],
  'cannot-allocate-memory': ['oom', '밤마다 배치가 죽어 있음'],
  'java-heap-space': ['oom', '밤마다 배치가 죽어 있음'],
};
export const incidentShellLink = (key) => `/play/linux?cmd=${encodeURIComponent(`sudo -i; incident start ${key}`)}`;
