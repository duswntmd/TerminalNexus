import React from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { setLanguage } from '../i18n';

// 영어로 옮기지 않은 화면 (영어 모드에서도 한국어로 보임). 번역을 마치면 여기서 뺀다.
// 목록은 docs/HANDOFF.md "남은 일"과 맞춘다.
const KO_ONLY = ['/freeboard', '/chat', '/forge', '/play/janggi', '/play/stock', '/play/typeracer', '/play/lyrics', '/donation', '/admin', '/fruit-ai', '/learn/', '/rules/'];

const isKoOnly = (path) => KO_ONLY.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p || path.startsWith(`${p}/`)));

/** 영어 모드에서 한국어 전용 화면을 열면 위에 한 줄 안내 */
const KoOnlyNotice = () => {
  const { pathname } = useLocation();
  const { t, i18n } = useTranslation();
  if (!i18n.language?.startsWith('en') || !isKoOnly(pathname)) return null;
  return (
    <div className="tn-notice is-info" role="note" lang="en">
      <span>{t('common.ko_only')}</span>
      <button type="button" className="tn-notice-action" onClick={() => setLanguage('ko')}>{t('common.ko_only_switch')}</button>
    </div>
  );
};

export default KoOnlyNotice;
