import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// 한국어는 기본 언어이자 빠진 번역의 대체(fallback)라 처음 파일에 넣고,
// 영어는 영어를 고른 사람만 따로 받는다 (첫 화면 파일을 약 100KB 줄임).
import translationKO from './locales/ko.json';

const STORAGE_KEY = 'lang';
const loaders = {
  en: () => import('./locales/en.json'),
};

// 저장된 선택 → 브라우저 언어 → 한국어 순으로 결정
const detectLanguage = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'ko' || saved === 'en') return saved;
  } catch {
    // 저장소를 못 쓰는 환경(사생활 보호 모드 등)
  }
  const browser = (navigator.language || 'ko').toLowerCase();
  return browser.startsWith('ko') ? 'ko' : browser.startsWith('en') ? 'en' : 'ko';
};

/** 그 언어의 문구를 아직 안 받았으면 받아서 등록 */
const ensureLanguage = async (lng) => {
  if (i18n.hasResourceBundle(lng, 'translation') || !loaders[lng]) return;
  const mod = await loaders[lng]();
  i18n.addResourceBundle(lng, 'translation', mod.default || mod, true, true);
};

/** 언어 바꾸기: 문구를 먼저 받은 뒤 바꾼다 (받는 동안 한국어가 잠깐 섞이지 않게) */
export const setLanguage = async (lng) => {
  try {
    await ensureLanguage(lng);
  } catch {
    return; // 받기 실패(오프라인 등)면 지금 언어 유지
  }
  await i18n.changeLanguage(lng);
};

const initial = detectLanguage();

i18n
  .use(initReactI18next)
  .init({
    resources: { ko: { translation: translationKO } },
    lng: 'ko',
    fallbackLng: 'ko', // 영어 번역이 빠진 문구는 한국어로 표시
    partialBundledLanguages: true,
    interpolation: {
      escapeValue: false // React already escapes
    }
  });

// 언어를 바꾸면 기억하고, 스크린리더·검색엔진용 <html lang> 도 맞춤
const applyLanguage = (lng) => {
  document.documentElement.lang = lng;
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    // 무시
  }
};
i18n.on('languageChanged', applyLanguage);
document.documentElement.lang = 'ko';

/** 처음 고른 언어가 준비되면 끝나는 약속. main.jsx가 이것을 기다렸다가 화면을 그린다 */
export const i18nReady = initial === 'ko' ? Promise.resolve() : setLanguage(initial);

export default i18n;
