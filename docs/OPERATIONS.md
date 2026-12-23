# 운영: 백업과 장애 감시

라즈베리파이 한 대로 운영하므로, 저장 장치가 고장 나거나 서버가 멈추는 경우를 대비해 두 가지를 갖춥니다.

1. **DB 백업**: 매일 자동으로 뜨고, 다른 장치에 한 벌 더 둡니다
2. **장애 감시**: 바깥에서 몇 분마다 사이트를 확인하고, 멈추면 휴대폰으로 알립니다

스크립트는 저장소의 [`ops/`](../ops) 폴더에 있습니다. 비밀번호는 저장소에 넣지 않고 서버의 설정 파일에만 둡니다.

| 파일 | 어디서 실행 | 하는 일 |
|---|---|---|
| [`ops/install-server.sh`](../ops/install-server.sh) | 운영 서버 (Jenkins가 배포 때마다) | 아래 백업 스크립트·접속 설정·cron·로그 정리를 설치하고 맞춤 |
| [`ops/mysql-backup.sh`](../ops/mysql-backup.sh) | 운영 서버 (cron, 매일) | `mysqldump` → gzip, 끝까지 쓰였는지 확인, 14일 지난 파일 삭제, 두 번째 사본 복사 |
| [`ops/restore-test.sh`](../ops/restore-test.sh) | 운영 서버 (한 달에 한 번) | 가장 최근 백업을 임시 DB에 넣어 보고 주요 표 행 수 확인, 임시 DB 삭제 |
| [`ops/check-site.sh`](../ops/check-site.sh) | 운영 서버가 **아닌** 장비 (cron, 5분마다) | `/api/health` 확인, 상태가 바뀔 때만 기록·알림. 외부 감시 서비스를 쓰면 필요 없음 |

## 상태 확인 주소

```
GET https://tnhub.kr/api/health
200 {"status":"UP"}        서버와 DB 정상
503 {"status":"DB_DOWN"}   서버는 떴지만 DB 연결 실패
연결 안 됨 / 502           서버(컨테이너)가 멈춤
```

- 로그인 없이 부를 수 있고, 버전·메모리 같은 내부 정보는 내보내지 않습니다 (`api/HealthController.java`, 시험 `HealthControllerTest`)
- 첫 화면(`/`)만 확인하면 nginx만 살아 있어도 정상으로 보이므로, 감시는 이 주소로 합니다

## 장애 감시 설정 (사용자가 직접)

무료 외부 감시 서비스(예: UptimeRobot 무료 요금제, 5분 간격)를 권장합니다. 계정 만들기와 설정은 직접 해야 합니다.

1. 감시 서비스에 가입하고 앱을 휴대폰에 설치합니다 (알림 받기용)
2. 새 감시 항목을 만듭니다
   - 종류: HTTP(s) 또는 Keyword
   - 주소: `https://tnhub.kr/api/health`
   - Keyword를 쓸 수 있으면 `UP`이 **없을 때** 알림으로 설정
   - 간격: 5분
3. 알림 받을 곳: 앱 푸시, 이메일
4. 시험: 감시 항목의 주소를 잠시 `https://tnhub.kr/api/health-x`(404)로 바꿔 알림이 오는지 보고 되돌립니다

외부 서비스를 쓰지 않는다면 집의 다른 PC에서 `ops/check-site.sh`를 cron으로 돌립니다. 알림은 `NOTIFY_CMD`에 명령을 넣어 보냅니다 (스크립트 머리말 참고).

알림이 왔을 때 확인 순서는 [TROUBLESHOOTING.md](TROUBLESHOOTING.md)의 정기 점검표와 같습니다: 다른 통신망에서도 안 열리는지 → `docker ps` → `docker logs --tail 100 tn_container` → `df -h`, `free -h`.

## DB 백업 설치

**자동입니다.** `main` 배포 때 Jenkins의 Server Ops 단계가 `ops/install-server.sh`로 스크립트, 접속 설정 파일(앱과 같은 `tn` 계정), 매일 cron, 로그 정리를 설치합니다 ([DEPLOYMENT.md](DEPLOYMENT.md#서버-백업-설정-자동-적용-server-ops)). 결과는 Jenkins 빌드 로그의 `[install-server]` 줄과 서버의 `/var/log/tn-mysql-backup.log`에서 봅니다.

아래 수동 절차는 Jenkins 없이 설치하거나, 읽기 권한만 있는 백업 전용 계정으로 바꾸고 싶을 때 참고합니다. 전용 계정을 쓰려면 Jenkins의 Server Ops 단계에서 넘기는 사용자와 Credential도 함께 바꿔야 합니다(그렇지 않으면 다음 배포 때 `tn` 계정으로 되돌아감).

### 1. 백업 전용 DB 계정

읽기에 필요한 권한만 줍니다.

```sql
CREATE USER 'tn_backup'@'localhost' IDENTIFIED BY '새_비밀번호';
GRANT SELECT, SHOW VIEW, TRIGGER, LOCK TABLES ON tn.* TO 'tn_backup'@'localhost';
```

### 2. 접속 설정 파일

```bash
sudo mkdir -p /etc/tn-backup && sudo chmod 700 /etc/tn-backup
sudo tee /etc/tn-backup/my.cnf > /dev/null <<'EOF'
[client]
user=tn_backup
password=새_비밀번호
host=127.0.0.1
EOF
sudo chmod 600 /etc/tn-backup/my.cnf
```

`mysqldump`가 없으면 `sudo apt install mysql-client`로 설치합니다.

### 3. 스크립트 설치와 첫 실행

```bash
sudo install -m 755 ops/mysql-backup.sh /usr/local/bin/tn-mysql-backup
sudo /usr/local/bin/tn-mysql-backup          # "완료: ... (크기)"가 나오면 성공
ls -lh /var/backups/tn-mysql/
```

### 4. 매일 자동 실행

`ops/cron.d/tn-backup`이 `/etc/cron.d/`에 설치됩니다(매일 4시 10분). 예전에 `sudo crontab -e`로 같은 줄을 넣었다면 하루에 두 번 돌게 되니 그 줄은 지웁니다. 두 번째 사본은 서버의 `/etc/tn-backup/env`에 적습니다.

```bash
echo 'COPY_TO=/mnt/usb-backup/tn-mysql' | sudo tee /etc/tn-backup/env
```

- 같은 SD카드·디스크에만 두면 장치가 고장 날 때 백업도 같이 사라집니다. USB 디스크, 집의 다른 PC, 무료 클라우드 저장소 중 한 곳에 사본을 둡니다
- 로그 확인: `tail /var/log/tn-mysql-backup.log`

### 5. 복원 시험 (한 달에 한 번)

임시 DB를 만들고 지울 수 있는 계정 설정이 따로 필요합니다 (`/etc/tn-backup/admin.cnf`, 같은 형식, 권한 600).

```bash
sudo ./ops/restore-test.sh        # "복원 시험 통과"가 나오면 정상
```

### 실제로 복원해야 할 때

```bash
docker stop tn_container                                   # 쓰기를 멈춤
gunzip -c /var/backups/tn-mysql/tn_날짜.sql.gz | mysql --defaults-extra-file=/etc/tn-backup/admin.cnf tn
docker start tn_container
curl -s https://tnhub.kr/api/health
```

## 정기 점검

월 1회: [TROUBLESHOOTING.md](TROUBLESHOOTING.md) 맨 아래 정기 점검표 + 백업 파일이 매일 생기는지 + 복원 시험. 디스크·메모리·온도는 관리자 대시보드 "서버 상태" 탭(`/admin#server`)에서도 볼 수 있습니다.
