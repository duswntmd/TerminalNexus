import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// 홈 "새로 올라온 학습 글". 글 데이터는 첫 화면 파일에 넣지 않고 따로 받는다
const COUNT = 6;

const LatestGuides = () => {
  const { t } = useTranslation();
  const [list, setList] = useState(null);

  useEffect(() => {
    let alive = true;
    import('../../content/articles').then(({ ARTICLES }) => {
      if (!alive) return;
      const latest = [...ARTICLES].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, COUNT);
      setList(latest.map(({ slug, title, desc, date, cat }) => ({ slug, title, desc, date, cat })));
    }).catch(() => { if (alive) setList([]); });
    return () => { alive = false; };
  }, []);

  if (list && !list.length) return null;
  return (
    <section className="hm-guides" aria-labelledby="hm-guides-title">
      <div className="hm-wrap">
        <header className="hm-sec-head">
          <h2 id="hm-guides-title">{t('home.guides_title')}</h2>
          <Link to="/learn" className="panel-more">{t('home.guides_more')} →</Link>
        </header>
        <ul className="hm-guides-grid" aria-busy={!list}>
          {(list || Array.from({ length: COUNT }, (_, i) => ({ slug: `s${i}` }))).map((a) => (
            <li key={a.slug}>
              {a.title ? (
                <Link to={`/learn/${a.slug}`} className="hm-guide">
                  <span className={`hm-guide-tag ${a.cat === 'ops' ? 'ops' : ''}`}>{t(a.cat === 'ops' ? 'home.guides_ops' : 'home.guides_basics')}</span>
                  <strong>{a.title}</strong>
                  <span className="hm-guide-desc">{a.desc}</span>
                  <time dateTime={a.date}>{a.date}</time>
                </Link>
              ) : <span className="hm-guide is-skeleton" aria-hidden="true" />}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default LatestGuides;
