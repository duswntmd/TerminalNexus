# 후원 설정

후원 화면(`/donation`)은 두 가지 수단을 씁니다. 둘 다 값은 저장소에 넣지 않고 서버 파일로 줍니다.

| 수단 | 필요한 것 | 수수료 | 기록 |
|---|---|---|---|
| 송금 링크 (토스·카카오페이) | 개인 토스 아이디 링크, 카카오페이 송금 QR 링크 | 없음 | 사이트에 안 남음 (앱에서 확인) |
| 카드·간편결제 (PortOne) | PortOne 가맹점 + 실제 계약한 PG 채널. PG 실계약은 보통 사업자등록이 필요 | PG 수수료 | 후원 현황(`/donation/history`)에 남음, 서버가 금액 검증 |

아무것도 설정하지 않으면 후원 화면은 "준비 중" 안내만 보이고, 글·절차서 끝의 후원 안내 상자(`components/SupportBox.jsx`)도 숨습니다.

## 서버 파일

Jenkins 가 빌드·배포 때 있으면 읽고, 없으면 건너뜁니다.

`/home/ubuntu/.tn_front.env` (프론트 빌드용, 화면에 보이는 값만)

```
VITE_DONATE_TOSS_URL=https://toss.me/아이디
VITE_DONATE_KAKAO_URL=https://qr.kakaopay.com/코드
# PortOne 실가맹점이 생기면
VITE_PORTONE_IMP_CODE=imp로시작하는코드
VITE_DONATION_PGS=kakaopay,tosspay
```

`/home/ubuntu/.tn_portone.env` (백엔드 결제 검증용, 비밀값)

```
PORTONE_IMP_KEY=...
PORTONE_IMP_SECRET=...
```

권한은 `sudo chmod 600` 으로. 파일을 만든 뒤 다음 배포부터 반영됩니다.

## 동작

- 가맹점 코드가 없거나 PortOne 테스트 코드(`imp00000000`)면 카드·간편결제 구역을 숨깁니다 (2026-12-25 전에는 운영도 테스트 코드로 결제창을 열고 있었음)
- `VITE_DONATION_PGS` 에 적은 PG 만 버튼으로 보입니다. PortOne 채널 관리에 실제로 추가한 것과 같아야 합니다
- 송금 링크는 `https://toss.me/`, `https://qr.kakaopay.com/`, `https://link.kakaopay.com/` 주소만 받습니다 (`lib/donateConfig.js`, 시험 `donate-test.mjs`)
- 결제는 서버가 사전 등록 금액과 PortOne 결제 금액을 비교해 다르면 실패 처리합니다 (`DonationService.verify`)
