import React, { useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { COMMANDS, COMMAND_CATS, catLabel, findCommand } from '../../content/commands';
import { runnableInShell, usedIn } from '../../content/commandRefs';
import { SHELL_COMMANDS } from '../../content/shellCommands';
import { PLAYBOOKS } from '../../content/playbooks';
import { DRILLS } from '../../content/drills';
import { ARTICLES } from '../../content/articles';
import { ERRORS } from '../../content/errors';
import CodeBlock from '../../components/CodeBlock';
import BookmarkButton from '../../components/BookmarkButton';
import AdSlot from '../../components/AdSlot';
import PartnerCard from '../../components/PartnerCard';
import ShareBar from '../../components/ShareBar';
import '../learn/Learn.css';
import './Commands.css';

/** `코드` 를 <code> 로 */
const Inline = ({ text }) => text.split(/(`[^`]+`)/).map((s, i) => (s.startsWith('`') && s.endsWith('`') && s.length > 2 ? <code key={i}>{s.slice(1, -1)}</code> : s));

const norm = (s) => (s || '').toLowerCase();

const CommandIndex = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const cat = params.get('cat') || '';
  const shown = useMemo(() => {
    const w = norm(q).trim();
    return COMMANDS.filter((c) => (!cat || c.cat === cat) && (!w || norm(c.name).includes(w) || norm(c.summary).includes(w) || c.ex.some(([cmd, d]) => norm(cmd).includes(w) || norm(d).includes(w))));
  }, [q, cat]);
  const pickCat = (k) => { const n = new URLSearchParams(params); if (!k || k === cat) n.delete('cat'); else n.set('cat', k); setParams(n, { replace: true }); };
  return (
    <>
      <Helmet>
        <title>{t('commands.meta_title')}</title>
        <meta name="description" content={t('commands.meta_desc')} />
        <link rel="canonical" href="https://tnhub.kr/commands" />
      </Helmet>
      <header className="ln-head">
        <h1>{t('commands.title')}</h1>
        <p>{t('commands.subtitle', { n: COMMANDS.length })}</p>
      </header>
      <input className="cm-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('commands.search')} aria-label={t('commands.search')} />
      <div className="cm-cats" role="group" aria-label={t('commands.cats')}>
        <button type="button" className={!cat ? 'on' : ''} aria-pressed={!cat} onClick={() => pickCat('')}>{t('commands.all')}</button>
        {COMMAND_CATS.map(([k, label]) => (
          <button key={k} type="button" className={cat === k ? 'on' : ''} aria-pressed={cat === k} onClick={() => pickCat(k)}>{label}</button>
        ))}
      </div>
      {shown.length === 0 && <p className="cm-empty">{t('commands.none')} <Link to={`/search?q=${encodeURIComponent(q)}`}>{t('commands.site_search')}</Link></p>}
      {COMMAND_CATS.filter(([k]) => shown.some((c) => c.cat === k)).map(([k, label]) => (
        <section key={k} className="cm-sec">
          <h2>{label}</h2>
          <ul className="cm-grid">
            {shown.filter((c) => c.cat === k).map((c) => (
              <li key={c.name}><Link to={`/commands/${c.name}`}><code>{c.name}</code><span>{c.summary}</span></Link></li>
            ))}
          </ul>
        </section>
      ))}
      <p className="cm-foot">{t('commands.foot')} <Link to="/play/linux">{t('commands.try_shell')} →</Link></p>
    </>
  );
};

const RefList = ({ title, base, items }) => (items.length ? (
  <div className="cm-refs-col">
    <h3>{title}</h3>
    <ul>{items.slice(0, 8).map((x) => <li key={x.slug}><Link to={`${base}/${x.slug}`}>{x.title}</Link></li>)}</ul>
  </div>
) : null);

const CommandDetail = ({ c }) => {
  const { t } = useTranslation();
  const refs = useMemo(() => usedIn(c.name, { PLAYBOOKS, DRILLS, ARTICLES, ERRORS }), [c.name]);
  const hasRefs = refs.playbooks.length + refs.drills.length + refs.articles.length + refs.errors.length > 0;
  const title = t('commands.detail_title', { name: c.name, summary: c.summary.replace(/\.$/, '') });
  const sameCat = COMMANDS.filter((x) => x.cat === c.cat && x.name !== c.name);
  return (
    <article>
      <Helmet>
        <title>{`${title} | TerminalNexus`}</title>
        <meta name="description" content={`리눅스 ${c.name} 명령어 사용법과 실무 예시. ${c.summary} 예: ${c.ex.slice(0, 3).map(([cmd]) => cmd.split('\n')[0]).join(', ')}`.slice(0, 160)} />
        <link rel="canonical" href={`https://tnhub.kr/commands/${c.name}`} />
      </Helmet>
      <nav className="ln-crumb"><Link to="/commands">{t('commands.title')}</Link> / <Link to={`/commands?cat=${c.cat}`}>{catLabel(c.cat)}</Link></nav>
      <header className="ln-head">
        <h1 className="cm-h1"><code>{c.name}</code></h1>
        <p>{c.summary}</p>
        <BookmarkButton path={`/commands/${c.name}`} title={`${c.name}: ${c.summary}`} kind="command" />
      </header>
      <h2 className="cm-h2">{t('commands.syntax')}</h2>
      <pre className="cm-syntax"><code>{c.syntax}</code></pre>
      <h2 className="cm-h2">{t('commands.examples')}</h2>
      <div className="cm-ex">
        {c.ex.map(([cmd, d]) => (
          <div key={cmd} className="cm-ex-row">
            <p>{d}</p>
            <CodeBlock code={cmd} />
            {runnableInShell(cmd, SHELL_COMMANDS) && <Link className="cm-try" to={`/play/linux?cmd=${encodeURIComponent(cmd)}`}>{t('commands.try_this')} →</Link>}
          </div>
        ))}
      </div>
      <aside className="cm-tip"><strong>{t('commands.tip')}</strong><p><Inline text={c.tip} /></p></aside>
      {c.tool && <Link className="ln-tool" to={`/tools/${c.tool}`}><span>{t('commands.tool', { name: t(`tools.${c.tool}.name`) })}</span><span aria-hidden="true">→</span></Link>}
      {hasRefs && (
        <section className="cm-refs">
          <h2 className="cm-h2">{t('commands.used_in')}</h2>
          <div className="cm-refs-grid">
            <RefList title={t('commands.ref_playbook')} base="/playbook" items={refs.playbooks} />
            <RefList title={t('commands.ref_drill')} base="/drill" items={refs.drills} />
            <RefList title={t('commands.ref_learn')} base="/learn" items={refs.articles} />
            <RefList title={t('commands.ref_error')} base="/errors" items={refs.errors} />
          </div>
        </section>
      )}
      {c.see?.length > 0 && (
        <nav className="cm-see" aria-label={t('commands.see')}>
          <h2 className="cm-h2">{t('commands.see')}</h2>
          {c.see.filter(findCommand).map((n) => <Link key={n} to={`/commands/${n}`}><code>{n}</code> <span>{findCommand(n).summary}</span></Link>)}
        </nav>
      )}
      <p className="cm-foot">{t('commands.shell_note')} <Link to="/play/linux">{t('commands.try_shell')} →</Link></p>
      <ShareBar path={`/commands/${c.name}`} text={title} />
      <AdSlot slot={import.meta.env.VITE_ADSENSE_SLOT_ARTICLE} />
      <PartnerCard slot="commands" />
      <nav className="ln-more" aria-label={t('commands.same_cat', { cat: catLabel(c.cat) })}>
        <h2>{t('commands.same_cat', { cat: catLabel(c.cat) })}</h2>
        {sameCat.map((x) => <Link key={x.name} to={`/commands/${x.name}`}>{x.name}: {x.summary}</Link>)}
      </nav>
    </article>
  );
};

const CommandsPage = () => {
  const { name } = useParams();
  const c = name ? findCommand(name) : null;
  if (name && !c) return <Navigate to={`/commands?q=${encodeURIComponent(name)}`} replace />;
  return <div className="ln-page">{c ? <CommandDetail c={c} /> : <CommandIndex />}</div>;
};

export default CommandsPage;
