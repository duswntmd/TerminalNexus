import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { PATHS, stepPath } from '../../content/paths';
import { ARTICLES } from '../../content/articles';
import { PLAYBOOKS } from '../../content/playbooks';
import { DRILLS } from '../../content/drills';
import { pathProgress, recordPathDone } from '../../lib/pathProgress';
import './Paths.css';

const TITLES = {};
ARTICLES.forEach((a) => { TITLES[`learn/${a.slug}`] = a.title; });
PLAYBOOKS.forEach((p) => { TITLES[`playbook/${p.slug}`] = p.title; });
DRILLS.forEach((d) => { TITLES[`drill/${d.slug}`] = d.title; });
const STEP_COUNT = Object.fromEntries(PLAYBOOKS.map((p) => [p.slug, p.steps.length]));
const allProgress = () => Object.fromEntries(PATHS.map((p) => [p.slug, pathProgress(p, STEP_COUNT)]));

/** 학습 경로: 주제별로 글·절차서·연습을 보는 순서. 진도는 이 브라우저(로그인하면 계정) 기록으로 표시 */
const PathsPage = () => {
  const { t } = useTranslation();
  const [progress, setProgress] = useState(allProgress);
  useEffect(() => {
    const re = () => setProgress(allProgress());
    window.addEventListener('tn-learn-merged', re);
    return () => window.removeEventListener('tn-learn-merged', re);
  }, []);
  useEffect(() => { if (recordPathDone(progress)) setProgress(allProgress()); }, [progress]);
  // 다른 화면에서 /paths#경로 로 들어오면 그 경로로 스크롤 (페이지를 늦게 그려 브라우저 기본 이동이 안 먹는다)
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  const started = useMemo(() => PATHS.filter((p) => progress[p.slug].n > 0).length, [progress]);

  return (
    <div className="pt-page">
      <Helmet>
        <title>{`${t('paths.title')} | TerminalNexus`}</title>
        <meta name="description" content={t('paths.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/paths" />
      </Helmet>
      <header className="pt-head">
        <h1>{t('paths.title')}</h1>
        <p>{t('paths.desc')}</p>
        <nav className="pt-jump" aria-label={t('paths.title')}>
          {PATHS.map((p) => { const pr = progress[p.slug]; return <a key={p.slug} href={`#${p.slug}`}>{p.title}{pr.n === pr.total ? <span className="pt-jump-done"> ✓</span> : pr.n > 0 && <span> {pr.n}/{pr.total}</span>}</a>; })}
        </nav>
        {started === 0 && <p className="pt-tip">{t('paths.tip')}</p>}
      </header>

      {PATHS.map((p) => {
        const pr = progress[p.slug];
        return (
          <section key={p.slug} id={p.slug} className={`pt-path${pr.n === pr.total ? ' finished' : ''}`}>
            <header>
              <h2>{p.title}</h2>
              <span className="pt-level">{p.level}</span>
              {pr.doneAt && <span className={`pt-badge${pr.n < pr.total ? ' more' : ''}`}>{pr.n < pr.total ? t('paths.done_more', { date: pr.doneAt, n: pr.total - pr.n }) : t('paths.done_at', { date: pr.doneAt })}</span>}
            </header>
            <p className="pt-desc">{p.desc}</p>
            <div className="pt-prog">
              <span className="pt-bar"><i style={{ width: `${Math.round((pr.n / pr.total) * 100)}%` }} /></span>
              <span>{t('paths.progress', { n: pr.n, total: pr.total })}</span>
            </div>
            <ol className="pt-steps">
              {p.steps.map((s, i) => (
                <li key={s[0] + s[1]} className={pr.done[i] ? 'done' : ''}>
                  <span className="pt-mark" aria-label={pr.done[i] ? t('paths.done') : t('paths.todo')}>{pr.done[i] ? '✓' : i + 1}</span>
                  <Link to={stepPath(s)}>
                    <em className={`pt-kind ${s[0]}`}>{t(`paths.kind_${s[0]}`)}</em>
                    <b>{TITLES[`${s[0]}/${s[1]}`]}</b>
                    <small>{s[2]}</small>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      <p className="pt-foot">{t('paths.foot')} <Link to="/my">{t('my.title')}</Link></p>
    </div>
  );
};

export default PathsPage;
