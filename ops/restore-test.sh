#!/usr/bin/env bash
# 백업이 실제로 복원되는지 시험 (한 달에 한 번 권장)
# 가장 최근 백업을 임시 DB(tn_restore_test)에 넣고, 주요 표의 행 수를 운영 DB와 비교한 뒤 임시 DB를 지운다.
# 운영 DB에는 읽기만 한다. 사용법: sudo ./ops/restore-test.sh
set -euo pipefail

DB_NAME="${DB_NAME:-tn}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/tn-mysql}"
# 임시 DB를 만들고 지워야 하므로 백업 계정보다 권한이 큰 계정 설정을 쓴다
ADMIN_CNF="${ADMIN_CNF:-/etc/tn-backup/admin.cnf}"
TEST_DB="${DB_NAME}_restore_test"
TABLES="${TABLES:-user_entity free_board free_board_comment stock_wallet}"

latest=$(ls -1t "$BACKUP_DIR"/"${DB_NAME}"_*.sql.gz 2>/dev/null | head -n 1 || true)
if [ -z "$latest" ]; then echo "백업 파일이 없음: $BACKUP_DIR"; exit 1; fi
echo "시험할 백업: $latest"

my() { mysql --defaults-extra-file="$ADMIN_CNF" -N -B "$@"; }
cleanup() { my -e "DROP DATABASE IF EXISTS \`$TEST_DB\`" || true; }
trap cleanup EXIT

cleanup
my -e "CREATE DATABASE \`$TEST_DB\` CHARACTER SET utf8mb4"
gunzip -c "$latest" | my "$TEST_DB"

fail=0
for t in $TABLES; do
  if ! my -e "SELECT 1 FROM information_schema.tables WHERE table_schema='$DB_NAME' AND table_name='$t'" | grep -q 1; then
    echo "  건너뜀: $t (운영 DB에 없음)"; continue
  fi
  live=$(my -e "SELECT COUNT(*) FROM \`$DB_NAME\`.\`$t\`")
  back=$(my -e "SELECT COUNT(*) FROM \`$TEST_DB\`.\`$t\`")
  # 백업 뒤에 행이 늘거나 줄 수 있어 숫자가 같을 필요는 없다. 운영에 행이 있는데 백업이 비어 있으면 이상
  if [ "$back" -gt 0 ] || [ "$live" -eq 0 ]; then
    echo "  확인: $t 백업 $back / 운영 $live"
  else
    echo "  이상: $t 백업 $back / 운영 $live"; fail=1
  fi
done

if [ "$fail" -eq 0 ]; then echo "복원 시험 통과"; else echo "복원 시험 실패"; exit 1; fi
