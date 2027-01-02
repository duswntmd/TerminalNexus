# 기능 목록

사이트의 모든 기능과 주소, 로그인 필요 여부입니다. 메뉴 정의는 `frontend/src/nav.js` 한 곳에 있고 머리글, 모바일 메뉴, 첫 화면 목록, 푸터가 함께 씁니다.

- 로그인 칸: **-** 필요 없음 / **쓰기** 보기는 누구나, 글쓰기 등은 로그인 / **필요** 들어갈 때부터 로그인
- 게임 규칙의 기준은 각 게임 폴더의 `RULES.md`입니다. 코드와 시험이 이 문서를 따릅니다.

## 학습

| 기능 | 주소 | 로그인 | 내용 |
|---|---|:-:|---|
| 학습 경로 | `/paths` | - | 8개 주제(리눅스가 처음이라면, 처음 서버를 맡았을 때, 장애 대응 실전 준비, 보안 점검 조치, 폐쇄망 운영, 스토리지·디스크 장애, 웹 서비스 배포, 가상화·홈랩)별로 글·절차서·연습을 보는 순서(`content/paths.js`). 끝낸 단계는 자동 표시: 글은 끝까지 읽으면(`tn.read`), 절차서는 모든 단계 체크, 연습은 ★ 하나 이상(`lib/pathProgress.js`). 홈 "어디서부터 볼까요"에 경로 카드와 다음 할 것(시작한 경로가 앞으로). 없는 slug 는 content-test 가 잡음. 글·절차서·연습 화면 끝에는 그 화면이 든 경로의 다음 단계가 나옴(`components/PathNext.jsx`). 모든 단계를 끝내면 완주 날짜 기록(배지, 내 학습 "완주한 학습 경로", 계정 저장) |
| 실무 절차서 | `/playbook` | - | 36편 (기본 7 + 현장 29). 실제 서버 작업을 "이럴 때 → 사전 점검 → 단계 → 확인 → 되돌리기 → 자주 막히는 곳" 순서로 정리 (`content/playbooks.js`). 목록에 검색 상자(제목·설명·환경·단계 제목·명령까지, 띄어 쓴 낱말 모두 포함, 주소 `?q=`), 명령마다 복사 버튼, 단계 완료 체크는 브라우저에 저장(`tn.playbook.<slug>`), "작업 계획서로 인쇄"(고객사·일시·대상 장비·작업자·확인자·비고를 채우면 표지 표 + 단계별 ☐ 체크 양식으로 인쇄/PDF, 입력값은 `tn.playbook.plan.<slug>`에만), 분야 필터 11개(서버 기본·보안 점검·웹·배포·DB·하드웨어·스토리지·가상화·Windows Server·홈랩·장애 대응), HowTo 구조화 데이터. 현장 절차서(`content/playbooks-field.js`, `source: 'field'`, "현장 절차" 표시)는 실제 유지보수 작업(폐쇄망 커널 패치·RPM 의존성, 보안 점검 조치, 폐쇄망 NTP, HPE SPP, RAID 재구성, 3PAR 디스크 교체, MSA FC 조닝, ESXi 패치, VMware 스토리지 교체, Windows 티밍·오프라인 패치, 본딩 장애, Proxmox, NAS 침해 점검, root 비밀번호 재설정, SSH 포트 변경, Windows 기본 보안·원격 접속·업데이트 복구, nginx 413, fstab 응급 모드, SAN LUN multipath, 지원용 로그 수집, iLO IP 설정, XFS 복구)을 고객사 정보 없이 일반화한 것 |
| 서버 학습 글 | `/learn` | - | 57편. 운영기 12편(이 사이트를 운영하며 겪은 장애와 해결, `content/opsArticles.js`)과 서버 기초 39편(명령어 글 `content/linuxArticles.js`, 그 외 `content/articles.js`) |
| 게임 규칙·족보 | `/rules` | - | 화투 48장, 섯다 족보·확률(확인기), 고스톱 점수 계산기, 렌주룰 금수, 리버시·장기·체스·체커 입문, 체스 체크메이트 패턴(국면은 `CHESS_MATES`, rules-test가 엔진으로 메이트 확인). 원문 `frontend/src/content/rules.js` |
| 리눅스마스터 2급 | `/cert` | - | 3과목 150문항, 미니 모의고사. 이용권 결제는 기본 꺼짐 |
| 오류 문구 사전 | `/errors`, `/errors/<문구>` | - | 61개(Rocky·RHEL 9 기준, 7분류). 오류 문구나 로그를 통째로 붙여 넣으면 아는 문구를 나온 순서대로 골라 줌(줄 번호·횟수, 한국어로 나온 문구도 일부 인식). 규칙에 안 맞으면 비슷한 문구를 보여 줌. 문구마다 보이는 모양, 뜻, 원인과 가르는 법, 확인 명령(실습 셸에서 쳐 보기), 고치는 순서, 현장 주의점, 관련 글·절차서·연습·도구. 붙여 넣은 글은 브라우저 안에서만 처리하고 주소에도 남기지 않음. 명령어 사전의 "이 명령으로 확인하는 오류", 사이트 검색 "오류 문구" 종류, 오프라인 저장, prerender 에 연결. 데이터 `content/errors.js`, 찾기 `content/errorMatch.js`, 시험 `scripts/errors-test.mjs` 관련 15개 항목은 장애 대응 실전 상황으로 연결(`content/incidentErrors.js`). |
| 리눅스 명령어 사전 | `/commands`, `/commands/<명령>` | - | 87개(Rocky·RHEL 9 기준, 9분류). 명령마다 형식, 자주 쓰는 형태(복사 버튼), 현장 주의점, 관련 도구, 함께 보는 명령. "이 명령을 쓰는 곳"은 절차서 단계 코드·연습 명령·글 코드 블록을 훑어 자동으로 찾음(`content/commandRefs.js`, pvs 항목은 vgs·lvs 처럼 함께 다루는 명령 포함). 목록에서 이름·설명·예시로 거르기, 사이트 검색에 "명령어" 종류로 나옴, 오프라인 저장 대상. 데이터 `content/commands.js`, 시험 `scripts/commands-test.mjs`. 절차서 단계와 연습 1단계(보고 치기) 아래에 "명령 설명" 칩으로 그 단계 명령의 사전 쪽을 연결(`components/CommandChips.jsx`). 홈에는 날마다 바뀌는 "오늘의 명령어" 카드. 한 줄짜리이고 셸이 아는 명령만 쓴 예시에는 "실습 셸에서 쳐 보기"(`/play/linux?cmd=`, 입력 칸에 넣기만 하고 실행은 Enter). 셸 명령 이름 목록 `content/shellCommands.js` 는 시험이 실제 셸과 대조하고 예시를 셸에서 돌려 command not found 가 없는지 확인 |
| 실무 명령 연습 | `/drill` | - | 44개 + 장애 대응 실전 모드(목록 위 버튼 → 실습 셸에서 incident start: DNS·디스크·inode 고갈·계정 만료·umask 403·프록시 502·저널 용량·LVM 확장·열린 파일 한도·sudoers 오류·SSH 키 권한·포트 충돌·폐쇄망 저장소·접속·폐쇄망 시간·느림·SELinux 403·계정 잠김·fstab·설정 오타·SSH 포트 변경·SSL 인증서 만료·서비스 계정 파일 권한·cron 백업(CRLF)·OOM 중 하나를 안내 없이, 힌트 3개, incident check 가 실제 상태로 판정, 해결 기록은 내 학습·계정에 저장, 이름 없이 받으면 안 푼 상황부터, incident exam 은 3개 이어 풀기, lib/rocky/incident.js) (입문 분야 5개: 리눅스 첫걸음·텍스트 다루기·권한·첫 셸 스크립트·case 와 함수로 만드는 start·stop·status 제어 스크립트. 홈 "현장에서 바로 쓰는 실무" 에는 입문 연습을 빼고 보여 줌. 다른 PC 에서 접속이 안 될 때 원인 찾기: 고객 PC(ssh client01) 와 서버를 오가며 No route to host(방화벽)·Connection refused(127.0.0.1 바인드) 구분, firewall-cmd --permanent·--reload, 실제 셸, 연습 상황 net-demo start), HPE ProLiant RAID 고장 디스크 교체(ssacli: 상태·구성·ADU 진단 파일·LED·재구성 진행률·우선순위), 폐쇄망 시간 맞추기: chrony 를 내부 NTP 로, chronyd -Q 로 먼저 시험·makestep, 실제 셸, 연습 상황 ntp-demo start), 웹 폴더를 옮겼더니 403: 아파치 설정(AH01630)과 SELinux 표시(AH00035) 구분, ls -Z·semanage fcontext·restorecon·matchpathcon, 실제 셸), 디스크 100% 원인 찾기(df·du -x·sort -rh·lsof +L1·truncate, 지운 파일을 붙잡은 서비스 재시작, 실제 셸, 연습 상황 disk-demo start), 내 프로그램을 systemd 서비스로(유닛 파일·daemon-reload·203/EXEC 원인 찾기, 실제 셸), 설정 백업 스크립트와 cron(tar·date·find -mtime·crontab, 복원 시험까지, 실제 셸), 웹 접속 로그 분석(awk·sort·uniq, 실제 셸, 연습 로그 /var/log/sample/access.log), 느린 서버 원인 찾기(vmstat·iostat·pidstat, 실제 셸), VMware 스냅샷 정리(vim-cmd), 본딩, ISO 로컬 저장소, createrepo_c 저장소, 스왑 파일, 고정 IP, LVM 붙이기·늘리기, 웹 서버+방화벽, NFS 공유, 보안 점검 조치, 폐쇄망 커널 패치, 3PAR 디스크 교체, ESXi esxcli 업데이트, Windows SET 티밍·기본 보안 조치, Proxmox qm·vzdump, 처음 보는 서버 현황 파악, Git 첫 푸시, SSH 포트 변경·계정 잠금 정책·fstab 검사(실제 셸)). 일부러 실패하는 단계는 `expectFail: true`(시험이 실패를 확인). 셸 없는 연습은 `prompt`로 장비 모양 프롬프트(cli%, [root@esxi01:~], PS C:\>)와 정해 둔 출력(`out`)을 보여 줌. 작업 하나를 명령 순서대로 "보고 치기 → 빈칸 채우기 → 외워서 치기" 3단계로 반복. 셸 연동 연습은 친 명령이 체험 셸에서 실제 실행돼 결과가 나옴. 힌트 없이 끝낸 단계만 ★ 기록(브라우저 저장 `tn.drill.<slug>`). 데이터 `content/drills.js` |
| 장애 대응 실전 모드 | `/incident` | - | 25가지 상황 목록(접수 내용·접은 힌트·단계별 연습 링크), 상황별 바로 시작 버튼, 무작위·모의고사, 내 기록(푼 상황 n/11, 최고 시간). 메뉴 학습·도구, 홈 실전 띠·연습 목록에서 연결 (`pages/incident/IncidentPage.jsx`, 정보는 `lib/rocky/incident.js` 의 INCIDENT_LIST) |
| 리눅스 실습 | `/play/linux` | - | 브라우저에서 동작하는 Rocky Linux 9.6 셸. 셸 스크립트(`lib/rocky/script.js`): if·case(글롭·| 패턴, ;; 빠뜨리면 문법 오류)·for·while, 함수(local·return·재귀 100단계, 스크립트 안 함수는 밖에 안 남음, type·declare -F·unset -f), $( ) 25단계. 직접 만든 유닛(/etc/systemd/system/*.service): daemon-reload 전에는 옛 내용과 경고, ExecStart 가 없거나 실행 권한이 없으면 203/EXEC, User= 가 없으면 217/USER 로 failed, [Install] 없으면 enable 거절. 텍스트·작업 명령(`lib/rocky/textops.js`): tar(c·t·x, z·v·f, -C), $(명령) 치환(3단계까지), date +%F 같은 형식, find -maxdepth·-mtime·-size·-perm·-delete, awk(-F·조건·print 칸·+=·++·BEGIN/END, 입력 글을 eval 하지 않고 직접 해석), cut, xargs(-n·-I·-0), diff(-u), crontab(-l·-r·- 표준 입력·파일, 형식 검사), lsof(dnf install lsof 뒤 -i :포트·+L1). 디스크(`lib/rocky/diskfull.js`): disk-demo 연습 상황(큰 로그 + 지웠지만 열린 파일로 / 100%), df 가 크기를 정한 파일을 사용량에 반영, df -i(inode), du -s·-d·-x·-a·-c, sort -h, truncate, 꽉 차면 > 쓰기 실패. 로그 돌리기(`lib/rocky/logrot.js`): gzip·gunzip·zcat, logrotate -d·-f·-v(/etc/logrotate.conf 와 logrotate.d include, rotate 개수·compress·delaycompress·copytruncate·create·dateext·size·maxsize·missingok·notifempty). 접속 장애 연습(`lib/rocky/netdemo.js`): net-demo 가 127.0.0.1 에만 붙은 webapp(8080)과 닫힌 방화벽을 만들고, ssh client01 '명령' 으로 다른 PC 에서 curl·nc·ping, ss 가 실제 바인드 주소 표시, 설정을 고치고 재시작해야 반영. 시간 동기화(`lib/rocky/chrony.js`): chronyd 가 /etc/chrony.conf 를 읽어 소스 선택(모르는 지시어면 시작 실패), chronyc sources(-v)·tracking·makestep·activity·sourcestats, chronyd -Q(시계를 안 바꾸고 차이만), makestep 설정대로 한 번에 맞추기, 시계 차이가 date·로그 시각에 반영, timedatectl set-timezone·set-ntp·list-timezones, 연습 상황 ntp-demo(폐쇄망·DNS 안 됨·277초 늦음, 내부 NTP 192.0.2.10). SELinux 파일 표시(`lib/rocky/selctx.js`): ls -Z·-lZ·-dZ, chcon(-R·--reference), matchpathcon(-V), restorecon 이 실제 바뀌기 전후 표시와 -n 미리 보기, mv 는 표시를 들고 가고 새 파일은 폴더 표시를 물려받음, id -Z, httpd -t·apachectl configtest, curl 이 httpd 의 DocumentRoot·`<Directory>` Require·SELinux 표시를 따라 200/403/404 와 error_log(AH01630·AH00035·AH00132)·AVC 기록. 성능 명령(`lib/rocky/perf.js`): vmstat·iostat·mpstat·pidstat·sar, slow-demo 연습 부하. `?cmd=` 로 입력 칸에 명령을 넣어 열 수 있음. 실무 명령(`lib/rocky/ops.js`): nmcli 본딩·고정 IP(상태 유지, `/proc/net/bonding`), ISO·DVD 마운트·umount·`mount -a`, `.repo` 파일을 읽는 dnf repolist·download·config-manager --set-disabled, createrepo_c, dd·mkswap·swapon, LVM(새 디스크 sdb 20G·sdc 10G, pvcreate~lvextend -r·xfs_growfs·lvreduce xfs 거절, mkfs·blkid, fstab UUID=, findmnt·findmnt -s·findmnt --verify 로 재부팅 전 fstab 검사), NFS(/etc/exports·exportfs·showmount·mount -t nfs, 공유 폴더 내용이 실제로 보임), 여러 줄 입력 `cat > 파일 <<EOF`. 보안 점검 명령(`lib/rocky/sec.js`): sshd -t/-T(sshd_config.d 포함 첫 값 우선, 오타 잡기), systemctl restart sshd 가 설정 오류·SELinux 미등록 포트면 실패하고 journalctl 에 Bind ... Permission denied, ss 가 실제 듣는 포트 표시, semanage port/fcontext, restorecon -Rv, getsebool·setsebool, df -T, systemctl --failed(재시작 실패한 서비스 표시)·reset-failed, journalctl -p err, last, dmidecode, ausearch -m avc(sshd 포트 거부 때 AVC 기록)·audit2why, authselect, faillock, chage, lastlog, grubby, sed(s///·d·p·a·i·c, 주소, -n -E -i.bak), printf 인증서(`lib/rocky/tls.js`): openssl x509·req·rsa·genrsa·s_client·verify·md5, httpd SSL(mod_ssl 필요, 키 짝 안 맞으면 AH02565), curl https 의 (60) 오류(만료·자체 서명·이름 불일치)와 -k. CRLF 스크립트(bad interpreter, cat -A, dos2unix), sudo -u. |

## 도구

| 기능 | 주소 | 로그인 | 내용 |
|---|---|:-:|---|
| 개발·인프라 도구 | `/tools` | - | 24종 (nginx 생성기에 점검 탭(붙여 넣은 설정·nginx -T 의 문법 오류 줄 번호, Host·X-Forwarded-Proto·웹소켓 헤더, alias off-by-slash, TLSv1, autoindex, server_tokens, 127.0.0.1 백엔드의 SELinux 안내), SELinux 거부(AVC) 로그 풀이(ausearch 원문·-i 형식·journalctl audit 줄을 읽어 누가·무엇을·하려던 일로 풀고, 같은 거부를 묶고, 원인별로 semanage fcontext·port, restorecon, setsebool -P, inode 로 경로 찾기를 제안, `lib/avc.js`, 시험 `scripts/avc-test.mjs`), logrotate 설정 점검(문법 오류·오타 옵션·닫지 않은 블록, rotate 0·폴더 전체 *·copytruncate/재열기 없음·size 와 daily 혼동·sharedscripts, 권장 설정과 확인 명령, 해석기 `lib/logrotate.js` 는 체험 셸과 함께 씀, 시험 `scripts/logrotate-test.mjs`), fstab 검사(blkid 와 UUID 대조, 칸 수·중복·네트워크 옵션·평문 비밀번호, 줄마다 고친 줄, 시험 `scripts/fstab-test.mjs`), sshd_config 보안 점검(양호·취약 판정, 처음 값 우선·Include 순서 반영, 고칠 조각 생성, 시험 `scripts/sshd-test.mjs`), JSON, YAML↔JSON 변환, Base64, JWT, 타임스탬프, 정규식, 해시, 텍스트 비교(diff), 비밀번호·UUID 생성, 서브넷, 포트 번호 조회, HTTP 상태 코드, 접속 로그 분석, RAID, cron, chmod, nginx 설정·systemd 서비스 파일 생성과 가지고 있는 유닛 점검(셸 리디렉션·& 백그라운드·구역 틀린 키·오타 키·root·Restart·WantedBy·Environment 비밀번호), docker run→compose 변환 등). 입력값을 서버로 보내지 않음 |
| 로또 6/45 | `/lotto` | 쓰기 | 당첨번호 자동 갱신, 통계, 번호 생성. 내 번호 저장·결과 알림은 로그인 |
| ARC Raiders 정보 | `/games/arc-raiders` | - | 맵·적·무기·재료·퀘스트 (MetaForge 중계) |
| 롤 전적 검색 | `/games/lol` | - | 소환사 전적·랭크·챔피언 (Riot API, 서버에 키가 있어야 동작) |

## 커뮤니티

| 기능 | 주소 | 로그인 | 내용 |
|---|---|:-:|---|
| 자유게시판 | `/freeboard` | 쓰기 | 마크다운 에디터, 이미지·영상, 좋아요·싫어요(둘 중 하나), 댓글·대댓글. 제목 200자, 본문 2만 자, 댓글 1000자 |
| 실시간 채팅 | `/chat` | 필요 | 전체 채팅, 익명 채팅, 귓속말(`/w`, `/r`) |
| 과일 AI | `/fruit-ai` | 필요 | Gemini와 RAG로 과일 효능 질의응답. 질문 200자, 1인 하루 30회 ([FRUIT_AI.md](FRUIT_AI.md)) |

## 게임

게임 화면에는 광고를 넣지 않습니다. 온라인 대국은 모두 로그인이 필요하고, 판의 기준은 서버입니다(서버 규칙으로 수를 검증).

| 게임 | 주소 | AI | 2인(한 기기) | 온라인 | 규칙 문서 |
|---|---|:-:|:-:|:-:|---|
| 모의 주식 | `/play/stock` | | | 매매는 로그인 | 아래 따로 설명 |
| 장기 | `/play/janggi` | 3단계 | ✓ | ✓ | 코드 주석 (`janggi/engine.js`) |
| 체스 | `/play/chess` | 3단계 | ✓ | ✓ | 코드 주석 (`chess/`) |
| 오목 | `/play/omok` | 3단계 | ✓ | ✓ | [omok/RULES.md](../frontend/src/pages/play/omok/RULES.md) (렌주·일반·자유룰, 묘수풀이 150문제, 늘릴 때는 `omok-puzzles-gen.mjs 300 --append 씨앗`으로 번호 유지) |
| 리버시 | `/play/reversi` | 3단계 | ✓ | ✓ | [reversi/RULES.md](../frontend/src/pages/play/reversi/RULES.md) |
| 체커 | `/play/checkers` | 3단계 | ✓ | ✓ | [checkers/RULES.md](../frontend/src/pages/play/checkers/RULES.md). 온라인(`?mode=online`)은 리버시 온라인과 같은 방식: 서버 `domain/checkers`(`CheckersRules`가 `engine.js`와 같은 규칙으로 수 검사), STOMP `/app/checkers/room/{id}/action` (START·MOVE{from,path}·RESIGN·REMATCH·CHAT·LEAVE), 한 수 15·30·60초, 재대국은 흑백 바꿈 |
| 스도쿠 | `/play/sudoku` | 4단계 | - | - | 혼자 하기만. `sudoku/engine.js`: 답이 하나뿐인지 확인하며 칸을 뚫는 생성기, 쉬움·보통은 싱글 기법만으로 풀림·어려움·최고는 안 풀림을 보장(`sudoku-test.mjs`). 오늘의 문제는 날짜 시드라 모두 같은 문제. 진행·최고 기록은 localStorage(`tn.sudoku.*`) |
| 고스톱 맞고 | `/play/gostop` | ✓ | | ✓ | [gostop/RULES.md](../frontend/src/pages/play/gostop/RULES.md) (가상 포인트) |
| 섯다 | `/play/seotda` | 1~3명 | | 2~4명 | [seotda/RULES.md](../frontend/src/pages/play/seotda/RULES.md) (가상 포인트) |
| 강화 | `/forge` | | | 필요 | 무기 +20까지, 랭킹 |
| 타자 게임 | `/play/typeracer` | | | 순위 기록만 로그인 | 실무 명령어 60초 레이스 |
| 노래 가사 맞히기 | `/play/lyrics` | | | 2~8명 (로그인) | 두 가지 모드: **빈칸 가사**(가사 한 줄의 빈칸을 1~5번 중에 고름)와 **곡 제목**(하이라이트를 듣고 제목을 고름, 오답은 등록된 다른 곡 제목이라 서로 다른 곡이 5곡 이상 있어야 함). 가사 없이 영상·구간만 등록한 문제는 곡 제목 모드에만 나옴. 게임 첫 화면에 모드별 등록 수(`GET /api/lyric-quiz/stats`)를 보여 주고 모자라면 시작 버튼을 막음. 관리자에게는 게임 화면 오른쪽 위에 "곡 넣기·관리" 버튼(→ `/admin#lyrics`). 관리자 가사 퀴즈 탭은 곡 목록이 중심: 맨 위 도구 줄(+ 곡 추가, 여러 곡 한꺼번에 추가, 검색, 선택 삭제), 행마다 ▶ 듣기·수정·끄기/켜기·삭제, 머리에 곡 수·빈칸 가사 문제 수. "여러 곡 한꺼번에 추가": `주소 | 1:05-1:15 | 가사(선택)` 줄을 붙여 넣으면 영상 제목에서 곡 제목·가수를 짐작(`songGuess.js`)하고 오답을 만들어 미리보기 표로 보여 주고, 고른 줄만 저장(경고 영상은 기본 해제, 막힌 영상은 저장 불가). 공식 유튜브 영상의 하이라이트 구간을 틀고(문제마다 20초, 다시 듣기 2번, 키보드 1~5). 음원은 저장하지 않음. 문제는 관리자 화면 "가사 퀴즈" 탭에서 등록(유튜브 주소, 구간, 정답을 [대괄호]로 감싼 가사 한 줄, 오답 4개). 오답 추천(`choiceMaker.js`)은 정답 자리에 넣어도 말이 되는 후보를 종류별로 보여 줌: 소리 비슷한 실제 낱말, 뜻 비슷한 낱말, 조사·어미 바꾸기(받침에 맞게 을/를 등 자동 수정). 영상 주소를 넣으면 YouTube oEmbed(무료)로 채널·제목을 확인해 방송·커버·노래방 영상이면 경고, 퍼가기 막힌 영상은 저장 막음. 여럿이 하기(`?mode=online`)는 서버가 시간·정답을 쥐고(`LyricRoom`, 메모리) 모두에게 같은 문제를 같은 시각(playAt)에 보냄. 정답 100점+속도 보너스 최대 50점, 다 고르면 바로 공개, 방장이 나가면 다음 사람이 방장. STOMP `/app/lyrics/room/{id}/action` (START·ANSWER·LEAVE·CHAT). 게임 응답에는 정답·곡 이름이 없고 고른 뒤 `/api/lyric-quiz/{id}/check`로 확인 |
| 터미널 해킹 | `/play/terminalhack` | | | | 단어 속 암호 추리 |
| 해커 모드 | `/play/hackermode` | | | | 해커 콘솔 연출 |

### 모의 주식

한국 거래소 방식을 흉내 낸 가상 거래소입니다. 규칙 코드는 `domain/stock/service/StockRules.java`, `BookDepth.java`.

- 1시간이 1거래일. 정시마다 장 마감, 종가가 다음 기준가
- 3초마다 시세가 움직임 (추세 + 적정가 회귀 + 무작위, 가끔 호재·악재 뉴스)
- 호가 단위, 상·하한가 ±30%, 수수료 0.015%, 매도 거래세 0.18%
- 10단 호가. 큰 주문은 1호가 잔량을 다 먹으면 다음 호가로 넘어가며 체결(평균 체결가), 시세도 그만큼 움직임
- 지정가가 호가에 닿는 만큼은 바로 체결, 나머지는 미체결로 대기
- 실현손익 기록, 관심종목(★, 이 브라우저에만 저장), 계좌 초기화, 총자산 랭킹
- 처음 현금 1,000,000원. 실제 돈과 관계없음

## 관리자

관리자 계정에만 보입니다. 자세한 내용은 [ADMIN.md](ADMIN.md).

| 기능 | 주소 |
|---|---|
| 관리자 바 (모든 페이지 맨 위: 오늘 방문, 조회, 서버 상태, 바로가기) | 모든 페이지 |
| 대시보드: 방문 통계, 서버 상태, 게시판 관리, 공지 | `/admin` |
| 회원 관리 | `/admin/users` |

## 공통

- 내 학습 (`/my`, 머리글 "내 학습"): 저장한 글(글·절차서·연습 머리의 ☆ 저장, `tn.bookmarks`), 진행 중인 절차서(완료 단계 막대·계획서 유무), 명령 연습 기록(단계별 ★·최고 시간). 로그인 없이 브라우저에 저장되고, 로그인하면 `/api/learn/progress`(GET·PUT, `learn_progress` 표, 회원당 한 줄 JSON, 200KB·600키·키 형식 검사)로 계정에 함께 저장. 로그인 확인 때 한 번 합치고(완료 단계 합집합, 연습은 더 좋은 기록, 계획서는 이 기기 칸 우선, 저장 목록은 나중에 바뀐 쪽), 이후 바뀔 때마다 2초 모아서 올림(`lib/learnSync.js`, 시험 `learnsync-test.mjs`). 탈퇴·관리자 삭제 때 함께 지움. 검색엔진 색인 제외
- 목차: 학습 글·절차서. 넓은 화면은 오른쪽 고정, 좁으면 접이식 (`components/Toc.jsx`)
- 학습 글 끝 "이 내용을 쓰는 실무 절차서·연습": 절차서·연습의 related.learn 을 거꾸로 모아 보여 줌(최대 6개, 미리 만든 HTML 에도 링크). `pages/learn/relatedPracticeList.js`
- 오프라인 보기: 한 번 연 화면은 인터넷이 끊겨도 열림. 내 학습의 "전체 저장"으로 절차서·학습 글·연습 전부 저장, 저장 안 된 주소는 저장된 화면 목록을 보여 줌. 홈 화면에 앱으로 설치 가능 (`public/sw.js`, `src/lib/offline.js`)
- 밝은·어두운 화면: 머리글 ☀/☾ 버튼. 홈·학습·게시판·회원·소개·후원 등 모든 일반 화면에 적용, 처음 오면 기기 설정(prefers-color-scheme)을 따름 (`themeMode.js`, `theme-light.css`, MUI 는 `MuiTheme.jsx` 가 `lightTheme` 로 바꿔 끼움). 게임판·채팅·관리자(`DARK_ONLY_RE`)는 어두운 화면 고정. 반투명 흰색은 `rgba(var(--tn-fg-rgb), a)` 로 써야 밝은 화면에서 뒤집힘
- 숨긴 페이지: 섯다·고스톱·로또·롤·ARC Raiders 와 화투·섯다·고스톱 규칙 글은 메뉴·푸터·홈·기능 안내·사이트 검색·sitemap 에서 빠지고 noindex (`nav.js` HIDDEN_PATHS). 주소로는 열림. 로또 칸만 홈에 다시 보임(2026-12-30)
- 사이트 검색 (`/search`): 머리글의 돋보기 또는 `/` 키(게임 화면 제외), `Ctrl+K`. 학습 글 본문, 실무 절차서, 규칙 글, 도구, 메뉴를 화면에서만 찾음 (서버 요청 없음, `content/searchIndex.js`). 검색 결과 페이지는 검색엔진 색인 제외
- 상태 확인 (`/api/health`): 외부 감시용, 로그인 불필요 ([OPERATIONS.md](OPERATIONS.md))
- 회원가입과 로그인: JWT(액세스·리프레시 토큰), Google·Naver 로그인
- 한국어와 영어 (i18next). 일부 화면은 아직 한국어만이고, 영어 모드에서 그 화면을 열면 위에 "한국어로만 제공" 안내와 한국어 전환 버튼이 뜸 (`components/KoOnlyNotice.jsx`, 목록은 [HANDOFF.md](HANDOFF.md#남은-일))
- 후원: PortOne 결제 (`/donation`)
- 사이트 공지 띠: 관리자가 띄우면 모든 화면 맨 위에 표시
- 방문 통계: 페이지를 열 때 경로만 기록 (IP 원본은 저장하지 않음, [ADMIN.md](ADMIN.md#방문-통계를-세는-방식))
