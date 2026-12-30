import { useTranslation } from 'react-i18next';
import './PartnerCard.css';

const URL = 'https://gradecal.kr';
// 90일 무료 상호 소개(성적 계산기). 이 날이 지나면 저절로 사라진다. 연장하면 날짜만 바꾼다
const UNTIL = Date.parse('2027-03-31T23:59:59+09:00');

/** 학습 글 아래의 제휴 광고 한 줄. 광고 표시와 rel="sponsored" 를 지우지 않는다 */
const PartnerCard = () => {
  const { t } = useTranslation();
  if (Date.now() > UNTIL) return null;
  return (
    <aside className="tn-partner" aria-label={t('partner.label')}>
      <a href={URL} target="_blank" rel="sponsored noopener">
        <em>{t('partner.label')}</em>
        <span><b>{t('partner.name')}</b> {t('partner.text')}</span>
        <i aria-hidden="true">↗</i>
      </a>
    </aside>
  );
};

export default PartnerCard;
