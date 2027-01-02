# 작업 현황

이어서 작업할 때 먼저 읽는 문서입니다. 끝난 작업의 기록은 [CHANGELOG.md](CHANGELOG.md), 기능 설명은 [FEATURES.md](FEATURES.md)에 있습니다.

## 지금 상태 (2027-01-02)

- 운영: `main` `80db954` (2027-01-02 배포). 이전 배포 기록은 [CHANGELOG.md](CHANGELOG.md)
- 제휴: gradecal(성적 계산기) 심사 통과, 2026-12-30 부터 90일 게재. 우리 쪽 링크는 2027-03-31 까지(`content/partners.js`)
- 12-31 dev: 오류 문구 사전 `/errors`(59개, prerender 401쪽). 문구를 더할 때는 `content/errors.js` 에 넣고 `node scripts/errors-test.mjs`. 더 좁은 문구가 넓은 문구를 가려야 하면 `over` 에 적음. `<code>` 기본 글꼴을 `--tn-mono` 로(윈도우에서 `\` 가 ₩ 로 보이던 것)
- 12-31 dev: 소셜 로그인 심사 준비 — 설정을 properties 한 곳으로 모아 localhost 복귀 주소 제거, 이메일·별명이 없어도 가입, 구글 실명은 닉네임에 안 씀, 잠긴 계정 차단, 로그인 뒤 세션 폐기, 실패 시 `/login?error=social`, 버튼·개인정보처리방침 맞춤. 운영에서 1시간마다 로그인이 풀리던 것도 수정(`/api/jwt/refresh` 주소가 서버에 없었음). 구글은 12-31 프로덕션 게시(이름 표시용 브랜딩 확인은 아직). **남은 것(사용자): 실제 계정으로 로그인 확인, 네이버 콘솔 저장·검수(1월 거부 사유: 서비스 소개, 로그인 과정 캡처)** — [DEPLOYMENT.md](DEPLOYMENT.md#소셜-로그인-켜기)
- 01-01 dev: 게임·주식·로또·자격증 기록이 있는 회원의 탈퇴가 외래 키 때문에 실패하던 것 수정(`MemberDataCleaner`, 회원을 가리키는 표를 새로 만들면 여기에도 추가). 아이디·구글·네이버 회원이 같은 기능을 쓰는지 보는 `MemberKindsTest`. 네이버는 재검수 요청함, 결과 대기
- 01-01 dev: 로그인부터 사이트 전체 점검(01-01 배포). 배포한 뒤의 소셜 로그인은 사용자가 한 번씩 확인 필요. 규칙은 [SECURITY.md](SECURITY.md#로그인-유지와-끊기)
  - 로그인: 탭 여러 개·배포 중에 풀리던 것, 관리자 화면에 관리자도 못 들어가던 것, 계정을 바꾸면 학습 기록이 섞이던 것, 로그인 뒤 보던 방·화면으로 못 돌아가던 것, 잠긴 회원의 토큰이 살아 있던 것
  - 화면: 주식 차트에 같은 시각의 봉이 오면 사이트 전체가 하얗게 되던 것(`ErrorBoundary` 추가), 익명 채팅이 다시 이어지면 전체 방을 구독하던 것, 마이페이지에서 오류가 나면 입력 칸이 사라지던 것
  - 서버: 첨부 정보를 조작해 남의 파일을 지울 수 있던 것, 웹소켓 주소 제한, 결제 확인 중 통신 오류를 실패로 적던 것
  - API 를 로그인 없이 열거나 새로 만들면 `EndpointFuzzTest` 의 목록도 확인. 화면에서 로그인이 선택인 요청은 `fetchOptional`, 서버 문구를 보여 줄 요청은 `fetchWithAccessRaw`
- 01-01 dev: 체험 셸 case·함수(local·return·unset -f·type·declare -F), $( ) 중첩 3→25단계, 학습 글 shell-script-case-function(48편), 연습 shell-script-case-function(35개, 운영 경로 백업 연습 앞)
- 01-01 dev: 학습 글 server-interview-questions(신입 면접 질문 30개, 49편, 입문 경로 마지막). 학습 글에 접는 질문·답 블록 { q, a } 추가(화면 details, 정적 HTML 도 details)
- 01-01 dev: 학습 경로 완주 기록 — 모든 단계를 끝내면 처음 날짜를 tn.pathdone 에 남김(계정 저장 키, 서버 KEY 에도 추가, 합칠 때 이른 날짜), 경로 화면 완주 배지·목록 ✓, 단계가 늘면 '새 단계 n개', 내 학습 '완주한 학습 경로'
- 01-01 dev: 장애 대응 실전 모드 — 셸 incident start/hint/check/giveup/list(lib/rocky/incident.js, 기존 disk·net·ntp·slow-demo 재사용, 켜진 연습만 멈춤), 연습 목록 위 시작 버튼(/play/linux?cmd=sudo -i; incident start)
- 01-01 dev: 실전 모드 상황 7개(web: SELinux 403·끄면 불합격·chcon 만 쓰면 주의, lock: faillock+passwd -l 두 원인, fstab: 오타·없는 장치·멀쩡한 줄 지우면 실패·백업 확인). 셸에 passwd -l/-u/-S·usermod -L/-U. incident.js 의 getNode 가 문자열 경로를 못 읽어 logrotate·chrony.conf 확인이 늘 '없음'이던 것 수정
- 01-01 dev: 실전 기록 — 해결하면 상황별 횟수·최고 시간·최소 힌트를 tn.incident 에 저장(lib/incidentRecord.js, 셸 hooks.onSolved·records, 서버 KEY 추가), incident list 에 ✓ 기록, 내 학습 '장애 대응 실전 기록'
- 01-02 dev: 홈 "현장에서 바로 쓰는 실무" 아래 장애 대응 실전 모드 띠(home.incident_desc)
- 01-02 dev: 실전 모드 8번째 상황 conf(설정 오타로 httpd 멈춤, 파일을 지우면 불합격). httpd 설정 지시어 오타 검사(Invalid command, 알려진 지시어와 두 글자 이내만), 설정 실패 시 status failed. 연습 httpd-config-typo(웹 배포 경로)
- 01-02 dev: incident start(이름 없이)는 안 푼 상황부터, 연습 목록 실전 상자에 "푼 상황 n/8"
- 01-02 dev: 학습 글 config-syntax-check(서비스별 설정 검사 명령, 안전한 순서, 잡는 것과 못 잡는 것, 웹 배포 경로), 50편
- 01-02 dev: 셸 설정 검사 명령(lib/rocky/cfgcheck.js): visudo -c/-cf(문법·0440 권한, /etc/sudoers.d 추가), firewall-cmd --check-config, systemd-analyze verify(모르는 키는 경고, 실행 파일 없으면 오류)
- 01-02 dev: sudo 가 /etc/sudoers·sudoers.d 규칙을 실제로 따름(명령·인자 단위 허용, Sorry ... not allowed, 문법 오류면 wheel 도 parse error), sudo -l / -l -U. 연습 sudoers-limited-command(보안 점검 경로), 오류 사전 sudoers-parse-error. 명령 연습 37개
- 01-02 dev: 이름 풀이(lib/rocky/dns.js): getent hosts(hosts→DNS), dig·host·nslookup(DNS 만, bind-utils), ping·curl 이 resolv.conf 를 따름(닿지 않음=Temporary failure, 없는 이름=Name or service not known), nmcli con up·NetworkManager 재시작 때 연결의 ipv4.dns·dns-search 로 resolv.conf 다시 씀, +ipv4.dns 덧붙이기. 연습 상황 dns-demo(사내 DNS 192.0.2.53, corp.example), 실전 모드 9번째 dns(hosts 로 때우거나 resolv.conf 만 고치면 불합격), 연습 closed-network-dns(폐쇄망 경로). 명령 연습 38개
- 01-02 dev: 홈 실전 모드 띠에 '오늘의 장애'(날짜로 고른 상황, 바로 시작 버튼)와 '무작위로 받기'
- 01-02 dev: 실전 모드 10번째 ssh(포트 2222 로 바꾼 뒤 sshd 멈춤: SELinux 포트 표시·방화벽 저장까지 봐야 해결, 22 로 되돌리거나 SELinux 끄면 불합격). sshd·httpd 가 설정 실패 때 status failed, 성공하면 실패 표시 지움
- 01-02 dev: 학습 글 linux-dns-resolv-conf(이름 푸는 순서, getent 와 dig 차이, 오류 문구, resolv.conf 가 되돌아가는 이유와 nmcli, 폐쇄망 주의, 폐쇄망 경로), 51편
- 01-02 dev: incident exam(모의고사: 서로 다른 장애 3개를 이어 풀고 전체 시간·힌트를 tn.incident 의 exam 키에 기록, 내 학습에 표시, giveup 으로 중단). 시험에 10개 상황 풀이표(한 셸에서 차례로 풀어도 서로 망치지 않는지)
- 01-02 dev: 실전 모드 11번째 oom(reportd 가 OOM 으로 죽음, fstab swap 줄 주석: swap 을 켜고 fstab 에 남기고 재시작해야 해결). 셸: swapoff -a·swapon -a 가 기본 swap 파티션까지 처리(전엔 swapoff -a 오류), journalctl -k 는 커널 로그만, dmesg 에 세션 커널 로그, status 의 Result: oom-kill, 기본 서비스도 시작 성공하면 실패 표시 지움
- 01-02 dev: 새 페이지 /incident(장애 대응 실전 모드 안내: 11가지 상황·힌트 접기·바로 시작·모의고사·내 기록, 사전 렌더링·sitemap, 메뉴 학습·도구 '장애 대응 실전', 오프라인 저장 목록)
- 01-02 dev: incident report — 해결한 장애의 처리 보고서 초안(접수·완료 시각, 증상=접수 문구, 원인·재발 방지=상황별 report, 친 명령을 확인/조치로 나눔, > 파일 저장 가능). 11개 상황 모두 cause·prevent 작성
- 01-02 dev: 실전 12번째 cron(윈도에서 고친 백업 스크립트가 CRLF → cron 이 bad interpreter, /var/log/cron·backup.log 로 추적, 고친 뒤 직접 돌려 오늘 백업이 생겨야 해결). 셸: CRLF 스크립트 직접 실행 시 /bin/bash^M: bad interpreter(126), bash 로 돌리면 $'\\r' 오류, cat -A/-E/-v/-T, file 의 CRLF 표시, printf \\r, dos2unix·unix2dos(패키지 dos2unix), 도움말 행
- 01-02 dev: 학습 글 incident-response-report(장애 연락 첫 10분: 묻기·상태 보기·증거 남기기·우회와 해결 구분·검증, 처리 보고서 양식), first-server 경로 끝에 추가 (52편)
- 01-02 dev: 실전 13번째 perm(shopapi 를 root 로 수동 실행해 로그·캐시가 root 소유 → User=shop 서비스가 Permission denied. 777·User=root 는 해결로 안 침). 셸: 서비스 s.writes 를 서비스 계정이 못 쓰면 1/FAILURE, chown -R, 장애 파일 mtime 형식 수정
- 01-02 dev: 실전 상황에 난이도(level 1~3) — /incident 카드에 입문·중급·고급 표시, incident list 에 ★
- 01-02 dev: 셸 sudo -u 계정 명령(그 계정 권한으로 실행, 없는 계정은 unknown user), perm 힌트에 sudo -u shop touch 로 재현
- 01-02 dev: 오류 사전 15개 항목에 '이 오류를 실전으로 풀어 보기' 상자(content/incidentErrors.js 연결표, 사전 렌더링에도, content-test 가 slug·제목 일치 확인)
- 01-02 dev: 학습 경로 8번째 incident-ready(장애 대응 실전 준비, 13개 상황별 글·연습 19단계), /incident 에서 연결, /paths#경로 로 들어오면 그 경로로 스크롤
- 01-02 dev: 새 모듈 lib/rocky/tls.js — openssl(x509 -dates/-subject/-modulus/-checkend/-text, req CSR·-x509, rsa·pkey, genrsa, s_client, verify, md5·sha256), httpd SSL(mod_ssl 패키지, 파일 없으면 httpd -t 오류, 키 짝 안 맞으면 AH02565 로 시작 실패), curl https (60)·-k·--resolve. 실전 14번째 cert(만료 인증서, /root/renew 의 새 인증서는 새 키 짝), 연습 ssl-cert-renew(39개), 오류 ssl-certificate-problem 연결
- 01-02 dev: 명령어 사전 openssl·dos2unix 추가, 개수 표기를 실제 84개로 맞춤(메뉴 설명·meta·FEATURES)
- 01-02 dev: 학습 글 ssl-certificate-renewal(현재 인증서 확인·CSR·받은 파일 구분·modulus·Apache/Nginx 차이·SELinux 라벨·PFX·만료 점검 스크립트, 53편), incident-ready 경로와 연습·오류에서 연결
- 01-02 dev: 실전 상황 정보를 lib/rocky/incidentData.js 로 분리 — 연습 목록·홈·내 학습·/incident 가 셸 코드(incident·tls) 없이 15KB 만 불러옴(전 58KB). 새 상황은 정보는 incidentData, 준비·판정은 incident.js
- 01-02 dev: 실전 15번째 lvm(/data 100%, 새 디스크 sdc 로 pvcreate·vgextend·lvextend -r; LV 만 늘리면 해결 아님). LVM·마운트·fstab 을 저장했다 되돌림(S.lvm 은 제자리 수정). 셸: LV fsUsed 로 df 사용률, 꽉 찬 LV 마운트에 쓰기·cp 는 No space left on device. 오류 lvm-insufficient-free-space 연결, 준비 경로에 lvm-add-extend
- 01-02 dev: 모의고사는 입문·중급·고급에서 하나씩 쉬운 순서로(버튼 문구도)
- 01-02 dev: 학습 글 lvm-extend-guide(PV·VG·LV, 새 디스크 추가, VMware 디스크 키운 뒤 rescan·growpart·pvresize, lvextend -r, xfs 못 줄임, 54편), storage-disk·incident-ready 경로, lvm 연습·오류에서 연결
- 01-02 dev: 실전 16번째 nofile(게이트웨이 Too many open files, limits.conf 는 서비스에 안 먹음 → drop-in LimitNOFILE + daemon-reload). 셸: systemd drop-in(<이름>.service.d/*.conf, status 의 Drop-In 줄, 바꾸면 daemon-reload 경고), systemctl show -p/--value, systemctl edit 안내, ulimit -n/-Hn/-a(limits.conf 반영), 서비스 needNofile. 오류 too-many-open-files 연결
- 01-02 dev: 연습 systemd-limit-dropin(40개, show·ulimit 비교·override.conf·daemon-reload), 실전 nofile 의 연습 링크·incident-ready 경로. README 명령어 사전 수 84 로 바로잡음
- 01-02 dev: 실전 17번째 sudo(sudoers.d/deploy 의 NOPASSWD 콜론 누락 + 0644 → 전원 sudo 불가). 판정: visudo -c 통과, %wheel·includedir 유지, deploy 는 NOPASSWD systemctl restart shopapi 만(ALL·파일 삭제는 실패). 판정에서 종료 코드는 runLine 뒤 S.last 로 본다. 오류 sudoers-parse-error·not-in-sudoers 연결
- 01-02 dev: 학습 글 too-many-open-files-limit(로그인 세션 vs systemd 한도, /proc/PID/limits, drop-in, 누수·CLOSE-WAIT, 55편), incident-ready 경로·연습·오류 페이지 연결
- 01-02 dev: 셸 procfs.js: pidof, pgrep(-l -a -f -u), cat /proc/PID/limits·status·cmdline(서비스는 LimitNOFILE 반영), ls /proc/PID/fd(root·본인만, needNofile 서비스는 1024 넘게), ls /proc 에 PID. 도움말 줄 추가
- 01-02 dev: 명령어 사전 visudo·pgrep(pidof)·ulimit 추가 (87개, 문구·README·FEATURES)
- 01-02 dev: 실전 18번째 port(입문, 재부팅 뒤 enabled 된 httpd 가 80 을 먼저 잡아 nginx bind 실패). 판정: nginx active·enabled, httpd 자동 시작 해제(또는 제거), curl -I Server nginx. 셸: 포트 충돌 시 nginx 는 [emerg] bind() 문구·failed 상태, curl -sI 같은 묶음 옵션의 -I 인식. 오류 address-already-in-use 연결
- 01-02 dev: /incident 카드를 쉬운 순으로 정렬, 거르기 버튼(전체·입문·중급·고급·안 푼 것, 개수 표시, 다 풀면 안내)
- 01-02 dev: 실전 19번째 repo(고급, 폐쇄망 tcpdump 설치: S.offline 이면 인터넷 저장소 Curl error (6), baseos 먼저). 판정: tcpdump 설치 + dnf repolist 에러 없음. 치우면 저장소 파일·repoOff·tcpdump·/mnt/iso 원래대로. extras repo 에 mirrorlist 줄. 오류 dnf-cannot-download-repomd 연결, incident-ready 경로에 local-repo-iso
- 01-02 dev: 셸 탭 완성에 incident 하위명령·상황 이름, systemctl 동작. systemctl cat(기본 unit 은 /usr/lib 경로로 만들어 보여 주고, 직접 만든 unit·drop-in 은 파일 그대로)
- 01-02 dev: 학습 글 closed-network-local-repo(Curl error 번호 읽기, ISO·sr0 마운트, local.repo, 인터넷 저장소 끄기, fstab nofail, httpd 사내 미러, 56편), closed-network·incident-ready 경로, local-repo-iso 연습·repomd 오류에서 연결
- 01-02 dev: 실전 20번째 journal(journald.conf SystemMaxUse=40G 로 / 96%). 판정: / <80%, SystemMaxUse ≤4G, journald 재시작, system.journal 남음(rm -rf 실패). 셸 journald.js: journalctl --disk-usage, --vacuum-size/time/files, --rotate, journald 재시작 때 SystemMaxUse 적용. 기본 /etc/systemd/journald.conf 추가
- 01-02 dev: 연습 journald-persist-limit(41개, /var/log/journal 만들기·SystemMaxUse·MaxRetentionSec·재시작·vacuum-time), 실전 journal 의 연습 링크·incident-ready 경로
- 01-02 dev: 셸 sshlogin.js: 같은 서버 ssh(-i -p -o BatchMode=yes, 명령은 그 계정으로 실행), sshd StrictModes(홈·.ssh·authorized_keys 소유자·go-w) 와 /var/log/secure 문구, 개인키 권한 경고, ssh-keygen(-t -f -N -C, -l), ssh-copy-id(같은 서버, 비밀번호 단계 생략). 실전 21번째 sshkey(root 가 권한 정리 → bad ownership or modes; StrictModes no·root 소유는 실패). 연습 ssh-key-login(42개), 오류 ssh-permission-denied-publickey 연결
- 01-02 dev: 실전 22번째 proxy(고급, nginx→8080 이 SELinux name_connect 로 502(13)). 판정: Enforcing 유지, curl 200, setsebool -P(boolsP). 셸 proxy.js: nginx -t/-T/-v/-s, 문법 틀리면 nginx 안 뜸, conf.d proxy_pass 를 읽어 curl 을 백엔드로(111·13 에러는 /var/log/nginx/error.log, AVC 는 ausearch). 기본 nginx.conf 에 conf.d include, 서비스 body 로 curl 응답, setsebool -P 기억·semanage boolean -l 실제 값, 도움말 '웹 서버' 줄
- 01-02 dev: /tools/nginx 에 '만들기·점검' 탭(NginxCheck.jsx, nginxCheckLogic.js). 점검은 블록 트리로 파싱해 문법 오류(; 누락·짝 없는 }·안 닫힌 블록, 줄 번호)와 취약(TLSv1·alias off-by-slash·인증서 없는 443·default_server 중복)·확인(Host·X-Forwarded-Proto·Upgrade 헤더, server_tokens, autoindex, proxy_pass 끝 / 불일치)·참고(SELinux, client_max_body_size) 판정. 시험 scripts/nginx-check-test.mjs 22개
- 01-02 dev: 연습 43번째 nginx-reverse-proxy-selinux(앱 9090 서비스 → nginx conf.d proxy_pass, ; 빠진 설정 nginx -t, 502·error.log 13·ausearch·setsebool -P). 셸: 직접 만든 서비스가 ExecStart·스크립트의 --server.port=/--port/-p/http.server/PORT= 로 포트를 잡고(ss 에 보임) 같은 포트면 Address already in use 로 실패, curl 에 기본 응답(HEAD 는 헤더만), systemctl status 아래에 그 유닛의 최근 로그 5줄, nginx -t 성공 문구는 stdout
- 01-02 dev: 실전 23번째 inode(중급, notifier 큐 폴더에 파일 수백만 개로 / inode 100%, df -h 는 여유). 셸 inode.js: 폴더 노드의 fakeFiles(개수만 가진 파일), du --inodes(-x -s -d), rm 큐/* 는 Argument list too long, ls 에 생략 안내, find -type f -mtime +N -delete 로 줄어듦. diskfull.js 의 df -i 가 fakeFiles 를 셈, IFree 0 이면 새 파일·mkdir 이 No space left on device. 기본 fs 에 /etc/cron.d/0hourly·/etc/crontab. 판정: IUse<90%, 큐 폴더 유지(소유자 notifier), cron.d·crontab 에 큐 정리 줄
- 01-02 dev: 연습 44번째 inode-exhaustion(inode-demo start 로 /var/cache/thumbs 에 파일 천만여 개, df -i·du --inodes·rm * 실패·find -mtime +7 -delete·/etc/cron.d). 실전 inode 의 연습 링크와 준비 경로에 연결. find -name 은 샘플 파일 이름에 glob 으로 맞춤
- 01-02 dev: 실전 24번째 expire(입문, 보안 조치로 batch 계정에 chage -M 90 → 만료, crond PAM ERROR). sec.js: pwExpired(마지막 변경일+최대일, -d 0, -E), 만료 계정은 su 가 password aged/root enforced 로 거부, chage -M -1 은 never. 판정: crontab 유지, login.defs PASS_MAX_DAYS 90 유지, Password expires never. 오류 사전 61번째 password-aged-token-no-longer-valid (README 59→61 바로잡음)
- 01-02 dev: 글 57번째 hardening-side-effects(보안 점검 조치 뒤 장애: PASS_MAX_DAYS 일괄 chage→배치 PAM ERROR, TMOUT→수작업 HUP, umask 027→403, faillock 반복 잠금, pam_wheel→su 스크립트, PermitRootLogin no→root 에이전트, 적용 전 확인 목록). 오류 사전 password-aged 와 준비 경로에 연결
- 01-02 dev: 실전 25번째 umask(중급, /etc/profile.d/hardening.sh umask 027 뒤 deploy 가 올린 파일 640·폴더 750 → nginx 403). 판정: 전 경로 curl 200, hardening.sh 유지, 다음 배포 흉내(deploy 로그인 umask + setgid 그룹 상속)도 200. 셸: 권한 검사에 그룹(소유자→그룹→기타), ls·stat 에 그룹, chown user:group·user:, chgrp, chmod 2xxx·g+s·X·-R, umask(-S, 셸마다, 로그인 때 /etc/profile·/etc/bashrc·/etc/profile.d/*.sh·~/.bashrc), 새 파일·폴더에 umask 와 setgid 그룹, find -exec {} \; / {} +, nginx·httpd 설치 때 nginx·apache 계정, /etc/profile.d 기본, nginx 가 conf.d root 의 정적 파일을 nginx 계정 권한으로 판단(403·404 와 error.log)
- 01-02 dev: 셸 본딩: 링크 끊김(N.down), miimon>0 이면 살아 있는 포트로 절체·0 이면 끊겨도 그대로(MII 도 up 으로 보임), primary 없으면 되돌아가지 않음, nmcli con mod 의 본딩 옵션은 con up 때 적용, ip link NO-CARRIER·state DOWN, ethtool(Link detected), ping 이 대상 망 연결의 링크 상태를 따름. (실전 bond 상황은 아직 안 만듦)
- 12-31 dev: 입문 학습 경로 linux-beginner(7번째, 홈 맨 앞), 학습 글 linux-first-commands·linux-pipe-redirection(46편), 명령 연습 linux-first-steps·linux-text-pipeline(32개, 새 분야 basic). 체험 셸에 `2>`·`2>>`·`2>&1` 순서·`<`·`&>`, `sort -t -k`, `ls -R`, awk 사칙연산. 체험 셸 스크립트 해석기 `lib/rocky/script.js`(if·for·while·인자·`$(( ))`·`[ ]`·`[[ ]]`·read·set -e·bash -n, 여러 줄 입력은 `> `, 함수·case 는 미지원, 한 번에 명령 2,000개까지)와 `tr`·`seq`·`basename`, 글 shell-script-basics(47편), 연습 linux-permission-basics·shell-script-first(34개). 글·절차서·연습 끝에 학습 경로 다음 단계(`components/PathNext.jsx`, prerender 에도)
- 12-20에 배포한 것(12-19 작업):
  - 체커 온라인 대국(`/play/checkers?mode=online`). 두 계정으로 로컬 서버에서 끝까지 둬 봄(서버 판정과 화면 엔진 판정 같음, 재대국 색 바꿈)
  - 오목 묘수풀이 150문제(씨앗 20261219, 20261220으로 50개씩 추가), 오목 전략 글(`/rules/omok-strategy`), 체스 체크메이트 패턴 글(`/rules/chess-checkmate-patterns`)
  - 영어 번역: 장기, 타자, 모의 주식, 채팅, 자유게시판, 후원, 강화, 과일 AI, 가사 맞히기
  - 새 도구: 텍스트 비교(`/tools/diff`), 비밀번호·UUID 생성(`/tools/random`), 포트 번호 조회(`/tools/ports`, `tools/portsData.js`), HTTP 상태 코드(`/tools/http`, `tools/httpStatusData.js`), systemd 서비스 파일(`/tools/systemd`, `tools/systemdLogic.js`), docker run→compose(`/tools/compose`, `tools/composeLogic.js`), 접속 로그 분석(`/tools/logs`, `tools/logLogic.js`, 12-23), YAML↔JSON(`/tools/yaml`, `tools/yamlLogic.js`, js-yaml은 이 도구를 열 때만 받음). 둘 다 정적 HTML에도 목록이 들어감
  - 새 글: diff·patch, 방화벽 기초, 502·503·504 원인 찾기, Docker Compose 입문, 기존 글 2편 보강
  - 12-25 dev: 후원 결제 수단 완성 — 토스페이·네이버페이·카드(KG이니시스) 요청값을 PortOne 문서대로(`lib/payParams.js`), 모바일 복귀 화면 `/donation/complete`, 웹훅 `/api/donation/webhook`, 본인 주문만 확인, 관리자 후원 탭과 전액 환불, 테스트 모드 표시(`VITE_DONATION_TEST=1`). 결제 회사별 켜는 순서는 [DONATION.md](DONATION.md#결제-회사-하나씩-켜는-순서). 실결제 시험은 사용자가 PortOne 테스트 채널을 만든 뒤에
  - 12-25 dev: 후원 정리 — 운영 빌드에 PortOne 가맹점 코드가 안 들어가 테스트 상점으로 결제창을 열던 것 확인. 실코드 없으면 카드·간편결제 숨김, 토스·카카오페이 송금 링크(수수료 없음) 추가, 글·절차서 끝 후원 안내(후원 수단 있을 때만), Jenkins 가 `/home/ubuntu/.tn_front.env`·`.tn_portone.env` 를 있으면 읽음. 설정법 [DONATION.md](DONATION.md). 커밋돼 있던 frontend/.env 의 DDNS 주석 삭제(기록에는 남음)
  - 12-25 dev: 학습 경로(`/paths`) 6개, 홈 첫 섹션 "어디서부터 볼까요"(이어서 하기), 홈 버튼을 "학습 경로 고르기"·"실무 절차서"로, 메뉴 학습·도구 맨 앞에 학습 경로. 글 끝까지 읽음 기록 `tn.read`(계정 저장 키에 추가, 서버 검사 정규식도 같이). sitemap 148
  - 12-25 dev: 관리자 콘텐츠 탭(`/admin#content`) — 글·절차서·연습·도구 개수, 계정 저장 회원 수(`/api/admin/learn-stats`), 점검 필요(끊긴 연결·관련 링크 없는 절차서), 최근 추가, 180일 넘게 안 고친 것, 콘텐츠 고치는 파일 안내. 같은 검사(`admin/contentAudit.js`)를 content-test 가 돌려 끊긴 연결이 있으면 시험 실패. 관련 링크 없던 절차서 9편에 글·도구 연결
  - 12-25 dev: 내 학습(`/my`)과 계정 저장 — 저장 버튼, 진도·연습 기록 모아 보기, 로그인하면 `/api/learn/progress` 로 다른 기기와 이어짐. 새 표 `learn_progress`(ddl-auto update 가 만듦). 배포 후 로그인해서 절차서 단계 체크 → 다른 브라우저에서 로그인해 /my 에 보이는지 확인 필요(로컬은 DB 비밀번호가 없어 서버 연동은 단위 시험까지만 함)
  - 12-25 dev: 목차(`components/Toc.jsx`) — 학습 글(h 블록 3개 이상)·절차서(섹션+단계). 1240px 이상은 오른쪽 고정·읽는 위치 강조, 좁으면 머리 아래 접이식
  - 12-27 dev: 학습 글 connection-error-messages(접속 오류 문구로 원인 가르기, 44편), 연습·장애 대응 경로에 연결
  - 12-27 dev: 명령 연습 port-not-reachable(30개, 장애 대응 경로에 추가), 셸에 lib/rocky/netdemo.js(net-demo, ssh client01 '명령', 연습 중 ip a·hostname -I 에 192.0.2.50 보조 주소)
  - 12-27 dev: 명령 연습 hpe-ssacli-disk-replace(29개, 스토리지 경로에 추가), 명령어 사전 ssacli(82개)
  - 12-27 dev: 도구 /tools/avc(SELinux 거부 로그 풀이, 24종), SELinux 두 연습의 관련 도구에 연결
  - 12-27 dev: 방문 통계 부풀리기 막기 VisitGuard(주소별 1분 60회, 하루 새 방문자 4명, 하루 새 경로 3000개 넘으면 /_other)
  - 12-27 dev: 명령 연습 closed-network-chrony(28개, 폐쇄망 경로에 추가). 셸에 lib/rocky/chrony.js(chrony.conf 를 읽는 chronyc·chronyd -Q·makestep, timedatectl set-timezone, ntp-demo), 시계 차이 S.clockSkew 를 now()·kst() 에 반영, 명령어 사전 chronyc(81개)
  - 12-27 dev: 명령 연습 selinux-web-403(27개, 보안 점검 경로에 추가). 셸에 lib/rocky/selctx.js(ls -Z, chcon, matchpathcon, restorecon 전후 표시, httpd 설정·SELinux 를 따르는 curl 403), httpd.conf 에 기본 <Directory> 블록, 명령어 사전 semanage·chcon(80개)
  - 12-27 dev: include-message=never, show-sql=false, @Valid·JSON 오류 400 처리
  - 12-27 dev: 예외 처리기 하나로(GlobalExceptionHandler 삭제), 500 에 내부 메시지 숨김, 시큐리티 AccessDenied 403, JWT 재발급 오류 401
  - 12-27 dev: 탈퇴 시 비밀번호 재확인(소셜 제외), 비밀번호 변경 시 refresh 토큰 전부 삭제·화면은 다시 로그인
  - 12-27 dev: 가입 입력 규칙 AccountRules(예전 @Size 는 그룹 누락으로 안 돌던 것), 가입 화면 비밀번호 8자·서버 문구 표시
  - 12-27 dev: 채팅 방어 — 비로그인 연결 발신·입장 차단, 없는 방 차단, 500자, 1초·600/시간, type 강제 CHAT
  - 12-27 dev: 계정별 글쓰기 제한 WriteThrottle(글 30초·20/시간, 댓글 5초·120/시간, 429)
  - 12-27 dev: /tools/systemd 에 유닛 파일 점검(checkUnit, scripts/systemd-check-test.mjs), 연습 화면 색 클래스 보강
  - 12-27 dev: nginx 일반 /api/ 본문 2MB(업로드 주소만 1GB, 요청 버퍼링 끔), 업로드 계정별 제한·10개·남은 디스크 2GB 확인, 413/507 안내 — nginx 설정이 바뀌므로 배포 뒤 업로드 한 번 확인 필요
  - 12-27 dev: logrotate 설정 점검기(/tools/logrotate, 23종), 셸에 gzip·zcat·logrotate·df -i, 명령어 사전 truncate·gzip·logrotate(78개), 디스크 연습 끝에 logrotate 재발 방지 단계
  - 12-27 dev: 명령 연습 disk-full-deleted-file(26개). 셸에 disk-demo(lib/rocky/diskfull.js), du -s·-d·-x·-a·-c, sort -h, truncate, ls -h 의 G, df 가 크기를 정한 파일(ISO·fallocate)을 / 사용량에 반영, 꽉 차면 > 쓰기 실패
  - 12-27 dev: 셸이 직접 만든 systemd 유닛을 읽고 실행(실패 코드 203/217), 명령 연습 systemd-unit-create(25개). 실패 상태는 failCode(sec.js 의 failed 와 별개)
  - 12-26 dev: 셸에 tar·$(…) 치환·date 형식·find 옵션 확장, 명령 연습 backup-script-cron(24개)
  - 12-26 dev: 명령 연습 access-log-analysis(23개) — 셸에 연습용 접속 로그(문서용 IP만, 스캐너 IP·500 섞음), 웹 배포 경로에 연결
  - 12-26 dev: 실습 셸에 awk·cut·xargs·diff·crontab·lsof (textops.js). awk 는 eval 없이 직접 해석. rocky-test 에 시험 추가
  - 12-26 dev: 사전 예시 "실습 셸에서 쳐 보기" — /play/linux?cmd= 로 입력 칸에 넣어 줌(자동 실행 안 함). 대상 예시는 시험이 실제 셸에서 돌려 봄
  - 12-26 dev: 도구 /tools/fstab — fstab+blkid 를 붙여 넣으면 응급 모드 원인(없는 UUID·칸 수·중복·_netdev/nofail·평문 비밀번호) 판정, 줄마다 고친 줄, 검증 순서. fstab 쓰는 절차서 4·연습 5·사전 mount 에 연결
  - 12-26 dev: 도구 /tools/sshd — sshd_config·sshd -T 를 붙여 넣으면 PermitRootLogin·세션 타임아웃·약한 암호 등 판정, 00-hardening.conf 조각과 적용 순서. 보안 절차서·연습·사전 ssh 에 연결
  - 12-26 dev: 홈에 "오늘의 명령어" 카드(한국 날짜로 매일 바뀜, home/TodayCommand.jsx)
  - 12-26 dev: 리눅스 명령어 사전 /commands (75개, 사용처 자동 연결, 검색·오프라인·prerender 313쪽). 메뉴 학습·도구에 추가. 절차서 단계·연습 1단계 아래 "명령 설명" 칩
  - 12-26 dev: 계정별 로그인 잠금(15분에 10번 틀리면 15분 잠금, 429+Retry-After, 화면 문구 auth.locked), 잘못된 로그인 본문 500→401. 보안 장치 모음 docs/SECURITY.md 새로
  - 12-25 dev: 명령 연습 `vmware-snapshot-cleanup`(22개, ESXi 셸 vim-cmd: getallvms·snapshot.get·removeall·task_list·consolidationNeeded)
  - 12-25 dev: 명령 연습 `slow-server-triage`(21개) — 체험 셸에 vmstat·iostat·mpstat·pidstat·sar 추가(`lib/rocky/perf.js`), `slow-demo start` 로 백업 tar 가 디스크를 막은 상황을 만들고 uptime·top·ps·vmstat·iostat 가 그에 맞게 바뀜, kill 4821·pkill tar 로 풀림. sar 시각은 지금 기준
  - 12-25 dev: 학습 글 `load-average-vmstat`(43편) — load 가 세는 것(R+D), vmstat 칸별 뜻, CPU·디스크·메모리 세 모양 예시, D 상태, steal, sar. 절차서 server-slow-triage·첫 서버 경로에 연결. 학습 글 끝 "이 내용을 쓰는 절차서·연습" 칸
  - 12-25 dev: 첫 화면 가볍게 — 게임 전용 글꼴(VT323·Cinzel·JetBrains 800 이탤릭)을 해당 게임 화면으로(`styles/siteFonts.js` / `gameFonts.js`), 4KB 미만 글꼴을 CSS 에 base64 로 넣던 것 끔(`assetsInlineLimit`). 첫 CSS 314→208KB(압축 130→56KB). 404·강화 화면의 외부 구글 폰트 요청 제거. 게임 HTML 에서 애드센스 스크립트 제외
  - 12-25 dev: 현장 절차서 3편 → 36편: vm-disk-grow-lvm(VM 디스크 늘린 뒤 growpart·pvresize·lvextend -r, 새 디스크 방식), server-slow-triage(느릴 때 CPU·메모리·디스크·네트워크 가르기, 증거 먼저), vmware-snapshot-cleanup(삭제와 Revert 구분, 통합, PowerCLI). 학습 경로 3곳에 연결
  - 12-25 dev: 오프라인 보기(PWA) — `public/sw.js`(화면 네트워크 우선·저장본, /assets 저장본 우선, API·로그인·채팅·관리자 제외), `manifest.webmanifest`, 내 학습의 "전체 저장"(절차서·글·연습 103화면, `lib/offline.js`), 끊기면 아래쪽 알림. 아이콘이 1024px JPEG 282KB 였던 것을 크기별 PNG 로(32px 1KB, 192px 21KB, 512, maskable, apple-touch). 캐시 이름을 바꾸면 sw.js 와 offline.js 둘 다
  - 12-25 dev: 소셜 로그인 고장 수정 — 버튼이 방문자 PC 의 localhost:8080 으로, 복귀 주소도 localhost 로 가던 것. `{baseUrl}` 복귀 주소, forward headers, 성공 뒤 같은 사이트 /cookie, https 에서만 Secure 쿠키. 콘솔 등록 전까지 버튼은 숨김(`VITE_SOCIAL_LOGIN=1` 로 켬). 순서는 [DEPLOYMENT.md](DEPLOYMENT.md#소셜-로그인-켜기)
  - 12-25 dev: 밝은 테마를 모든 일반 화면으로 확장 — 홈(터미널은 어두운 콘솔 유지)·게시판·로그인·가입·내 정보·소개·약관·후원. 게임·채팅·관리자는 `DARK_ONLY_RE` 로 제외, 처음 방문은 기기 설정을 따름. 고정 흰색 글자·반투명 흰색을 변수(`--tn-text`, `--tn-fg-rgb`)로 바꿈. MUI 화면은 html data-theme 를 지켜보고 테마를 바꿈
  - 12-25 dev: 읽기 화면 밝은 테마 — 글·절차서·연습·도구·자격증·검색·규칙 화면에서 헤더 ☀ 버튼으로 전환(`themeMode.js`, `theme-light.css`, localStorage `tn.theme`). 홈·게임은 어두운 화면 고정. 깜빡임 방지 판정이 index.html 머리에도 있으니 READING_RE 바꾸면 둘 다 고칠 것
  - 12-25 dev: 숨김 결정 — 섯다·고스톱·로또·롤·ARC Raiders(와 화투·섯다·고스톱 규칙 글)를 메뉴·푸터·홈(로또 패널)·기능 안내·사이트 검색·sitemap 에서 빼고 noindex(`nav.js` HIDDEN_PATHS, `isHiddenPath`). 주소로는 접속 가능. sitemap 230→147
  - 12-24 배포 `995ca83`(main). 구글 서치콘솔: sitemap 재제출 230개, rss.xml 추가, 색인 요청(/playbook, /drill, SELinux 글, 폐쇄망 커널 패치, SSH 포트 연습). 네이버 서치어드바이저는 도구로 접속 불가 → 사용자가 직접
  - 12-24 dev: 연습 windows-baseline-ps(net accounts, auditpol GUID, wevtutil, AutoShareServer, secedit 전후) → 20개
  - 12-24 dev: 명령 연습 목록 검색(`?q=`), 연습 페이지 검색 노출 문구를 지금 내용(LVM·SSH 포트·fstab·보안 점검·Proxmox)으로
  - 12-24 dev: 체험 셸 df -T·systemctl --failed·journalctl -p·last·dmidecode + 연습 server-first-check → 19개, rocky-test 1529
  - 12-24 dev: 연습 proxmox-vm-cli(qm create·set·snapshot·rollback, vzdump, qmrestore 시험 복원) → 18개
  - 12-24 dev: 체험 셸 getsebool·setsebool·ausearch·audit2why, SSH 포트 연습에 ausearch 단계, rocky-test 1358+
  - 12-24 dev: 학습 글 3편(selinux-basics-fix-not-disable, multipath-basics, sed-config-edit) → 42편, 관련 절차서·연습에서 연결
  - 12-24 dev: 절차서 목록 검색(`?q=`, 명령 내용까지)
  - 12-24 dev: 셸 연습 fstab-check(일부러 틀린 fstab 을 findmnt --verify 로 잡기, `expectFail` 단계 도입) → 연습 17개, rocky-test 1342
  - 12-24 dev: 체험 셸 findmnt(--verify: 없는 UUID·장치·마운트 지점, 종류 오타, 파일시스템 없음), LVM 연습에 findmnt --verify 단계, rocky-test 1271
  - 12-24 dev: 현장 절차서 5편(fstab-emergency-mode, multipath-san-lun, support-log-collection, ilo-network-setup, xfs-repair) → 33편
  - 12-24 dev: 체험 셸 보안 명령 `lib/rocky/sec.js`(sshd -t/-T, semanage, restorecon, authselect, faillock, chage, lastlog, grubby, sed, printf) + 셸 연습 2개(ssh-port-change, account-lock-policy) → 연습 16개, rocky-test 1245
  - 12-24 dev: 절차서 "작업 계획서로 인쇄"(PlanSheet, 인쇄 CSS: 머리글·광고·링크 숨김, 흰 배경, 단계마다 ☐)
  - 12-24 dev: 현장 절차서 6편 추가(root 비밀번호 재설정, SSH 포트 변경, Windows Server 기본 보안·원격 접속·Windows Update 복구, nginx 413) → 절차서 28편
  - 12-24 dev: 홈에 "현장에서 바로 쓰는 실무" 칸(`home/LatestPractice.jsx`, 절차서 4·연습 2, 최신순이되 분야가 겹치지 않게, 따로 받아 첫 화면 크기 그대로)
  - 12-24 dev: 실무 명령 연습 5개 추가(보안 점검 조치, 폐쇄망 커널 패치, 3PAR 디스크 교체, ESXi 업데이트, Windows SET 티밍), 연습 분야 9개, 연습별 prompt
  - 12-24 dev: 검색 노출 문구를 학습 중심으로(index.html 설명·키워드·WebSite 설명, 절차서 meta_desc), RSS에 실무 절차서 포함, 연습 페이지 사이트맵 lastmod
  - 12-24 dev: **현장 절차서 15편**(`content/playbooks-field.js`). 사용자의 Claude·ChatGPT·Gemini·Perplexity 대화 기록에서 업무 주제만 골라 일반화(고객사·IP·계정 제외, 쇼핑·개인 대화 제외). 절차서 분야 5→11개, "현장 절차" 표시, playbook-test는 mkfs·dd를 위험도 high에서만 허용
  - 12-23 dev: 체험 셸 LVM·NFS + 연습 2개(LVM 붙이기·늘리기, NFS 공유), df·lsblk 이름 칸 자동 폭. **실무 명령 연습**(`/drill`, 7개, 3단계 반복·셸에서 실제 실행), 체험 셸에 본딩·ISO 마운트·로컬 저장소·createrepo_c·스왑·heredoc 추가(`lib/rocky/ops.js`), `rocky-test`(연습을 셸에서 처음부터 끝까지 실행), 타자 게임·리눅스 셸·절차서에서 연습으로 가는 링크. **실무 절차서**(`/playbook`, 7편: 새 서버 초기 설정·nginx 설정 변경·HTTPS 인증서·Spring Boot systemd·MySQL 이전·디스크 꽉 참·Docker 버전 교체), 명령 상자 복사 버튼(학습 글에도), `playbook-test`, 운영기 "라이브러리 취약점 정리 기록"(`/learn/dependency-audit-spring-npm`), **사이트 방향을 리눅스·서버 학습 중심으로**(홈 문구·새 학습 글 6개, 메뉴 순서 학습·도구→게임→커뮤니티, 소개·검색 문구; MONETIZATION.md), 게임 메뉴 3열·작은 노트북은 설명 숨김(1024×768~1920 모두 화면 안), 스도쿠 입문 글(`/rules/sudoku-guide`, 판 그림 블록 `sudoku`는 rules-test가 엔진으로 검증), 첫 화면 JS 압축 220→162KB(MUI 테마를 MUI 화면만, 리눅스 체험 명령어 코드는 터미널 켤 때 받기), 폰 사용성(푸터·더 보기 링크 누르는 영역 넓힘, 360px 폰 오목 상단 줄 잘림, 페이지 받는 중 표시), `npm test`, npm 취약점 6→0(dompurify·i18next 26·js-yaml), pom.xml 정리(Boot 3.5.16, QueryDSL 취약점 수정판으로 교체, 안 쓰는 라이브러리 제거 → docs/DEPENDENCIES.md), 스도쿠(`/play/sudoku`, 난이도 4단계·오늘의 문제·메모·힌트·자동 저장), YAML 문법 함정 글(`/learn/yaml-pitfalls`, 예시는 js-yaml로 실제 파싱해 확인)
  - 강화 명예의 전당 상세에서 무기 접두어가 두 번 붙던 문제 수정
  - 배포 뒤 볼 것: 체커 온라인(두 계정), 영어 모드에서 위 화면들, 강화 명예의 전당 상세
- 노래 가사 맞히기(`/play/lyrics`)는 운영에 나갔지만 문제는 0개. 관리자가 공식 뮤직비디오로 문제를 등록해야 게임이 돌아감(처음엔 "등록된 문제가 없어요"). `lyric_quiz.channel` 열은 ddl-auto로 추가됨
- 12-13 배포 뒤 확인함: 새 글·수정일·sitemap 153개, `/api/health` UP, CSP 헤더, 게시판 목록. 사람이 볼 것: 게시판 이미지·영상 첨부 표시, 영어 선택 상태에서 새로고침, Jenkins 빌드의 Health Check 단계 통과
- DB 백업은 지금은 하지 않음(사용자 결정, 12-23). 자동 설치는 만들었다가 뺐음. 필요해지면 [OPERATIONS.md](OPERATIONS.md)의 수동 절차대로. 외부 감시 가입·설정은 사용자 몫
- 배포 뒤 사람이 확인해야 할 것: 리버시 온라인 대국(두 계정), 관리자 바·대시보드의 실제 수치, 모의 주식 큰 주문

## 작업 방법

- 작업은 `dev`에서 하고, 운영 배포는 `dev`를 `main`에 `Release: ...` 병합 커밋으로 합친 뒤 push. Jenkins가 화면을 먼저(약 1~2분), 서버를 나중에(그 뒤 약 2분) 바꿈
- 배포(`main` 병합·push)는 사용자가 그 메시지에서 "배포해줘"라고 할 때만 한다
- 배포가 끝나면 [CHANGELOG.md](CHANGELOG.md)에 한 줄 추가하고 이 문서의 "지금 상태"를 고친다
- 고친 뒤 시험 명령은 [DEVELOPMENT.md](DEVELOPMENT.md#시험)

## 다음 할 일 후보

| 후보 | 메모 |
|---|---|
| 오목 묘수풀이 추가 | 지금 150문제(마지막 씨앗 20261220). `node scripts/omok-puzzles-gen.mjs 300 --append <새 씨앗>`(기존 번호 유지, 8분쯤), 검증은 `omok-test.mjs` |
| 입문 글 추가 | `frontend/src/content/rules.js`에 항목 추가, 숫자는 `rules-test.mjs`로 엔진과 대조 |
| 영어 번역 | 아래 "남은 일" 참고 |

## 켜기 전 준비가 필요한 기능

### 자격증 이용권 결제 (`CERT_PAYMENT_ENABLED`, 기본 `false`)
1. 사업자 등록, 통신판매 고지, 이용약관·환불정책 작성 (`/terms`에 반영)
2. 문제 150개 직접 검수, 공식 시험 범위 확인. 모의고사 문항 수와 합격선은 이 사이트의 자체 기준이며 화면에도 그렇게 안내함
3. PortOne 실결제 설정, 웹훅 URL `https://tnhub.kr/api/cert/order/webhook` 등록
4. Jenkins 배포에 `PORTONE_IMP_KEY`, `PORTONE_IMP_SECRET`, 프론트 빌드에 `VITE_PORTONE_IMP_CODE` 추가. 지금은 기본값(테스트 키)이 쓰여 후원 결제도 함께 영향받음
5. 컨테이너에 `CERT_PAYMENT_ENABLED=true` 전달

### 로또 결과 메일
서버의 선택 환경 파일에 `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=true`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE=true`, `LOTTO_MAIL_FROM`을 넣으면 켜짐. 없으면 사이트 안 알림만 보냄.

### 롤 전적 검색
서버에 `RIOT_API_KEY`가 있어야 동작함.

### 광고
애드센스 광고 단위를 만든 뒤 `frontend/.env`에 `VITE_ADSENSE_SLOT_ARTICLE`, `VITE_ADSENSE_SLOT_TOOL`을 넣고 배포. 자세한 내용은 [MONETIZATION.md](MONETIZATION.md).

## 정해 둔 원칙

- 운영 비용이 드는 기능(유료 API 등)은 만들지 않는다. 나이 변환 사진은 이 이유로 취소했다 (커밋 `0d4eb26`).
- 쿠팡 파트너스는 하지 않는다. 수익은 광고 중심. 게임 화면에는 광고를 넣지 않는다.
- 외부 활동 이름은 닉네임 에고수. 공개 문서와 글에 개인정보와 서버 내부 정보를 넣지 않는다.
- 유료 결제는 약관·환불정책·사업자 정보가 준비될 때까지 꺼 둔다.
- 비밀값은 저장소에 넣지 않는다 (Jenkins Credentials, 서버 환경 파일).

## 남은 일

- 영어 번역이 안 된 화면: 관리자, 학습·규칙 글 본문. 영어 모드에서는 안내 띠가 뜸 (`components/KoOnlyNotice.jsx`의 목록, 번역하면 목록에서 뺀다). 장기·타자·모의 주식·채팅·자유게시판·후원·강화·과일 AI·가사 맞히기는 12-19에 번역(과일 AI 답변은 자료가 한국어라 한국어로 올 수 있음)(강화의 무기·등급·옵션 이름은 저장 값이 한국어라 화면에서만 `forge/forgeText.js`로 바꿈)(주식 종목 이름·뉴스 제목은 서버 데이터라 한국어 그대로)
- 학습 글 보강: 운영기 11편(12-12), 명령어 글 8편(12-13: find, tar, 프로세스, 포트, vim, Docker, Git 되돌리기, 사용자·sudo), 12-19에 diff·patch, 방화벽(firewalld·ufw), 502·503·504 원인 찾기, Docker Compose 입문 글 추가. 예전 기초 14편 중 12편은 12-13에 1,600~2,400자로 보강, 남은 2편(nginx HTTPS, SPA 사전 렌더링)도 12-19에 2,200자 넘게 보강
- 애드센스 재검토 요청: 색인된 페이지가 늘어난 뒤
- 네이버 서치어드바이저: sitemap 등록됨, RSS 제출함(2026-12-31, 사용자). 새 페이지는 배포 뒤 요청 → 웹 페이지 수집에 주소를 넣으면 됨(사용자가 직접)
- 푸터에 공개된 운영자 표기·이메일을 어떻게 할지 결정 (사용자 결정 대기)
