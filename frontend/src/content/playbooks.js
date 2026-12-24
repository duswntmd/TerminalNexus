// 실무 절차서: 실제 작업을 사전 점검 → 단계 → 확인 → 되돌리기 순서로 따라 하는 문서.
// 형식은 scripts/playbook-test.mjs 가 검사한다. 주소는 example.com 같은 예시만 쓰고 실제 서버 주소·내부 IP는 넣지 않는다.
//
// { slug, title, desc, date, area, minutes, risk('low'|'mid'|'high'), env,
//   when: [문장], before: [{ text, code? }], steps: [{ title, why, code, expect? }],
//   verify: [{ text, code? }], rollback: [{ text, code? }], pitfalls: [문장],
//   related: { learn: [글 slug], tools: [도구 id] } }

import { FIELD_PLAYBOOKS } from './playbooks-field.js';

export const PLAYBOOK_AREAS = ['server', 'security', 'web', 'deploy', 'db', 'hardware', 'storage', 'virt', 'windows', 'homelab', 'incident'];

const BASE_PLAYBOOKS = [
  {
    slug: 'new-server-setup',
    title: '새 리눅스 서버 받으면 처음 할 일: 업데이트, 작업 계정, SSH 키, 방화벽',
    desc: '클라우드나 집 서버를 처음 받았을 때 바로 하는 초기 설정입니다. 비밀번호·root 로그인을 끄면서도 스스로 잠기지 않도록 순서를 지킵니다.',
    date: '2026-12-23',
    area: 'server',
    minutes: 30,
    risk: 'mid',
    env: 'Rocky Linux 9 · Ubuntu 22.04/24.04',
    when: [
      '새 VM·클라우드 인스턴스·라즈베리파이를 처음 켰을 때',
      'root 비밀번호로만 들어가는 서버를 정리할 때',
    ],
    before: [
      { text: 'SSH가 막혀도 들어갈 길(클라우드 웹 콘솔, KVM, 모니터·키보드)을 먼저 확인합니다. SSH 설정을 바꾸다 잠기면 이 길밖에 없습니다.' },
      { text: '지금 접속한 SSH 창은 끝날 때까지 닫지 않습니다. 설정 확인은 항상 새 창으로 합니다.' },
      { text: '배포판과 버전을 확인합니다. 아래 명령은 Rocky(dnf, firewalld)와 Ubuntu(apt, ufw)를 나눠 적었습니다.', code: 'cat /etc/os-release | head -3' },
    ],
    steps: [
      {
        title: '패키지를 최신으로',
        why: '처음 받은 이미지는 몇 달 전 상태라 알려진 취약점이 그대로 있습니다. 다른 설정보다 먼저 합니다.',
        code: '# Rocky\nsudo dnf -y upgrade\n# Ubuntu\nsudo apt update && sudo apt -y upgrade',
        expect: '커널이 바뀌었다면 마지막에 재부팅이 필요합니다 (Ubuntu는 /var/run/reboot-required 파일이 생김).',
      },
      {
        title: '시간대와 호스트 이름',
        why: '로그 시각이 한국 시간이어야 장애 때 헷갈리지 않고, 프롬프트에 서버 이름이 보여야 엉뚱한 서버에서 명령을 치는 실수를 줄입니다.',
        code: 'sudo timedatectl set-timezone Asia/Seoul\nsudo hostnamectl set-hostname web01\ntimedatectl | grep -E "Time zone|synchronized"',
        expect: 'Time zone: Asia/Seoul, System clock synchronized: yes',
      },
      {
        title: '작업용 계정 만들고 sudo 주기',
        why: 'root로 직접 일하면 실수 한 번이 그대로 서버 전체에 적용됩니다. 평소엔 일반 계정, 필요할 때만 sudo를 씁니다.',
        code: 'sudo useradd -m -s /bin/bash deploy\nsudo passwd deploy\n# Rocky: wheel 그룹, Ubuntu: sudo 그룹\nsudo usermod -aG wheel deploy   # Ubuntu는 -aG sudo',
        expect: 'id deploy 결과에 wheel(또는 sudo)이 보입니다.',
      },
      {
        title: '내 PC에서 SSH 키를 만들어 서버에 등록',
        why: '키 로그인은 비밀번호 대입 공격이 통하지 않습니다. 이 단계는 서버가 아니라 내 PC 터미널에서 합니다.',
        code: 'ssh-keygen -t ed25519 -C "deploy@web01"\nssh-copy-id deploy@server.example.com',
        expect: 'Number of key(s) added: 1',
      },
      {
        title: '새 창에서 키 로그인과 sudo 확인',
        why: '비밀번호 로그인을 끄기 전에, 키로 들어가서 sudo까지 되는지 반드시 확인합니다. 여기서 안 되면 다음 단계로 가지 않습니다.',
        code: 'ssh deploy@server.example.com\nsudo -v && echo sudo-ok',
        expect: '비밀번호 질문 없이 접속되고(키에 암호를 걸었다면 키 암호만 물음), sudo-ok가 출력됩니다.',
      },
      {
        title: '비밀번호·root SSH 로그인 끄기',
        why: '설정은 본 파일 대신 sshd_config.d 아래 별도 파일로 둡니다. sshd는 같은 항목을 처음 읽은 값으로 쓰기 때문에, 파일 이름을 10-으로 시작해 클라우드 이미지가 넣어 둔 50-cloud-init.conf 같은 파일보다 먼저 읽히게 합니다.',
        code: 'sudo tee /etc/ssh/sshd_config.d/10-hardening.conf >/dev/null <<\'EOF\'\nPasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\nEOF\nsudo sshd -t && sudo systemctl reload sshd   # Ubuntu 서비스 이름은 ssh',
        expect: 'sshd -t는 아무것도 출력하지 않으면 정상입니다.',
      },
      {
        title: '방화벽: SSH와 웹 포트만 열기',
        why: '처음부터 필요한 포트만 열어 두면 나중에 DB나 관리 화면이 실수로 바깥에 노출되는 일을 막을 수 있습니다. Ubuntu는 SSH를 먼저 허용한 뒤 켜야 잠기지 않습니다.',
        code: '# Rocky (firewalld)\nsudo firewall-cmd --permanent --add-service=ssh --add-service=http --add-service=https\nsudo firewall-cmd --reload\n# Ubuntu (ufw)\nsudo ufw allow OpenSSH\nsudo ufw allow 80,443/tcp\nsudo ufw enable',
        expect: 'firewall-cmd --list-services 또는 ufw status에 ssh, http, https만 보입니다.',
      },
    ],
    verify: [
      { text: '새 창에서 키로 접속되는지 다시 확인합니다.', code: 'ssh deploy@server.example.com' },
      { text: '비밀번호로는 거절되는지 확인합니다. Permission denied (publickey)가 나오면 정상입니다.', code: 'ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password deploy@server.example.com' },
      { text: '서버가 실제로 적용한 값을 확인합니다.', code: 'sudo sshd -T | grep -Ei "^(passwordauthentication|permitrootlogin|kbdinteractiveauthentication)"' },
    ],
    rollback: [
      { text: '키 로그인이 안 되는데 이미 비밀번호를 껐다면, 콘솔로 들어가 추가한 파일을 지우고 다시 읽힙니다.', code: 'sudo rm /etc/ssh/sshd_config.d/10-hardening.conf\nsudo systemctl reload sshd' },
      { text: '방화벽 때문에 막혔다면 콘솔에서 끕니다.', code: 'sudo ufw disable              # Ubuntu\nsudo systemctl stop firewalld   # Rocky' },
    ],
    pitfalls: [
      'Ubuntu의 SSH 서비스 이름은 ssh, Rocky는 sshd입니다. 24.04는 소켓 방식이라 포트를 바꿀 때는 ssh.socket도 다시 읽혀야 합니다.',
      '클라우드 이미지의 50-cloud-init.conf에 PasswordAuthentication yes가 있으면, 내 파일 이름이 그보다 뒤(예: 60-)일 때 무시됩니다.',
      '~/.ssh 권한이 700, authorized_keys가 600이 아니면 키 로그인이 조용히 실패합니다. Rocky에서 파일을 손으로 복사했다면 restorecon -Rv ~/.ssh로 SELinux 표시도 맞춥니다.',
      'ufw enable을 SSH 허용보다 먼저 하면 지금 세션은 살아 있어도 새 접속이 막힙니다.',
    ],
    related: { learn: ['ssh-hardening', 'linux-user-group-sudo', 'linux-firewall-basics'], tools: ['ports'] },
  },

  {
    slug: 'nginx-config-change',
    title: 'nginx 설정을 안전하게 바꾸고 끊김 없이 적용하기',
    desc: '프록시 주소나 헤더를 바꿀 때 백업, 문법 검사, reload, 확인, 되돌리기를 한 번에 정리했습니다. restart 대신 reload를 쓰는 이유도 함께 봅니다.',
    date: '2026-12-23',
    area: 'web',
    minutes: 10,
    risk: 'low',
    env: 'nginx 1.18 이상 (Rocky·Ubuntu 공통)',
    when: [
      '리버스 프록시 대상, 업로드 크기 제한, 보안 헤더 등을 바꿀 때',
      '새 도메인이나 location을 추가할 때',
    ],
    before: [
      { text: '지금 설정이 정상인지 먼저 봅니다. 바꾸기 전부터 오류가 있으면 내 수정 때문인지 구분할 수 없습니다.', code: 'sudo nginx -t\ncurl -sI https://example.com | head -1' },
      { text: '설정 폴더 전체를 nginx 바깥에 백업합니다. Ubuntu의 sites-enabled는 폴더 안 파일을 모두 읽기 때문에, 그 안에 .bak 파일을 두면 같이 읽혀서 충돌이 납니다.', code: 'sudo mkdir -p /root/nginx-backup\nsudo cp -a /etc/nginx /root/nginx-backup/nginx-$(date +%F-%H%M)' },
    ],
    steps: [
      {
        title: '설정 파일 수정',
        why: '어느 파일이 실제로 읽히는지 모르겠다면 nginx -T로 합쳐진 전체 설정을 보고 찾습니다. 각 파일 앞에 # configuration file 경로가 찍힙니다.',
        code: 'sudo nginx -T 2>/dev/null | grep -n "configuration file"\nsudo vi /etc/nginx/conf.d/app.conf',
      },
      {
        title: '문법 검사',
        why: '이 단계를 건너뛰고 reload하면 실패해도 눈에 잘 안 띕니다. 반드시 먼저 검사합니다.',
        code: 'sudo nginx -t',
        expect: 'syntax is ok / test is successful',
      },
      {
        title: 'reload로 적용',
        why: 'reload는 새 설정으로 새 작업 프로세스를 띄우고, 기존 프로세스는 처리 중인 요청을 끝낸 뒤 내려갑니다. restart는 잠깐이지만 모든 연결을 끊고, 설정이 틀렸으면 nginx가 아예 안 뜹니다.',
        code: 'sudo systemctl reload nginx\nsystemctl status nginx --no-pager | head -5',
        expect: 'Active: active (running), 시각이 reload 전과 같음 (프로세스가 재시작된 게 아님)',
      },
      {
        title: '응답과 에러 로그 확인',
        why: '설정 문법이 맞아도 경로나 프록시 대상이 틀리면 404·502가 납니다. 바꾼 주소를 직접 요청해 봅니다.',
        code: 'curl -sI https://example.com/ | head -1\ncurl -sI https://example.com/api/health | head -1\nsudo tail -n 30 /var/log/nginx/error.log',
        expect: 'HTTP/2 200 (또는 의도한 상태 코드), error.log에 새 오류 없음',
      },
    ],
    verify: [
      { text: '응답 헤더로 바꾼 설정이 실제 반영됐는지 봅니다 (예: 보안 헤더 추가).', code: 'curl -sI https://example.com | grep -i -E "strict-transport|x-content-type"' },
      { text: '몇 분 동안 5xx가 늘지 않는지 접속 로그를 봅니다.', code: 'sudo tail -f /var/log/nginx/access.log | grep --line-buffered -E "\\" 5[0-9]{2} "' },
    ],
    rollback: [
      { text: '백업을 되돌리고 검사 후 reload합니다.', code: 'B=$(ls -d /root/nginx-backup/nginx-* | tail -1)\nsudo rsync -a --delete "$B"/ /etc/nginx/\nsudo nginx -t && sudo systemctl reload nginx' },
    ],
    pitfalls: [
      'reload가 실패하면 nginx는 예전 설정으로 계속 돌기 때문에 사이트는 멀쩡해 보입니다. "적용했는데 안 바뀐다"면 systemctl status와 error.log부터 봅니다.',
      'Ubuntu sites-enabled 안의 백업 파일(app.conf.bak)도 설정으로 읽혀 server_name 충돌 경고가 납니다.',
      'nginx 1.25.1부터 listen 443 ssl http2 형식은 경고가 나고, http2 on; 을 따로 씁니다.',
      'proxy_pass 주소 끝의 / 유무에 따라 전달되는 경로가 달라집니다. location /api/ 와 proxy_pass http://127.0.0.1:8080/ 조합은 /api/ 접두어를 떼고 보냅니다.',
    ],
    related: { learn: ['nginx-reverse-proxy-https', 'nginx-502-503-504', 'jenkins-nginx-safe-deploy'], tools: ['nginx', 'http'] },
  },

  {
    slug: 'https-certbot',
    title: "Let's Encrypt로 HTTPS 인증서 발급하고 자동 갱신까지 확인하기",
    desc: 'certbot nginx 플러그인으로 무료 인증서를 받고, 90일마다 자동 갱신되는지 직접 시험하는 절차입니다. 발급 실패 원인 대부분인 DNS와 80번 포트부터 확인합니다.',
    date: '2026-12-23',
    area: 'web',
    minutes: 20,
    risk: 'low',
    env: 'nginx · Rocky Linux 9(EPEL) · Ubuntu 22.04/24.04',
    when: [
      '새 도메인을 HTTPS로 열 때',
      '인증서 만료 메일을 받았거나 갱신이 되는지 의심될 때',
    ],
    before: [
      { text: '도메인이 이 서버를 가리키는지 확인합니다. 결과가 서버의 공인 IP와 같아야 합니다.', code: 'dig +short example.com\ncurl -s https://ifconfig.me; echo' },
      { text: '바깥에서 80번 포트로 들어올 수 있어야 합니다. 인증 기관이 http://도메인/.well-known/... 로 확인하러 오기 때문입니다. 공유기라면 80 포트 포워딩도 확인합니다.' },
      { text: 'nginx에 해당 도메인의 server_name이 있어야 플러그인이 설정을 찾아 고칩니다. 설정도 백업해 둡니다.', code: 'sudo nginx -T 2>/dev/null | grep -n "server_name"\nsudo cp -a /etc/nginx /root/nginx-before-certbot' },
    ],
    steps: [
      {
        title: 'certbot 설치',
        why: 'nginx 플러그인이 있어야 인증서 발급과 nginx 설정 수정, reload를 한 번에 해 줍니다.',
        code: '# Ubuntu\nsudo apt install -y certbot python3-certbot-nginx\n# Rocky (EPEL 필요)\nsudo dnf install -y epel-release\nsudo dnf install -y certbot python3-certbot-nginx',
      },
      {
        title: '먼저 연습 서버로 시험',
        why: '실제 발급은 같은 도메인 묶음에 일주일 5번 같은 제한이 있습니다. 설정이 맞는지는 연습(staging) 서버로 먼저 봅니다.',
        code: 'sudo certbot certonly --nginx --dry-run -d example.com -d www.example.com',
        expect: 'The dry run was successful.',
      },
      {
        title: '실제 발급과 nginx 적용',
        why: '이 명령이 인증서를 받고, server 블록에 ssl_certificate 줄과 HTTP→HTTPS 이동을 넣은 뒤 nginx를 다시 읽힙니다.',
        code: 'sudo certbot --nginx -d example.com -d www.example.com',
        expect: 'Successfully deployed certificate for example.com',
      },
      {
        title: '자동 갱신 타이머 확인',
        why: '인증서는 90일짜리라 갱신이 안 돌면 석 달 뒤 사이트가 경고 화면이 됩니다. 설치 방식마다 타이머 이름이 다릅니다.',
        code: 'systemctl list-timers | grep -i certbot\n# Rocky(EPEL)는 직접 켜야 함\nsudo systemctl enable --now certbot-renew.timer',
        expect: 'certbot.timer(Ubuntu apt), snap.certbot.renew.timer(snap) 또는 certbot-renew.timer(Rocky)가 보임',
      },
      {
        title: '갱신 시험',
        why: '타이머가 있어도 갱신 과정이 실패하면 소용없습니다. 실제 갱신과 같은 과정을 연습 서버로 돌려 봅니다.',
        code: 'sudo certbot renew --dry-run',
        expect: 'Congratulations, all simulated renewals succeeded',
      },
    ],
    verify: [
      { text: '실제로 나가는 인증서의 만료일을 확인합니다.', code: 'echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -subject -dates' },
      { text: 'HTTP가 HTTPS로 넘어가는지 봅니다.', code: 'curl -sI http://example.com | grep -iE "^(HTTP|location)"' },
    ],
    rollback: [
      { text: 'certbot이 고친 nginx 설정을 되돌리고 싶으면 백업으로 돌립니다. 받은 인증서는 남아 있어도 문제없습니다.', code: 'sudo rsync -a --delete /root/nginx-before-certbot/ /etc/nginx/\nsudo nginx -t && sudo systemctl reload nginx' },
    ],
    pitfalls: [
      'Timeout during connect: 80번 포트가 방화벽·공유기·클라우드 보안 그룹 중 어딘가에서 막혀 있습니다.',
      'Cloudflare 프록시(주황 구름)를 켠 상태면 인증 요청이 서버까지 오지 않을 수 있습니다. 발급 동안 DNS만(회색)으로 바꾸거나 DNS 인증을 씁니다.',
      'webroot 방식으로 받았다면 갱신 뒤 nginx가 새 인증서를 읽도록 --deploy-hook "systemctl reload nginx"를 붙입니다. nginx 플러그인은 알아서 reload합니다.',
      '실제 발급을 여러 번 시험하다 제한에 걸리면 일주일을 기다려야 합니다. 시험은 --dry-run으로만 합니다.',
    ],
    related: { learn: ['nginx-reverse-proxy-https'], tools: ['nginx', 'ports'] },
  },

  {
    slug: 'spring-boot-systemd',
    title: 'Spring Boot jar를 systemd 서비스로 등록해 운영하기 (배포·되돌리기 포함)',
    desc: 'nohup 대신 systemd로 자바 앱을 띄워 재부팅 후 자동 시작, 죽으면 자동 재시작, journalctl 로그를 쓰는 방법입니다. 새 jar 교체와 이전 버전 되돌리기까지 정리했습니다.',
    date: '2026-12-23',
    area: 'deploy',
    minutes: 20,
    risk: 'low',
    env: 'Java 17/21 · systemd (Rocky·Ubuntu 공통)',
    when: [
      'nohup java -jar ... & 로 띄워 둔 앱을 제대로 운영하고 싶을 때',
      'Docker 없이 서버 한 대에 백엔드를 올릴 때',
    ],
    before: [
      { text: 'java 실제 경로를 확인합니다. 서비스 파일에는 전체 경로를 씁니다.', code: 'readlink -f "$(command -v java)"\njava -version' },
      { text: '앱이 쓸 포트가 비어 있는지 봅니다.', code: 'sudo ss -ltnp | grep -E ":8080\\b" || echo free' },
    ],
    steps: [
      {
        title: '전용 계정과 폴더',
        why: '앱이 뚫려도 그 계정 권한 밖으로 못 나가게 로그인할 수 없는 시스템 계정으로 돌립니다. Rocky는 SELinux 때문에 홈 폴더 안 jar를 서비스로 실행하면 막힐 수 있어 /opt를 씁니다.',
        code: 'sudo useradd -r -s /sbin/nologin app\nsudo mkdir -p /opt/app /etc/app\nsudo cp build/libs/app.jar /opt/app/app.jar\nsudo chown -R app:app /opt/app',
      },
      {
        title: '비밀 값은 환경 파일로',
        why: 'DB 비밀번호 같은 값을 서비스 파일에 쓰면 systemctl cat으로 누구나 봅니다. root만 읽는 파일에 두면 systemd가 읽어서 앱에 넘겨 줍니다.',
        code: 'sudo tee /etc/app/app.env >/dev/null <<\'EOF\'\nSPRING_PROFILES_ACTIVE=prod\nSPRING_DATASOURCE_URL=jdbc:mysql://db.example.com:3306/appdb\nSPRING_DATASOURCE_USERNAME=app\nSPRING_DATASOURCE_PASSWORD=여기에-비밀번호\nEOF\nsudo chmod 600 /etc/app/app.env',
      },
      {
        title: '서비스 파일 작성',
        why: 'SuccessExitStatus=143은 systemctl stop 때 JVM이 SIGTERM을 받고 143으로 끝나는 것을 실패로 보지 않게 합니다. Restart=on-failure는 앱이 죽으면 5초 뒤 다시 띄웁니다.',
        code: 'sudo tee /etc/systemd/system/app.service >/dev/null <<\'EOF\'\n[Unit]\nDescription=My Spring Boot app\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nUser=app\nWorkingDirectory=/opt/app\nEnvironmentFile=/etc/app/app.env\nExecStart=/usr/bin/java -Xms256m -Xmx512m -jar /opt/app/app.jar\nSuccessExitStatus=143\nRestart=on-failure\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\nEOF',
      },
      {
        title: '등록하고 시작',
        why: 'daemon-reload는 새 파일을 systemd가 다시 읽게 하고, enable --now는 부팅 때 자동 시작 등록과 지금 시작을 한 번에 합니다.',
        code: 'sudo systemctl daemon-reload\nsudo systemctl enable --now app\nsystemctl status app --no-pager | head -8',
        expect: 'Active: active (running)',
      },
      {
        title: '로그 보기',
        why: '표준 출력이 journald로 가므로 로그 파일 경로를 따로 정하지 않아도 됩니다.',
        code: 'journalctl -u app -f\njournalctl -u app --since "10 min ago" | grep -i -E "error|exception"',
        expect: 'Started ...Application in N seconds',
      },
      {
        title: '새 버전 배포',
        why: '이전 jar를 app.jar.prev로 남겨 두면 문제가 생겼을 때 1분 안에 되돌릴 수 있습니다. mv는 같은 디스크 안에서 한 번에 바뀌어 반쯤 복사된 jar가 실행되는 일이 없습니다.',
        code: 'sudo cp build/libs/app.jar /opt/app/app.jar.new\nsudo cp -a /opt/app/app.jar /opt/app/app.jar.prev\nsudo mv /opt/app/app.jar.new /opt/app/app.jar\nsudo chown app:app /opt/app/app.jar\nsudo systemctl restart app',
      },
    ],
    verify: [
      { text: '앱의 상태 주소를 확인합니다 (Actuator를 쓰면 /actuator/health).', code: 'curl -s localhost:8080/actuator/health; echo' },
      { text: '재부팅 후에도 자동으로 뜨는지 봅니다.', code: 'systemctl is-enabled app\nsudo reboot   # 다시 접속 후: systemctl is-active app' },
    ],
    rollback: [
      { text: '이전 jar로 되돌립니다.', code: 'sudo cp -a /opt/app/app.jar.prev /opt/app/app.jar\nsudo systemctl restart app\njournalctl -u app -n 30 --no-pager' },
      { text: '서비스 자체를 없애려면 멈추고 등록을 지웁니다.', code: 'sudo systemctl disable --now app\nsudo rm /etc/systemd/system/app.service\nsudo systemctl daemon-reload' },
    ],
    pitfalls: [
      '환경 파일에는 export를 쓰지 않습니다. 값에 공백이 있으면 따옴표로 감쌉니다.',
      '1024 미만 포트(80, 443)는 일반 계정이 못 엽니다. 앱은 8080에 두고 nginx가 앞에서 받습니다.',
      'status=203/EXEC는 ExecStart 경로가 틀렸다는 뜻입니다. java 전체 경로를 다시 확인합니다.',
      '메모리가 작은 서버(라즈베리파이 등)는 -Xmx를 정하지 않으면 JVM이 메모리를 크게 잡아 다른 프로세스가 죽을 수 있습니다.',
    ],
    related: { learn: ['systemd-service', 'linux-port-check-ss'], tools: ['systemd'] },
  },

  {
    slug: 'mysql-dump-restore',
    title: 'MySQL 데이터베이스를 덤프해서 다른 서버로 옮기고 확인하기',
    desc: '서비스를 멈추지 않고 일관된 덤프를 뜨고, 새 서버에 복원한 뒤 행 수까지 비교하는 이전 절차입니다. 이모지 깨짐과 DEFINER 오류 같은 단골 문제도 정리했습니다.',
    date: '2026-12-23',
    area: 'db',
    minutes: 30,
    risk: 'mid',
    env: 'MySQL 8.x (MariaDB는 일부 옵션 차이 표시)',
    when: [
      'DB 서버를 옮기거나 새 버전 서버로 바꿀 때',
      '운영 데이터를 시험 서버에 복사할 때',
    ],
    before: [
      { text: 'DB 크기와 남은 디스크를 봅니다. 덤프 파일은 압축해도 DB 크기의 몇 분의 일은 됩니다.', code: 'mysql -u root -p -e "SELECT table_schema, ROUND(SUM(data_length+index_length)/1024/1024) AS MB FROM information_schema.tables GROUP BY table_schema;"\ndf -h .' },
      { text: '테이블 엔진이 InnoDB인지 확인합니다. --single-transaction은 InnoDB에서만 잠금 없이 일관된 덤프를 보장합니다.', code: 'mysql -u root -p -e "SELECT table_name, engine FROM information_schema.tables WHERE table_schema=\'appdb\' AND engine<>\'InnoDB\';"' },
      { text: '새 서버의 MySQL 버전이 같거나 더 높아야 합니다.', code: 'mysql -V' },
    ],
    steps: [
      {
        title: '덤프 뜨기',
        why: '--single-transaction은 시작 시점의 스냅숏을 읽어 서비스를 멈추지 않습니다. 저장 프로시저·트리거·이벤트는 옵션을 줘야 같이 나옵니다. --set-gtid-purged=OFF는 GTID 복제를 쓰지 않는 서버로 옮길 때 복원 오류를 막습니다(MariaDB엔 없는 옵션이라 뺍니다).',
        code: 'mysqldump -u root -p \\\n  --single-transaction --routines --triggers --events \\\n  --default-character-set=utf8mb4 --set-gtid-purged=OFF \\\n  appdb | gzip > appdb-$(date +%F).sql.gz',
      },
      {
        title: '덤프 파일 검사',
        why: '중간에 끊긴 덤프는 복원할 때가 돼서야 발견됩니다. 압축이 온전하고 마지막 줄이 완료 표시인지 봅니다.',
        code: 'gunzip -t appdb-*.sql.gz && echo gzip-ok\nzcat appdb-*.sql.gz | tail -1',
        expect: '-- Dump completed on 날짜',
      },
      {
        title: '새 서버로 보내기',
        why: 'scp는 SSH를 쓰므로 DB 포트를 바깥에 열 필요가 없습니다.',
        code: 'scp appdb-*.sql.gz deploy@new-db.example.com:/tmp/',
      },
      {
        title: '새 서버에 DB 만들고 복원',
        why: '문자셋을 utf8mb4로 맞춰야 이모지와 일부 한자가 깨지지 않습니다.',
        code: 'mysql -u root -p -e "CREATE DATABASE appdb CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"\nzcat /tmp/appdb-*.sql.gz | mysql -u root -p appdb',
        expect: '아무 출력 없이 끝나면 정상',
      },
      {
        title: '앱 계정 만들기',
        why: '사용자와 권한은 DB 덤프에 들어 있지 않습니다. 앱 서버 주소에서만, 이 DB에만 권한을 줍니다. 203.0.113.10 자리에 앱 서버 IP를 씁니다(호스트 이름은 skip-name-resolve 설정이면 맞지 않음).',
        code: 'mysql -u root -p <<\'EOF\'\nCREATE USER \'app\'@\'203.0.113.10\' IDENTIFIED BY \'새-비밀번호\';\nGRANT SELECT, INSERT, UPDATE, DELETE ON appdb.* TO \'app\'@\'203.0.113.10\';\nEOF',
      },
    ],
    verify: [
      { text: '양쪽 서버에서 주요 테이블의 행 수를 세어 비교합니다. information_schema의 table_rows는 추정값이라 비교에 쓰지 않습니다.', code: 'mysql -u root -p appdb -e "SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM posts;"' },
      { text: '한글·이모지 같은 여러 바이트 문자가 깨지지 않았는지 몇 줄 눈으로 확인합니다 (바이트 길이가 글자 수보다 긴 줄).', code: 'mysql -u root -p appdb -e "SELECT title FROM posts WHERE LENGTH(title) > CHAR_LENGTH(title) LIMIT 5;"' },
      { text: '앱 설정의 DB 주소를 새 서버로 바꾸고 로그인·글쓰기를 직접 해 봅니다.' },
    ],
    rollback: [
      { text: '원래 DB는 건드리지 않았으므로 앱 설정의 DB 주소만 원래대로 돌리면 됩니다. 단, 새 서버로 바꾼 뒤 들어온 데이터는 원래 DB에 없으니 전환 시점에는 쓰기를 잠시 막는 것이 안전합니다.' },
    ],
    pitfalls: [
      'mysql -p비밀번호 처럼 붙여 쓰면 ps 명령으로 다른 사용자가 볼 수 있습니다. -p만 쓰고 물어볼 때 입력하거나, 권한 600인 ~/.my.cnf를 씁니다.',
      '복원 중 ERROR 1227 (Access denied; SUPER privilege)이 나면 뷰·프로시저의 DEFINER 계정이 새 서버에 없는 경우입니다. 그 계정을 먼저 만들거나 덤프의 DEFINER를 바꿉니다.',
      'utf8(utf8mb3)로 만든 DB에 utf8mb4 데이터를 넣으면 이모지가 ?로 바뀝니다.',
      '큰 DB는 복원이 덤프보다 몇 배 오래 걸립니다. 시험 서버에서 시간을 재 보고 전환 시간을 잡습니다.',
    ],
    related: { learn: ['mysql-backup-cron', 'linux-port-check-ss'], tools: ['transfer'] },
  },

  {
    slug: 'disk-full-incident',
    title: '디스크가 꽉 찼을 때 장애 대응 순서: 원인 찾기, 안전하게 비우기, 재발 막기',
    desc: 'No space left on device로 서비스가 멈췄을 때 무엇부터 보고 무엇을 지워도 되는지 순서대로 정리했습니다. 지웠는데 용량이 안 줄어드는 경우도 다룹니다.',
    date: '2026-12-23',
    area: 'incident',
    minutes: 15,
    risk: 'mid',
    env: 'Rocky·Ubuntu 공통 (Docker 사용 시 해당 단계 포함)',
    when: [
      '로그에 No space left on device가 찍히고 앱·DB가 멈췄을 때',
      'df 사용률이 90%를 넘었다는 알림을 받았을 때',
    ],
    before: [
      { text: '지운 파일은 되돌릴 수 없습니다. "무엇인지 모르는 큰 파일"은 지우지 말고, 옮기거나 비우기(truncate)부터 생각합니다.' },
      { text: '용량이 꽉 찬 것인지 inode(파일 개수)가 꽉 찬 것인지 먼저 구분합니다. 둘 다 같은 오류 메시지가 납니다.', code: 'df -h\ndf -i' },
    ],
    steps: [
      {
        title: '어느 폴더가 큰지 찾기',
        why: '-x는 다른 디스크(마운트)로 넘어가지 않게 해서 꽉 찬 디스크만 봅니다. 큰 폴더가 나오면 그 안에서 같은 명령을 반복해 내려갑니다.',
        code: 'sudo du -xh --max-depth=1 / 2>/dev/null | sort -h | tail -12\nsudo du -xh --max-depth=1 /var 2>/dev/null | sort -h | tail -12',
      },
      {
        title: 'systemd 저널 줄이기',
        why: '저널은 안전하게 줄일 수 있는 대표적인 공간입니다. 오래된 것부터 지웁니다.',
        code: 'journalctl --disk-usage\nsudo journalctl --vacuum-size=300M',
        expect: 'Vacuuming done, freed N.NM of archived journals',
      },
      {
        title: '커지고 있는 로그 파일은 지우지 말고 비우기',
        why: '앱이 열어 둔 로그를 rm으로 지우면 앱은 계속 그 파일에 쓰고, 공간도 돌아오지 않습니다. 내용만 비우면 바로 공간이 돌아옵니다.',
        code: 'sudo ls -lhS /var/log | head\nsudo truncate -s 0 /var/log/app/app.log',
      },
      {
        title: '지웠는데 안 줄었다면: 지워졌지만 열려 있는 파일',
        why: '이미 rm한 파일을 프로세스가 붙잡고 있으면 df에는 계속 쓰인 걸로 나옵니다. 해당 프로세스를 재시작하거나, 열린 파일 번호로 비웁니다.',
        code: 'sudo lsof +L1 2>/dev/null | head\n# PID 1234가 fd 7번으로 잡고 있다면\nsudo truncate -s 0 /proc/1234/fd/7',
        expect: 'lsof 결과의 NLINK가 0인 줄이 범인입니다.',
      },
      {
        title: 'Docker가 쓰는 공간',
        why: '빌드 캐시와 쓰지 않는 이미지가 수십 GB가 되는 경우가 많습니다. 먼저 크기를 보고 캐시부터 지웁니다. 이미지 정리는 되돌리기용으로 남겨 둔 이전 버전까지 지울 수 있어 마지막에 합니다.',
        code: 'docker system df\ndocker builder prune -f\ndocker image prune -f        # 이름 없는 이미지만\n# docker image prune -a      # 실행 중이 아닌 이미지 전부: 되돌리기용 이미지도 사라짐',
      },
      {
        title: '패키지 캐시',
        why: '설치 파일 캐시는 지워도 다시 받을 수 있습니다.',
        code: 'sudo dnf clean all      # Rocky\nsudo apt clean          # Ubuntu',
      },
    ],
    verify: [
      { text: '사용률이 내려갔는지, 멈췄던 서비스가 다시 정상인지 봅니다. DB는 공간 부족으로 멈췄다면 재시작이 필요할 수 있습니다.', code: 'df -h /\nsystemctl --failed\ncurl -sI https://example.com | head -1' },
    ],
    rollback: [
      { text: '이 절차는 지우는 작업이라 되돌릴 수 없습니다. 그래서 위 단계는 다시 만들어지는 것(저널, 캐시, 로그 내용)만 비우도록 순서를 잡았습니다. 데이터 파일이 원인이라면 지우지 말고 더 큰 디스크로 옮기는 계획을 세웁니다.' },
    ],
    pitfalls: [
      '재발 방지: 저널 최대 크기를 정해 둡니다. /etc/systemd/journald.conf.d/size.conf에 [Journal] SystemMaxUse=500M 을 쓰고 systemctl restart systemd-journald.',
      '앱 로그는 logrotate에 copytruncate 또는 앱 쪽 로그 회전 설정을 둡니다. 회전만 하고 압축·삭제 기간이 없으면 결국 다시 찹니다.',
      'df -i가 100%면 작은 파일이 너무 많은 것입니다(세션 파일, 메일 큐 등). du 대신 파일 개수를 셉니다: sudo find /var -xdev -type f | cut -d/ -f2,3 | sort | uniq -c | sort -n | tail',
      'root 전용 예약 공간(ext4 기본 5%) 때문에 일반 계정은 100% 전에 못 쓰게 됩니다. 이 공간을 줄이는 건 응급 처치일 뿐입니다.',
    ],
    related: { learn: ['disk-full-troubleshooting', 'raspberry-pi-server-health', 'docker-basic-commands'], tools: ['logs'] },
  },

  {
    slug: 'docker-compose-update-rollback',
    title: 'Docker Compose 서비스를 새 버전으로 바꾸고 문제가 생기면 되돌리기',
    desc: '이미지 태그를 고정해 두고 pull, up -d, 상태 확인, 이전 태그로 되돌리기까지 하는 배포 절차입니다. latest 태그를 쓰면 왜 되돌릴 수 없는지도 설명합니다.',
    date: '2026-12-23',
    area: 'deploy',
    minutes: 10,
    risk: 'low',
    env: 'Docker Engine 24 이상 · docker compose v2',
    when: [
      'compose로 운영 중인 앱의 새 이미지를 배포할 때',
      '배포 후 오류가 나서 바로 이전 버전으로 돌아가야 할 때',
    ],
    before: [
      { text: 'compose 파일에서 이미지 태그를 변수로 빼 두면 버전 교체와 되돌리기가 값 하나로 끝납니다.', code: '# compose.yaml\nservices:\n  app:\n    image: ghcr.io/example/app:${APP_TAG}\n    restart: unless-stopped\n\n# .env\nAPP_TAG=1.4.1' },
      { text: '지금 돌고 있는 버전을 적어 둡니다. 되돌릴 때 이 값을 씁니다.', code: 'docker compose images app\ngrep APP_TAG .env' },
      { text: 'DB 구조가 바뀌는 배포라면 DB 백업을 먼저 합니다. 이미지는 되돌려도 바뀐 DB 구조는 저절로 돌아오지 않습니다.' },
    ],
    steps: [
      {
        title: '새 태그로 바꾸고 이미지 받기',
        why: 'pull을 먼저 해 두면 실제 교체(up)는 몇 초 만에 끝나서 중단 시간이 짧습니다.',
        code: 'sed -i "s/^APP_TAG=.*/APP_TAG=1.4.2/" .env\ndocker compose pull app',
      },
      {
        title: '컨테이너 교체',
        why: 'up -d는 설정이나 이미지가 바뀐 서비스만 새로 만듭니다. 서비스 이름을 주면 DB 같은 다른 컨테이너는 건드리지 않습니다.',
        code: 'docker compose up -d app\ndocker compose ps app',
        expect: 'STATUS가 Up (healthy가 있다면 healthy)',
      },
      {
        title: '로그와 응답 확인',
        why: '컨테이너가 Up이어도 앱이 시작 중 오류를 내고 재시작을 반복할 수 있습니다.',
        code: 'docker compose logs --tail=100 -f app\ncurl -s localhost:8080/actuator/health; echo',
      },
    ],
    verify: [
      { text: '재시작 횟수가 늘지 않는지 봅니다.', code: 'docker inspect -f "{{.RestartCount}} {{.State.Status}}" $(docker compose ps -q app)' },
      { text: '새 이미지가 실제로 쓰이는지 태그를 확인합니다.', code: 'docker compose images app' },
    ],
    rollback: [
      { text: '태그를 이전 값으로 돌리고 다시 올립니다. 이전 이미지가 로컬에 남아 있으면 받지 않고 바로 바뀝니다.', code: 'sed -i "s/^APP_TAG=.*/APP_TAG=1.4.1/" .env\ndocker compose up -d app\ndocker compose ps app' },
    ],
    pitfalls: [
      'latest 태그만 쓰면 "이전 버전"이 무엇인지 이름으로 가리킬 수 없어 되돌리기가 어렵습니다. 버전이나 커밋 해시로 태그를 붙입니다.',
      'docker image prune -a를 자주 돌리면 되돌리기에 필요한 이전 이미지가 지워집니다. 최근 두세 개는 남깁니다.',
      'docker-compose(하이픈, v1)와 docker compose(v2)는 다른 프로그램입니다. v1은 지원이 끝났습니다.',
      '.env 값을 바꿨는데 반영이 안 되면 compose 파일이 있는 폴더에서 실행했는지, docker compose config로 최종 값을 확인합니다.',
    ],
    related: { learn: ['docker-compose-basics', 'docker-basic-commands', 'deploy-not-reflected-checklist'], tools: ['compose', 'yaml'] },
  },
];

// 현장 절차서는 분야별로 기본 절차서 뒤에 이어 붙인다
export const PLAYBOOKS = [...BASE_PLAYBOOKS, ...FIELD_PLAYBOOKS];

export const findPlaybook = (slug) => PLAYBOOKS.find((p) => p.slug === slug);
