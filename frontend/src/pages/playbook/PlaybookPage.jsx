import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { PLAYBOOKS, PLAYBOOK_AREAS, findPlaybook } from '../../content/playbooks';
import { ARTICLES } from '../../content/articles';
import { DRILLS } from '../../content/drills';
import Toc from '../../components/Toc';
import BookmarkButton from '../../components/BookmarkButton';
import SupportBox from '../../components/SupportBox';
import { notifyLearnChange } from '../../lib/learnSync';
import CodeBlock from '../../components/CodeBlock';
import CommandChips from '../../components/CommandChips';
import ShareBar from '../../components/ShareBar';
import AdSlot from '../../components/AdSlot';
import PartnerCard from '../../components/PartnerCard';
import PathNext from '../../components/PathNext';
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

// 검색: 제목·설명·환경·단계 제목·명령까지 본다. 띄어 쓴 낱말이 모두 들어 있어야 맞음
const haystack = (p) => [p.title, p.desc, p.env, ...(p.when || []), ...p.steps.flatMap((s) => [s.title, s.code])].join('\n').toLowerCase();
const HAY = new Map();
const matchQuery = (p, q) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  if (!HAY.has(p.slug)) HAY.set(p.slug, haystack(p));
  const h = HAY.get(p.slug);
  return words.every((w) => h.includes(w));
};

const PlaybookIndex = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const area = PLAYBOOK_AREAS.includes(params.get('area')) ? params.get('area') : 'all';
  const q = params.get('q') || '';
  const shown = (area === 'all' ? PLAYBOOKS : PLAYBOOKS.filter((p) => p.area === area)).filter((p) => matchQuery(p, q));
  const setQ = (v) => {
    const next = new URLSearchParams(params);
    if (v) next.set('q', v); else next.delete('q');
    setParams(next, { replace: true });
  };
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
      <div className="pb-search">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('playbook.search_ph')} aria-label={t('playbook.search_label')} />
        {q && <span aria-live="polite">{t('playbook.search_count', { n: shown.length })}</span>}
      </div>
      {shown.length === 0 && <p className="pb-empty">{t('playbook.search_none')}</p>}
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

// 작업 계획서: 칸을 채우고 인쇄(PDF 저장)하면 절차서가 계획서 양식으로 나온다. 입력값은 이 브라우저에만 저장
const PLAN_KEY = (slug) => `tn.playbook.plan.${slug}`;
const PLAN_FIELDS = ['site', 'when', 'target', 'worker', 'checker', 'note'];
const readPlan = (slug) => {
  try { return JSON.parse(localStorage.getItem(PLAN_KEY(slug))) || {}; } catch { return {}; }
};

