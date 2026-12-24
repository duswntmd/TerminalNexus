// 후원 수단 설정. 값은 저장소에 넣지 않고 빌드 환경변수로 받는다 (운영은 서버의 /home/ubuntu/.tn_front.env → Jenkins 가 복사)
//   VITE_PORTONE_IMP_CODE   PortOne 가맹점 식별코드. 없거나 테스트 코드(imp00000000)면 카드·간편결제를 숨긴다
//   VITE_DONATION_PGS       PortOne 에 연동한 PG 만 쉼표로 (예: kakaopay,tosspay,naverpay,html5_inicis.상점아이디). 기본 kakaopay
//   VITE_DONATION_TEST      1 이면 화면에 "테스트 결제" 표시 (PortOne 테스트 채널로 시험할 때)
//   VITE_DONATE_TOSS_URL    토스 송금 링크 (https://toss.me/...)
//   VITE_DONATE_KAKAO_URL   카카오페이 송금 링크 (https://qr.kakaopay.com/...)
const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const TEST_CODE = 'imp00000000';
const KNOWN_PGS = ['kakaopay', 'tosspay', 'naverpay', 'html5_inicis'];
const SAFE_HOSTS = { toss: ['toss.me'], kakao: ['qr.kakaopay.com', 'link.kakaopay.com'] };

export const impCode = env.VITE_PORTONE_IMP_CODE || '';
export const pgEnabled = !!impCode && impCode !== TEST_CODE;
export const pgList = (env.VITE_DONATION_PGS || 'kakaopay').split(',').map((s) => s.trim()).filter((s) => KNOWN_PGS.includes(s.split('.')[0]));
export const testMode = env.VITE_DONATION_TEST === '1';

/** 정해 둔 송금 서비스 주소(https)만 받는다 */
export const safeLink = (url, kind) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && SAFE_HOSTS[kind].includes(u.hostname) ? u.href : null;
  } catch { return null; }
};

export const transferLinks = [
  { kind: 'toss', url: safeLink(env.VITE_DONATE_TOSS_URL, 'toss') },
  { kind: 'kakao', url: safeLink(env.VITE_DONATE_KAKAO_URL, 'kakao') },
].filter((l) => l.url);

export const donationOpen = pgEnabled || transferLinks.length > 0;
