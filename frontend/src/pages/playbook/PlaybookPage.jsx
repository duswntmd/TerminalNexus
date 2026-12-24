import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { PLAYBOOKS, PLAYBOOK_AREAS, findPlaybook } from '../../content/playbooks';
import { ARTICLES } from '../../content/articles';
import { DRILLS } from '../../content/drills';
import CodeBlock from '../../components/CodeBlock';
import ShareBar from '../../components/ShareBar';
import AdSlot from '../../components/AdSlot';
import './Playbook.css';

const SITE = 'https://tnhub.kr';
const DONE_KEY = (slug) => `tn.playbook.${slug}`;

const readDone = (slug) => {
  try { return new Set(JSON.parse(localStorage.getItem(DONE_KEY(slug))) || []); } catch { return new Set(); }
};

/** 글과 명령이 섞인 항목 (사전 점검·확인·되돌리기) */
const Items = ({ items }) => (
  <ul className="pb-items">
    {items.map((it, i) => (
      <li key={i}>
        <p>{it.text}</p>
        {it.code && <CodeBlock code={it.code} />}
      </li>
    ))}
  </ul>
);

const Meta = ({ pb }) => {
  const { t } = useTranslation();
  return (
    <div className="pb-meta">
      <span className={`pb-risk ${pb.risk}`}>{t(`playbook.risk.${pb.risk}`)}</span>
      <span>{t('playbook.minutes', { n: pb.minutes })}</span>
      <span>{pb.env}</span>
    </div>
  );
};

