import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import './learn/Learn.css';

const MAIL = 'efvihv@gmail.com';

const PartnerPage = () => {
  const { t } = useTranslation();
  const sections = t('partner.sections', { returnObjects: true });
  return (
    <div className="ln-page">
      <Helmet>
        <title>{t('partner.meta_title')}</title>
        <meta name="description" content={t('partner.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/partner" />
      </Helmet>
      <header className="ln-head">
        <h1>{t('partner.title')}</h1>
        <p>{t('partner.intro')}</p>
      </header>
      <div className="ln-body">
        {sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.p && <p>{s.p}</p>}
            {s.list && <ul>{s.list.map((x) => <li key={x}>{x}</li>)}</ul>}
          </section>
        ))}
      </div>
      <a className="ln-tool" href={`mailto:${MAIL}?subject=${encodeURIComponent(t('partner.mail_subject'))}`}>
        <span>{t('partner.mail_btn', { mail: MAIL })}</span>
        <span aria-hidden="true">→</span>
      </a>
    </div>
  );
};

export default PartnerPage;
