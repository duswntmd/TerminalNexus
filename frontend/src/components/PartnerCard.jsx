import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pickPartner } from '../content/partners';
import './PartnerCard.css';

/** 제휴 광고 한 줄. 목록은 content/partners.js. 광고 표시와 rel="sponsored" 를 지우지 않는다 */
const PartnerCard = ({ slot }) => {
  const { t, i18n } = useTranslation();
  const [p] = useState(() => pickPartner(slot));
  if (!p) return null;
  const c = i18n.language?.startsWith('en') ? p.en : p.ko;
  return (
    <aside className="tn-partner" aria-label={t('partner.label')}>
      <a href={p.url} target="_blank" rel="sponsored noopener">
        <em>{t('partner.label')}</em>
        <span><b>{c.name}</b> {c.text}</span>
        <i aria-hidden="true">↗</i>
      </a>
    </aside>
  );
};

export default PartnerCard;
