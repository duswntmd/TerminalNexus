#!/usr/bin/env bash
# 사이트 상태 확인 (운영 서버가 아닌 다른 장비에서 cron으로 실행)
# 서버 자신이 자기를 감시하면 서버가 꺼질 때 알림도 함께 꺼지므로 반드시 바깥에서 돌린다.
# 무료 외부 감시 서비스(UptimeRobot 등)를 쓴다면 이 스크립트는 필요 없다. docs/OPERATIONS.md 참고.
#
#   */5 * * * * /path/to/check-site.sh >> ~/tn-check.log 2>&1
#
# 상태가 바뀔 때(정상→장애, 장애→복구)만 한 줄 남기고, NOTIFY_CMD가 있으면 그 명령으로 알린다.
#   NOTIFY_CMD='curl -s -d "$MSG" ntfy.sh/내-비밀-토픽'   (예시: 무료 푸시 알림 서비스)
set -u

URL="${URL:-https://tnhub.kr/api/health}"
STATE_FILE="${STATE_FILE:-$HOME/.tn-check.state}"
NOTIFY_CMD="${NOTIFY_CMD:-}"

body=$(curl -fsS --max-time 15 "$URL" 2>&1)
code=$?
if [ $code -eq 0 ] && echo "$body" | grep -q '"UP"'; then now=UP; else now=DOWN; fi
before=$(cat "$STATE_FILE" 2>/dev/null || echo UP)
echo "$now" > "$STATE_FILE"

if [ "$now" != "$before" ]; then
  if [ "$now" = DOWN ]; then MSG="tnhub.kr 장애: $(echo "$body" | head -c 120)"; else MSG="tnhub.kr 복구됨"; fi
  echo "$(date '+%F %T') $MSG"
  if [ -n "$NOTIFY_CMD" ]; then MSG="$MSG" sh -c "$NOTIFY_CMD" >/dev/null 2>&1 || true; fi
fi
[ "$now" = UP ]