const PlanSheet = ({ pb }) => {
  const { t } = useTranslation();
  const [plan, setPlan] = useState(() => readPlan(pb.slug));
  useEffect(() => { setPlan(readPlan(pb.slug)); }, [pb.slug]);
  const set = (k, v) => {
    setPlan((prev) => {
      const next = { ...prev, [k]: v };
      try { localStorage.setItem(PLAN_KEY(pb.slug), JSON.stringify(next)); } catch { /* 저장 불가 */ }
      notifyLearnChange();
      return next;
    });
  };
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <details className="pb-plan">
        <summary>{t('playbook.plan_open')}</summary>
        <p className="pb-plan-help">{t('playbook.plan_help')}</p>
        <div className="pb-plan-grid">
          {PLAN_FIELDS.map((k) => (
            <label key={k} className={k === 'note' ? 'wide' : ''}>
              <span>{t(`playbook.plan_${k}`)}</span>
              {k === 'note'
                ? <textarea rows={2} value={plan[k] || ''} onChange={(e) => set(k, e.target.value)} />
                : <input value={plan[k] || ''} placeholder={k === 'when' ? today : ''} onChange={(e) => set(k, e.target.value)} />}
            </label>
          ))}
        </div>
        <button type="button" className="pb-plan-print-btn" onClick={() => window.print()}>{t('playbook.plan_print')}</button>
      </details>
      <table className="pb-plan-print">
        <caption>{t('playbook.plan_doc')}</caption>
        <tbody>
          <tr><th>{t('playbook.plan_name')}</th><td colSpan={3}>{pb.title}</td></tr>
          <tr><th>{t('playbook.plan_site')}</th><td>{plan.site}</td><th>{t('playbook.plan_when')}</th><td>{plan.when}</td></tr>
          <tr><th>{t('playbook.plan_target')}</th><td>{plan.target}</td><th>{t('playbook.risk_label')}</th><td>{t(`playbook.risk.${pb.risk}`)} · {t('playbook.minutes', { n: pb.minutes })}</td></tr>
          <tr><th>{t('playbook.plan_worker')}</th><td>{plan.worker}</td><th>{t('playbook.plan_checker')}</th><td>{plan.checker}</td></tr>
          {plan.note && <tr><th>{t('playbook.plan_note')}</th><td colSpan={3}>{plan.note}</td></tr>}
        </tbody>
      </table>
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
      notifyLearnChange();
      return next;
    });
  };
  const reset = () => {
    setDone(new Set());
    try { localStorage.setItem(DONE_KEY(pb.slug), '[]'); } catch { /* 저장 불가 */ }
    notifyLearnChange();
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
        <BookmarkButton path={`/playbook/${pb.slug}`} title={pb.title} kind="playbook" />
        <PlanSheet pb={pb} />
        {pb.source === 'field' && <p className="pb-field-note"><em className="pb-field">{t('playbook.field_badge')}</em> {t('playbook.field_note')}</p>}
      </header>

      <Toc offset={430} items={[
        { id: 'when', label: t('playbook.when') },
        { id: 'before', label: t('playbook.before') },
        { id: 'steps', label: t('playbook.steps') },
        ...pb.steps.map((s, i) => ({ id: `step${i + 1}`, label: `${i + 1}. ${s.title}`, sub: true })),
        { id: 'verify', label: t('playbook.verify') },
        { id: 'rollback', label: t('playbook.rollback') },
        { id: 'pitfalls', label: t('playbook.pitfalls') },
      ]} />

      <section className="pb-sec">
        <h2 id="when">{t('playbook.when')}</h2>
        <ul className="pb-when">{pb.when.map((w) => <li key={w}>{w}</li>)}</ul>
      </section>

      <section className="pb-sec">
        <h2 id="before">{t('playbook.before')}</h2>
        <Items items={pb.before} />
      </section>

      <section className="pb-sec">
        <div className="pb-steps-head">
          <h2 id="steps">{t('playbook.steps')}</h2>
          <span className="pb-progress" aria-live="polite">{t('playbook.progress', { done: done.size, total: pb.steps.length })}</span>
          {done.size > 0 && <button type="button" className="pb-reset" onClick={reset}>{t('playbook.reset')}</button>}
        </div>
        <ol className="pb-steps">
          {pb.steps.map((s, i) => (
            <li key={s.title} className={done.has(i) ? 'is-done' : ''}>
              <div className="pb-step-title">
                <span className="pb-print-box" aria-hidden="true">☐</span>
                <span className="pb-num" aria-hidden="true">{i + 1}</span>
                <h3 id={`step${i + 1}`}>{s.title}</h3>
                <label className="pb-check">
                  <input type="checkbox" checked={done.has(i)} onChange={() => toggle(i)} />
                  <span>{t('playbook.step_done')}</span>
                </label>
              </div>
              <p className="pb-why">{s.why}</p>
              <CodeBlock code={s.code} />
              <CommandChips code={s.code} />
              {s.expect && <p className="pb-expect"><b>{t('playbook.expect')}</b> {s.expect}</p>}
            </li>
          ))}
        </ol>
      </section>

      <section className="pb-sec">
        <h2 id="verify">{t('playbook.verify')}</h2>
        <Items items={pb.verify} />
      </section>

      <section className="pb-sec pb-rollback">
        <h2 id="rollback">{t('playbook.rollback')}</h2>
        <Items items={pb.rollback} />
      </section>

      <section className="pb-sec">
        <h2 id="pitfalls">{t('playbook.pitfalls')}</h2>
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

      <PathNext kind="playbook" slug={pb.slug} />
      <SupportBox />
      <ShareBar path={`/playbook/${pb.slug}`} text={pb.title} />
      <AdSlot slot={import.meta.env.VITE_ADSENSE_SLOT_ARTICLE} />
      <PartnerCard slot="playbook" />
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
