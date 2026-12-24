import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { donationOpen } from '../lib/donateConfig';
import './SupportBox.css';

/** 글·절차서 끝의 후원 안내. 후원 수단이 하나라도 켜져 있을 때만 보인다 */
const SupportBox = () => {
  const { t } = useTranslation();
  if (!donationOpen) return null;
  return (
    <aside className="tn-support">
      <p><b>{t('donate.box_title')}</b> {t('donate.box_text')}</p>
      <Link to="/donation" className="tn-support-btn">{t('donate.box_btn')}</Link>
    </aside>
  );
};

export default SupportBox;
