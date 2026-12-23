#!/usr/bin/env bash
# 운영 서버의 백업 설정을 저장소 내용에 맞춘다. Jenkins가 배포 때마다 root로 실행한다.
# 여러 번 실행해도 결과가 같다 (바뀐 것만 고침).
#
#   printf '%s\n' "$DB_PASS" | sudo bash ops/install-server.sh <DB 주소> [DB 사용자]
#
# 비밀번호는 명령줄·환경 변수가 아니라 표준 입력으로만 받는다 (ps, 빌드 로그에 남지 않게).
# 하는 일:
#   1. mysqldump 가 없으면 설치
#   2. /etc/tn-backup/my.cnf (권한 600) 를 Jenkins Credential 값으로 만든다
#   3. ops/mysql-backup.sh, ops/restore-test.sh 를 /usr/local/bin 에 설치
#   4. 매일 백업 cron (/etc/cron.d/tn-backup) 과 로그 정리 (/etc/logrotate.d/tn-backup)
#   5. 백업이 하나도 없으면 한 번 떠 본다
# 두 번째 사본 위치는 서버의 /etc/tn-backup/env 에 COPY_TO=/mnt/usb/... 로 적는다 (선택).
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
DB_HOST="${1:?사용법: install-server.sh <DB 주소> [DB 사용자]}"
DB_USER="${2:-tn}"
CONF_DIR=/etc/tn-backup
MY_CNF="$CONF_DIR/my.cnf"
BACKUP_DIR=/var/backups/tn-mysql

log() { echo "[install-server] $*"; }

# 표준 입력에서 비밀번호 한 줄
IFS= read -r DB_PASS || true
if [ -z "${DB_PASS:-}" ]; then log "실패: 표준 입력으로 DB 비밀번호를 받지 못함"; exit 1; fi

# 1. mysqldump
if ! command -v mysqldump >/dev/null 2>&1; then
  log "mysqldump 설치"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq default-mysql-client >/dev/null 2>&1 || apt-get install -y -qq mysql-client >/dev/null
fi

# 2. 접속 설정 파일. 값의 \ 와 " 는 옵션 파일 규칙대로 이스케이프
install -d -m 700 "$CONF_DIR"
esc() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }
tmp="$(mktemp "$CONF_DIR/.my.cnf.XXXXXX")"
chmod 600 "$tmp"
printf '[client]\nuser="%s"\npassword="%s"\nhost="%s"\n' "$(esc "$DB_USER")" "$(esc "$DB_PASS")" "$(esc "$DB_HOST")" > "$tmp"
if [ -f "$MY_CNF" ] && cmp -s "$tmp" "$MY_CNF"; then
  rm -f "$tmp"; log "my.cnf 변경 없음"
else
  mv "$tmp" "$MY_CNF"; log "my.cnf 갱신"
fi
chmod 600 "$MY_CNF"
unset DB_PASS

if mysql --defaults-extra-file="$MY_CNF" -N -B -e 'SELECT 1' >/dev/null 2>&1; then
  log "DB 접속 확인"
else
  log "경고: my.cnf 로 DB 접속 실패 (DB가 꺼졌거나 계정 권한 문제)"
fi

# 3. 스크립트
install -m 755 "$here/mysql-backup.sh" /usr/local/bin/tn-mysql-backup
install -m 755 "$here/restore-test.sh" /usr/local/bin/tn-restore-test
log "스크립트 설치: /usr/local/bin/tn-mysql-backup, tn-restore-test"

# 4. cron, logrotate (파일로 두면 crontab -e 없이 관리된다)
install -m 644 "$here/cron.d/tn-backup" /etc/cron.d/tn-backup
install -m 644 "$here/logrotate.d/tn-backup" /etc/logrotate.d/tn-backup
log "cron 등록: /etc/cron.d/tn-backup"

# 5. 첫 백업
if ! ls "$BACKUP_DIR"/*.sql.gz >/dev/null 2>&1; then
  log "백업이 없어 한 번 실행"
  /usr/local/bin/tn-mysql-backup >> /var/log/tn-mysql-backup.log 2>&1 && log "첫 백업 완료" || log "경고: 첫 백업 실패 (/var/log/tn-mysql-backup.log 확인)"
else
  log "최근 백업: $(ls -1t "$BACKUP_DIR"/*.sql.gz | head -1)"
fi