const PlaybookIndex = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const area = PLAYBOOK_AREAS.includes(params.get('area')) ? params.get('area') : 'all';
  const shown = area === 'all' ? PLAYBOOKS : PLAYBOOKS.filter((p) => p.area === area);
  const pick = (a) => {
    const next = new URLSearchParams(params);
    if (a === 'all') next.delete('area'); else next.set('area', a);
    setParams(next, { replace: true });
  };
  return (
    <>
      <Helmet>
        <title>{t('playbook.meta_title')}</title>
        <meta name="description" content={t('playbook.meta_desc')} />
        <link rel="canonical" href={`${SITE}/playbook`} />
      </Helmet>
      <header className="pb-head">
        <h1>{t('playbook.title')}</h1>
        <p>{t('playbook.subtitle')}</p>
        <ol className="pb-flow" aria-label={t('playbook.flow_label')}>
          {['before', 'steps', 'verify', 'rollback'].map((k) => <li key={k}>{t(`playbook.${k}`)}</li>)}
        </ol>
      </header>
      <div className="pb-areas" role="tablist" aria-label={t('playbook.area_label')}>
        {['all', ...PLAYBOOK_AREAS].map((a) => {
          const n = a === 'all' ? PLAYBOOKS.length : PLAYBOOKS.filter((p) => p.area === a).length;
          return (
            <button key={a} type="button" role="tab" aria-selected={area === a} className={area === a ? 'on' : ''} disabled={!n} onClick={() => pick(a)}>
              {t(`playbook.areas.${a}`)} <span>{n}</span>
            </button>
          );
        })}
      </div>
      <ul className="pb-list">
        {shown.map((p) => (
          <li key={p.slug}>
            <Link to={`/playbook/${p.slug}`} className="pb-card">
              <span className="pb-card-area">{t(`playbook.areas.${p.area}`)}{p.source === 'field' && <em className="pb-field">{t('playbook.field_badge')}</em>}</span>
              <strong>{p.title}</strong>
              <span className="pb-card-desc">{p.desc}</span>
              <Meta pb={p} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
};

const PlaybookDetail = ({ pb }) => {
  const { t } = useTranslation();
  const [done, setDone] = useState(() => readDone(pb.slug));
  useEffect(() => { setDone(readDone(pb.slug)); }, [pb.slug]);
  const toggle = (i) => {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else next.add(i);
      try { localStorage.setItem(DONE_KEY(pb.slug), JSON.stringify([...next])); } catch { /* 저장 불가 */ }
      return next;
    });
  };
  const reset = () => {
    setDone(new Set());
    try { localStorage.removeItem(DONE_KEY(pb.slug)); } catch { /* 저장 불가 */ }
  };
  const drills = DRILLS.filter((d) => d.related?.playbook === pb.slug);
  const learn = useMemo(() => (pb.related?.learn || []).map((s) => ARTICLES.find((a) => a.slug === s)).filter(Boolean), [pb]);
  const others = PLAYBOOKS.filter((p) => p.slug !== pb.slug).sort((a, b) => (a.area === pb.area ? -1 : 0) - (b.area === pb.area ? -1 : 0)).slice(0, 3);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: pb.title,
    description: pb.desc,
    totalTime: `PT${pb.minutes}M`,
    step: pb.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.title, text: s.why })),
  };

  return (
    <article>
      <Helmet>
        <title>{`${pb.title} | ${t('playbook.title')} | TerminalNexus`}</title>
        <meta name="description" content={pb.desc} />
        <link rel="canonical" href={`${SITE}/playbook/${pb.slug}`} />
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      </Helmet>
      <nav className="pb-crumb" aria-label={t('playbook.title')}>
        <Link to="/playbook">{t('playbook.title')}</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/playbook?area=${pb.area}`}>{t(`playbook.areas.${pb.area}`)}</Link>
      </nav>
      <header className="pb-head">
        <h1>{pb.title}</h1>
        <p>{pb.desc}</p>
        <Meta pb={pb} />
        {pb.source === 'field' && <p className="pb-field-note"><em className="pb-field">{t('playbook.field_badge')}</em> {t('playbook.field_note')}</p>}
      </header>

      <section className="pb-sec">
        <h2>{t('playbook.when')}</h2>
        <ul className="pb-when">{pb.when.map((w) => <li key={w}>{w}</li>)}</ul>
      </section>

      <section className="pb-sec">
        <h2>{t('playbook.before')}</h2>
        <Items items={pb.before} />
      </section>

      <section className="pb-sec">
        <div className="pb-steps-head">
          <h2>{t('playbook.steps')}</h2>
          <span className="pb-progress" aria-live="polite">{t('playbook.progress', { done: done.size, total: pb.steps.length })}</span>
          {done.size > 0 && <button type="button" className="pb-reset" onClick={reset}>{t('playbook.reset')}</button>}
        </div>
        <ol className="pb-steps">
          {pb.steps.map((s, i) => (
            <li key={s.title} className={done.has(i) ? 'is-done' : ''}>
              <div className="pb-step-title">
                <span className="pb-num" aria-hidden="true">{i + 1}</span>
                <h3>{s.title}</h3>
                <label className="pb-check">
                  <input type="checkbox" checked={done.has(i)} onChange={() => toggle(i)} />
                  <span>{t('playbook.step_done')}</span>
                </label>
              </div>
              <p className="pb-why">{s.why}</p>
              <CodeBlock code={s.code} />
              {s.expect && <p className="pb-expect"><b>{t('playbook.expect')}</b> {s.expect}</p>}
            </li>
          ))}
        </ol>
      </section>

      <section className="pb-sec">
        <h2>{t('playbook.verify')}</h2>
        <Items items={pb.verify} />
      </section>

      <section className="pb-sec pb-rollback">
        <h2>{t('playbook.rollback')}</h2>
        <Items items={pb.rollback} />
      </section>

      <section className="pb-sec">
        <h2>{t('playbook.pitfalls')}</h2>
        <ul className="pb-pitfalls">{pb.pitfalls.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>

      {(learn.length > 0 || drills.length > 0 || pb.related?.tools?.length > 0) && (
        <section className="pb-sec">
          <h2>{t('playbook.related')}</h2>
          <div className="pb-related">
            {drills.map((d) => <Link key={d.slug} to={`/drill/${d.slug}`}><span>{t('drill.pb_link')}</span>{d.title}</Link>)}
            {learn.map((a) => <Link key={a.slug} to={`/learn/${a.slug}`}><span>{t('playbook.related_learn')}</span>{a.title}</Link>)}
            {(pb.related?.tools || []).map((id) => <Link key={id} to={`/tools/${id}`}><span>{t('playbook.related_tool')}</span>{t(`tools.${id}.name`)}</Link>)}
          </div>
        </section>
      )}

      <ShareBar path={`/playbook/${pb.slug}`} text={pb.title} />
      <AdSlot slot={import.meta.env.VITE_ADSENSE_SLOT_ARTICLE} />
      <nav className="pb-more" aria-label={t('playbook.more')}>
        <h2>{t('playbook.more')}</h2>
        {others.map((p) => <Link key={p.slug} to={`/playbook/${p.slug}`}>{p.title}</Link>)}
      </nav>
    </article>
  );
};

const PlaybookPage = () => {
  const { slug } = useParams();
  const pb = slug ? findPlaybook(slug) : null;
  if (slug && !pb) return <Navigate to="/playbook" replace />;
  return <div className="pb-page">{pb ? <PlaybookDetail pb={pb} /> : <PlaybookIndex />}</div>;
};

export default PlaybookPage;
