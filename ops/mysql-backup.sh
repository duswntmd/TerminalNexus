#!/usr/bin/env bash
# MySQL 데이터베이스 매일 백업 (운영 서버에서 cron으로 실행)
#
# 설치 방법은 docs/OPERATIONS.md "DB 백업" 참고.
# 비밀번호는 이 파일이나 저장소에 넣지 않는다. 권한 600인 설정 파일에서 읽는다:
#   /etc/tn-backup/my.cnf
#     [client]
#     user=tn_backup
#     password=...
#     host=127.0.0.1
#
# 환경 변수 (모두 선택):
#   DB_NAME     백업할 DB 이름 (기본 tn)
#   BACKUP_DIR  저장 폴더 (기본 /var/backups/tn-mysql)
#   KEEP_DAYS   보관 일수 (기본 14)
#   COPY_TO     두 번째 사본을 둘 폴더 (USB 디스크 등). 비우면 복사하지 않음
#   MY_CNF      접속 설정 파일 (기본 /etc/tn-backup/my.cnf)
# 위 값은 /etc/tn-backup/env 파일에 적어 둘 수도 있다 (예: COPY_TO=/mnt/usb-backup/tn-mysql)
set -euo pipefail

# 서버별 설정 (선택): COPY_TO=... 같은 줄. cron에서도 읽히도록 여기서 불러온다
# shellcheck disable=SC1091
if [ -r /etc/tn-backup/env ]; then . /etc/tn-backup/env; fi

DB_NAME="${DB_NAME:-tn}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/tn-mysql}"
KEEP_DAYS="${KEEP_DAYS:-14}"
COPY_TO="${COPY_TO:-}"
MY_CNF="${MY_CNF:-/etc/tn-backup/my.cnf}"

log() { echo "$(date '+%F %T') $*"; }

if [ ! -r "$MY_CNF" ]; then
  log "실패: 접속 설정 파일을 읽을 수 없음 ($MY_CNF)"
  exit 1
fi
# 설정 파일이 다른 사용자에게 보이면 경고만 (백업은 계속)
perm=$(stat -c '%a' "$MY_CNF" 2>/dev/null || echo "?")
case "$perm" in 600|400) ;; *) log "경고: $MY_CNF 권한이 $perm 입니다. chmod 600 권장" ;; esac

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
umask 077

stamp=$(date +%F_%H%M)
out="$BACKUP_DIR/${DB_NAME}_${stamp}.sql.gz"
part="$out.part"
# 중간에 실패하면 덜 쓴 파일을 남기지 않는다
trap 'rm -f "$part"' EXIT

log "시작: $DB_NAME → $out"
# --single-transaction: InnoDB를 잠그지 않고 한 시점의 내용을 뜬다 (사이트를 멈추지 않음)
# pipefail 덕분에 mysqldump가 실패하면 gzip이 성공해도 전체가 실패로 끝난다
mysqldump --defaults-extra-file="$MY_CNF" \
  --single-transaction --quick --triggers --no-tablespaces \
  --default-character-set=utf8mb4 \
  "$DB_NAME" | gzip -6 > "$part"

# 끝까지 쓴 파일인지 확인: gzip이 온전하고, 덤프 끝 표시가 있어야 한다
gzip -t "$part"
if ! gunzip -c "$part" | tail -n 3 | grep -q "Dump completed"; then
  log "실패: 덤프가 끝까지 쓰이지 않음"
  rm -f "$part"
  exit 1
fi
mv "$part" "$out"
size=$(du -h "$out" | cut -f1)
log "완료: $out ($size)"

# 오래된 백업 지우기 (끊긴 .part 파일도 하루 지나면 정리)
find "$BACKUP_DIR" -maxdepth 1 -name "${DB_NAME}_*.sql.gz" -mtime +"$KEEP_DAYS" -print -delete
find "$BACKUP_DIR" -maxdepth 1 -name "*.part" -mtime +0 -print -delete

# 두 번째 사본 (같은 저장 장치만 쓰면 장치가 고장 날 때 백업도 같이 잃는다)
if [ -n "$COPY_TO" ]; then
  if [ -d "$COPY_TO" ] && [ -w "$COPY_TO" ]; then
    rsync -a --delete "$BACKUP_DIR"/ "$COPY_TO"/
    log "사본: $COPY_TO 로 복사"
  else
    log "경고: 사본 폴더에 쓸 수 없음 ($COPY_TO). 디스크가 연결됐는지 확인"
  fi
fi
