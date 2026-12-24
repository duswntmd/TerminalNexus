import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PATHS, stepPath } from '../../content/paths';
import { pathProgress } from '../../lib/pathProgress';

// 홈 "어디서부터 볼까요": 학습 경로 카드. 시작한 경로는 진도와 다음 할 것을 보여 준다(이어서 하기)
const HomePaths = () => {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => Promise.all([import('../../content/playbooks'), import('../../content/articles'), import('../../content/drills')])
      .then(([{ PLAYBOOKS }, { ARTICLES }, { DRILLS }]) => {
        if (!alive) return;
        const count = Object.fromEntries(PLAYBOOKS.map((p) => [p.slug, p.steps.length]));
        const titles = {};
        ARTICLES.forEach((a) => { titles[`learn/${a.slug}`] = a.title; });
        PLAYBOOKS.forEach((p) => { titles[`playbook/${p.slug}`] = p.title; });
        DRILLS.forEach((d) => { titles[`drill/${d.slug}`] = d.title; });
        setData({ titles, prog: Object.fromEntries(PATHS.map((p) => [p.slug, pathProgress(p, count)])) });
      }).catch(() => {});
    load();
    window.addEventListener('tn-learn-merged', load);
    return () => { alive = false; window.removeEventListener('tn-learn-merged', load); };
  }, []);

  // 시작한 경로를 앞으로
  const order = data ? [...PATHS].sort((a, b) => {
    const pa = data.prog[a.slug]; const pb = data.prog[b.slug];
    const sa = pa.n > 0 && pa.n < pa.total ? 1 : 0; const sb = pb.n > 0 && pb.n < pb.total ? 1 : 0;
    return sb - sa;
  }) : PATHS;

  return (
    <section className="hm-guides hm-paths" aria-labelledby="hm-paths-title">
      <div className="hm-wrap">
        <header className="hm-sec-head">
          <h2 id="hm-paths-title">{t('paths.home_title')}</h2>
          <Link to="/paths" className="panel-more">{t('paths.all')} →</Link>
        </header>
        <div className="hm-path-grid">
          {order.map((p) => {
            const pr = data?.prog[p.slug];
            const started = pr && pr.n > 0;
            const next = pr?.next;
            return (
              <article key={p.slug} className={`hm-path ${started ? 'started' : ''}`}>
                <Link to={`/paths#${p.slug}`} className="hm-path-main">
                  <span className="hm-path-level">{p.level} · {t('paths.steps', { n: p.steps.length })}</span>
                  <h3>{p.title}</h3>
                  <p>{p.desc}</p>
                </Link>
                <div className="hm-path-foot">
                  <span className="hm-path-bar"><i style={{ width: pr ? `${Math.round((pr.n / pr.total) * 100)}%` : 0 }} /></span>
                  {next ? (
                    <Link to={stepPath(next)} className="hm-path-next">
                      {started ? t('paths.next') : t('paths.start')}: {data?.titles[`${next[0]}/${next[1]}`] || ''}
                    </Link>
                  ) : pr ? <span className="hm-path-next done">{t('paths.complete')}</span> : null}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default HomePaths;
