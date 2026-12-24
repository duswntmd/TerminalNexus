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

## 결제 회사별 요청값 (`frontend/src/lib/payParams.js`, 시험 `donate-pay-test.mjs`)

PortOne V1 연동 문서 기준입니다. 문서에 테스트 상점아이디 이름은 나와 있지 않아 PortOne 콘솔 채널 관리에서 테스트 채널을 만들 때 받은 값을 씁니다.

| 결제 회사 | `VITE_DONATION_PGS` 에 쓸 값 | 보내는 값 |
|---|---|---|
| 카카오페이 | `kakaopay` | pay_method card(무시되고 앱에서 카드·머니 선택) |
| 토스페이 | `tosspay` | pay_method card(문서상 card 만 받음) |
| 네이버페이 | `naverpay` | naverProducts 1개(기타 분류, 후원), 팝업 방식. 실패 문구는 가공 없이 그대로 보여 줌(검수 조건). 10원 이상 |
| 카드(KG이니시스) | `html5_inicis` 또는 `html5_inicis.상점아이디` | pay_method card, buyer_tel 필수라 화면에서 휴대폰 번호를 받음(저장 안 함) |

공통으로 `m_redirect_url=https://tnhub.kr/donation/complete` 를 보냅니다. 모바일은 결제 뒤 이 화면으로 돌아와 PC 콜백과 같은 서버 검증을 합니다.

2026-12-25 전 코드는 토스페이·네이버페이에 문서에 없는 pay_method 값을 보내고 있었고, 서버 검증이 실패해도 성공 화면으로 넘어갔습니다. 둘 다 고쳤습니다.

## 서버 쪽

| 주소 | 하는 일 |
|---|---|
| `POST /api/donation/prepare` | 결제 전 금액 등록 (로그인) |
| `POST /api/donation/verify` | 결제 뒤 확인. 본인 주문만, PortOne 에서 금액·상태를 다시 조회해 같을 때만 완료. 웹훅이 먼저 끝냈으면 그 결과를 돌려줌 |
| `POST /api/donation/webhook` | PortOne 웹훅 (로그인 없음). 받은 값은 주문번호로만 쓰고 상태는 PortOne 에 다시 물음. 창을 닫거나 모바일에서 못 돌아와도 완료 처리, 콘솔에서 취소하면 환불 상태 반영 |
| `GET /api/admin/donations` | 관리자 목록 (최근 200건) |
| `POST /api/admin/donations/{id}/cancel` | 관리자 전액 환불 `{reason}`. PortOne 취소 API 에 checksum 으로 취소 가능 금액을 같이 보냄 |

관리자 화면 `/admin#donation` 에서 상태(대기·완료·실패·환불), 수단별 완료 합계, 환불 버튼을 봅니다.

## 결제 회사 하나씩 켜는 순서

1. PortOne 콘솔 > 결제 연동 > 채널 관리에서 해당 결제 회사 **테스트** 채널 추가
2. PortOne 콘솔 웹훅 주소에 `https://tnhub.kr/api/donation/webhook` 등록
3. 서버 `.tn_front.env` 의 `VITE_DONATION_PGS` 에 추가, `VITE_DONATION_TEST=1` 로 배포
4. PC 와 휴대폰에서 각각 100원 결제 → 후원 현황에 완료로 뜨는지, 관리자 후원 탭에서 환불 → 환불로 바뀌는지 확인
5. 결제 회사 실계약(사업자등록 필요) 후 콘솔에서 실채널로 바꾸고 `VITE_DONATION_TEST` 를 지워 배포. 네이버페이는 실서비스 전에 네이버 검수가 따로 있음
