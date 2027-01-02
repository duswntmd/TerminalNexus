import React, { useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { ERRORS, ERROR_CATS, errCatLabel, findError } from '../../content/errors';
import { matchLog, similarErrors } from '../../content/errorMatch';
import { errorMetaDesc, siteLink } from '../../content/errorLinks';
import { runnableInShell } from '../../content/commandRefs';
import { SHELL_COMMANDS } from '../../content/shellCommands';
import { INCIDENT_BY_ERROR, incidentShellLink } from '../../content/incidentErrors';
import CodeBlock from '../../components/CodeBlock';
import BookmarkButton from '../../components/BookmarkButton';
import AdSlot from '../../components/AdSlot';
import ShareBar from '../../components/ShareBar';
import '../learn/Learn.css';
import '../commands/Commands.css';
import './Errors.css';

/** `코드` 를 <code> 로 */
const Inline = ({ text }) => text.split(/(`[^`]+`)/).map((s, i) => (s.startsWith('`') && s.endsWith('`') && s.length > 2 ? <code key={i}>{s.slice(1, -1)}</code> : s));

const EXAMPLES = ['No space left on device', 'Connection refused', 'Permission denied (publickey)', '502 Bad Gateway'];

const Results = ({ text }) => {
  const { t } = useTranslation();
  const found = useMemo(() => matchLog(text), [text]);
  const near = useMemo(() => (found.length ? [] : similarErrors(text)), [text, found]);
  if (!found.length && !near.length) {
    return <p className="cm-empty">{t('errors.none')} <Link to="/freeboard">{t('errors.ask_board')}</Link></p>;
  }
  return (
    <>
      <h2 className="cm-h2">{found.length ? t('errors.found', { n: found.length }) : t('errors.similar')}</h2>
      {found.length > 1 && <p className="er-hint">{t('errors.first_hint')}</p>}
      <ol className="er-hits">
        {found.map(({ e, line, no, count }) => (
          <li key={e.slug}>
            <Link to={`/errors/${e.slug}`}>
              <code>{e.msg}</code>
              <span>{e.ko}</span>
              <small>{t('errors.line', { no })}{count > 1 ? ` · ${t('errors.times', { n: count })}` : ''} <q>{line.length > 160 ? `${line.slice(0, 160)}…` : line}</q></small>
            </Link>
          </li>
        ))}
        {near.map((e) => <li key={e.slug}><Link to={`/errors/${e.slug}`}><code>{e.msg}</code><span>{e.ko}</span></Link></li>)}
      </ol>
    </>
  );
};

const ErrorIndex = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  // 붙여 넣은 글은 주소에 남기지 않는다 (로그에 서버 이름·IP 가 들어 있을 수 있음)
  const [text, setText] = useState('');
  const cat = params.get('cat') || '';
  const pickCat = (k) => { const n = new URLSearchParams(params); if (!k || k === cat) n.delete('cat'); else n.set('cat', k); setParams(n, { replace: true }); };
  const has = text.trim().length > 0;
  return (
    <>
      <Helmet>
        <title>{t('errors.meta_title')}</title>
        <meta name="description" content={t('errors.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/errors" />
      </Helmet>
      <header className="ln-head">
        <h1>{t('errors.title')}</h1>
        <p>{t('errors.subtitle', { n: ERRORS.length })}</p>
      </header>
      <label className="er-label" htmlFor="er-input">{t('errors.input')}</label>
      <textarea id="er-input" className="cm-search er-input" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('errors.placeholder')} spellCheck={false} autoCapitalize="off" autoComplete="off" />
      <div className="er-under">
        <small>{t('errors.private')}</small>
        {has && <button type="button" className="tn-btn tn-btn-ghost" onClick={() => setText('')}>{t('errors.clear')}</button>}
      </div>
      {!has && (
        <div className="cm-cats er-ex" role="group" aria-label={t('errors.examples')}>
          <span>{t('errors.examples')}</span>
          {EXAMPLES.map((x) => <button key={x} type="button" onClick={() => setText(x)}>{x}</button>)}
        </div>
      )}
      <div aria-live="polite">{has && <Results text={text} />}</div>
      {!has && (
        <>
          <div className="cm-cats" role="group" aria-label={t('errors.cats')}>
            <button type="button" className={!cat ? 'on' : ''} aria-pressed={!cat} onClick={() => pickCat('')}>{t('commands.all')}</button>
            {ERROR_CATS.map(([k, label]) => (
              <button key={k} type="button" className={cat === k ? 'on' : ''} aria-pressed={cat === k} onClick={() => pickCat(k)}>{label}</button>
            ))}
          </div>
          {ERROR_CATS.filter(([k]) => !cat || k === cat).map(([k, label]) => (
            <section key={k} className="cm-sec">
              <h2>{label}</h2>
              <ul className="cm-grid er-grid">
                {ERRORS.filter((e) => e.cat === k).map((e) => (
                  <li key={e.slug}><Link to={`/errors/${e.slug}`}><code>{e.msg}</code><span>{e.ko}</span></Link></li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
};

const ErrorDetail = ({ e }) => {
  const { t } = useTranslation();
  const title = t('errors.detail_title', { msg: e.msg });
  const links = e.links.map(siteLink).filter(Boolean);
  const sameCat = ERRORS.filter((x) => x.cat === e.cat && x.slug !== e.slug && !e.see.includes(x.slug));
  const inc = INCIDENT_BY_ERROR[e.slug];
  return (
    <article>
      <Helmet>
        <title>{`${title} | TerminalNexus`}</title>
        <meta name="description" content={errorMetaDesc(e)} />
        <link rel="canonical" href={`https://tnhub.kr/errors/${e.slug}`} />
      </Helmet>
      <nav className="ln-crumb"><Link to="/errors">{t('errors.title')}</Link> / <Link to={`/errors?cat=${e.cat}`}>{errCatLabel(e.cat)}</Link></nav>
      <header className="ln-head">
        <h1 className="cm-h1 er-h1"><code>{e.msg}</code></h1>
        <p>{e.ko}</p>
        <BookmarkButton path={`/errors/${e.slug}`} title={e.msg} kind="error" />
      </header>
      <h2 className="cm-h2">{t('errors.looks')}</h2>
      <pre className="cm-syntax er-sample"><code>{e.sample.join('\n')}</code></pre>
      <h2 className="cm-h2">{t('errors.mean')}</h2>
      <p className="er-p"><Inline text={e.mean} /></p>
      <h2 className="cm-h2">{t('errors.causes')}</h2>
      <dl className="er-causes">
        {e.causes.map(([c, how]) => <div key={c}><dt><Inline text={c} /></dt><dd><Inline text={how} /></dd></div>)}
      </dl>
      <h2 className="cm-h2">{t('errors.checks')}</h2>
      <div className="cm-ex">
        {e.checks.map(([cmd, d]) => (
          <div key={cmd} className="cm-ex-row">
            <p><Inline text={d} /></p>
            <CodeBlock code={cmd} />
            {runnableInShell(cmd, SHELL_COMMANDS) && <Link className="cm-try" to={`/play/linux?cmd=${encodeURIComponent(cmd)}`}>{t('commands.try_this')} →</Link>}
          </div>
        ))}
      </div>
      <h2 className="cm-h2">{t('errors.fix')}</h2>
      <ol className="er-fix">
        {e.fix.map(([d, cmd]) => <li key={d}><p><Inline text={d} /></p>{cmd && <CodeBlock code={cmd} />}</li>)}
      </ol>
      <aside className="cm-tip"><strong>{t('errors.tip')}</strong><p><Inline text={e.tip} /></p></aside>
      <p className="er-note">{t('errors.values_note')}</p>
      {inc && (
        <aside className="er-incident">
          <strong>{t('errors.incident_title')}</strong>
          <p>{t('errors.incident_desc', { title: inc[1] })}</p>
          <div><Link className="tn-btn tn-btn-primary" to={incidentShellLink(inc[0])}>{t('errors.incident_go')}</Link> <Link to="/incident">{t('drill.incident_all')} →</Link></div>
        </aside>
      )}
      {links.length > 0 && (
        <nav className="cm-see" aria-label={t('errors.more')}>
          <h2 className="cm-h2">{t('errors.more')}</h2>
          {links.map((l) => <Link key={l.path} to={l.path}><span>{t(`search.type_${l.type}`)}</span> {l.title || t(l.titleKey)}</Link>)}
        </nav>
      )}
      <nav className="cm-see" aria-label={t('errors.see')}>
        <h2 className="cm-h2">{t('errors.see')}</h2>
        {e.see.map(findError).filter(Boolean).map((x) => <Link key={x.slug} to={`/errors/${x.slug}`}><code>{x.msg}</code> <span>{x.ko}</span></Link>)}
      </nav>
      <p className="cm-foot"><Link to="/errors">{t('errors.paste_other')} →</Link></p>
      <ShareBar path={`/errors/${e.slug}`} text={title} />
      <AdSlot slot={import.meta.env.VITE_ADSENSE_SLOT_ARTICLE} />
      <nav className="ln-more" aria-label={t('errors.same_cat', { cat: errCatLabel(e.cat) })}>
        <h2>{t('errors.same_cat', { cat: errCatLabel(e.cat) })}</h2>
        {sameCat.map((x) => <Link key={x.slug} to={`/errors/${x.slug}`}>{x.msg}</Link>)}
      </nav>
    </article>
  );
};

const ErrorsPage = () => {
  const { slug } = useParams();
  const e = slug ? findError(slug) : null;
  if (slug && !e) return <Navigate to="/errors" replace />;
  return <div className="ln-page">{e ? <ErrorDetail key={e.slug} e={e} /> : <ErrorIndex />}</div>;
};

export default ErrorsPage;
