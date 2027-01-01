import React, { useEffect, useRef } from 'react';
import { markRead } from '../../lib/pathProgress';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { ARTICLES, ARTICLE_CATS, findArticle } from '../../content/articles';
import AdSlot from '../../components/AdSlot';
import ShareBar from '../../components/ShareBar';
import CodeBlock from '../../components/CodeBlock';
import Toc from '../../components/Toc';
import BookmarkButton from '../../components/BookmarkButton';
import SupportBox from '../../components/SupportBox';
import PartnerCard from '../../components/PartnerCard';
import PathNext from '../../components/PathNext';
import RelatedPractice from './RelatedPractice';
import './Learn.css';

const Block = ({ block, i }) => {
  if (block.h) return <h2 id={`s${i}`}>{block.h}</h2>;
  if (block.code) return <CodeBlock code={block.code} />;
  if (block.list) return <ul>{block.list.map((item) => <li key={item}>{item}</li>)}</ul>;
  if (block.q) return <details className="ln-qa"><summary>{block.q}</summary><p>{block.a}</p></details>;
  return <p>{block.p}</p>;
};

const LearnIndex = () => {
  const { t } = useTranslation();
  return (
    <>
      <Helmet>
        <title>{t('learn.meta_title')}</title>
        <meta name="description" content={t('learn.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/learn" />
      </Helmet>
      <header className="ln-head">
        <h1>{t('learn.title')}</h1>
        <p>{t('learn.subtitle')}</p>
      </header>
      {ARTICLE_CATS.map((cat) => (
        <section key={cat} className="ln-cat">
          <h2>{t(`learn.cat_${cat}`)}</h2>
          <p className="ln-cat-desc">{t(`learn.cat_${cat}_desc`)}</p>
          <ul className="ln-list">
            {ARTICLES.filter((a) => a.cat === cat).map((a) => (
              <li key={a.slug}>
                <Link to={`/learn/${a.slug}`}>
                  <strong>{a.title}</strong>
                  <span>{a.desc}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
};

const LearnArticle = ({ article }) => {
  const { t } = useTranslation();
  const rest = ARTICLES.filter((a) => a.slug !== article.slug);
  const toc = article.body.map((b, i) => (b.h ? { id: `s${i}`, label: b.h } : null)).filter(Boolean);
  const endRef = useRef(null);
  useEffect(() => {
    const el = endRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { markRead(article.slug); io.disconnect(); } });
    io.observe(el);
    return () => io.disconnect();
  }, [article.slug]);
  const others = [...rest.filter((a) => a.cat === article.cat), ...rest.filter((a) => a.cat !== article.cat)].slice(0, 4);
  return (
    <article>
      <Helmet>
        <title>{`${article.title} | TerminalNexus`}</title>
        <meta name="description" content={article.desc} />
        <link rel="canonical" href={`https://tnhub.kr/learn/${article.slug}`} />
      </Helmet>
      <nav className="ln-crumb" aria-label={t('learn.title')}>
        <Link to="/learn">{t('learn.title')}</Link>
      </nav>
      <header className="ln-head">
        <h1>{article.title}</h1>
        <p>{article.desc}</p>
        <p className="ln-meta">{t('learn.byline', { date: article.date })}{article.updated && ` · ${t('learn.updated', { date: article.updated })}`}</p>
        <BookmarkButton path={`/learn/${article.slug}`} title={article.title} kind="learn" />
      </header>
      <Toc items={toc} offset={400} />
      <div className="ln-body">
        {article.body.map((block, i) => <Block key={i} block={block} i={i} />)}
      </div>
      <RelatedPractice slug={article.slug} />
      {article.tool && (
        <Link to={`/tools/${article.tool}`} className="ln-tool">
          <span>{t('learn.try_tool', { name: t(`tools.${article.tool}.name`) })}</span>
          <span aria-hidden="true">→</span>
        </Link>
      )}
      <PathNext kind="learn" slug={article.slug} />
      <SupportBox />
      <div ref={endRef} aria-hidden="true" />
      <ShareBar path={`/learn/${article.slug}`} text={article.title} />
      <AdSlot slot={import.meta.env.VITE_ADSENSE_SLOT_ARTICLE} />
      <PartnerCard slot="learn" />
      <nav className="ln-more" aria-label={t('learn.more')}>
        <h2>{t('learn.more')}</h2>
        {others.map((a) => <Link key={a.slug} to={`/learn/${a.slug}`}>{a.title}</Link>)}
      </nav>
    </article>
  );
};

const LearnPage = () => {
  const { slug } = useParams();
  const article = slug ? findArticle(slug) : null;
  if (slug && !article) return <Navigate to="/learn" replace />;
  return <div className="ln-page">{article ? <LearnArticle article={article} /> : <LearnIndex />}</div>;
};

export default LearnPage;
