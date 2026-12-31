import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { buildIndex, search, terms, highlight } from '../content/searchIndex';
import './SearchPage.css';

const TYPES = ['all', 'error', 'command', 'article', 'playbook', 'drill', 'rules', 'tool', 'menu'];

const Marked = ({ text, ws }) => highlight(text, ws).map((p, i) => (p.hit ? <mark key={i}>{p.s}</mark> : <React.Fragment key={i}>{p.s}</React.Fragment>));

const SearchPage = () => {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const type = TYPES.includes(params.get('type')) ? params.get('type') : 'all';
  const [draft, setDraft] = useState(q);
  const inputRef = useRef(null);

  useEffect(() => { setDraft(q); }, [q]);
  useEffect(() => { inputRef.current?.focus(); }, []);

  // 입력이 멈추면 주소에 반영 (뒤로 가기로 검색어를 되돌릴 수 있게 replace)
  useEffect(() => {
    if (draft === q) return undefined;
    const id = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (draft.trim()) next.set('q', draft); else next.delete('q');
      setParams(next, { replace: true });
    }, 200);
    return () => clearTimeout(id);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const index = useMemo(() => buildIndex(t), [t, i18n.language]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => search(index, q), [index, q]);
  const ws = terms(q);
  const counts = TYPES.reduce((m, k) => ({ ...m, [k]: k === 'all' ? all.length : all.filter((r) => r.type === k).length }), {});
  const shown = type === 'all' ? all : all.filter((r) => r.type === type);

  const pickType = (k) => {
    const next = new URLSearchParams(params);
    if (k === 'all') next.delete('type'); else next.set('type', k);
    setParams(next, { replace: true });
  };

  return (
    <div className="sr-page">
      <Helmet>
        <title>{q ? `${q} - ${t('search.title')} | TerminalNexus` : `${t('search.title')} | TerminalNexus`}</title>
        <meta name="robots" content="noindex, follow" />
        <link rel="canonical" href="https://tnhub.kr/search" />
      </Helmet>

      <h1 className="sr-title">{t('search.title')}</h1>
      <form className="sr-form" role="search" onSubmit={(e) => { e.preventDefault(); }}>
        <span className="sr-prompt" aria-hidden="true">$ grep -i</span>
        <input
          ref={inputRef}
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t('search.placeholder')}
          aria-label={t('search.title')}
          maxLength={80}
          enterKeyHint="search"
        />
      </form>

      {q.trim() && (
        <div className="sr-tabs" role="tablist" aria-label={t('search.filter')}>
          {TYPES.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={type === k} className={type === k ? 'on' : ''} onClick={() => pickType(k)} disabled={k !== 'all' && counts[k] === 0}>
              {t(`search.type_${k}`)} <span>{counts[k]}</span>
            </button>
          ))}
        </div>
      )}

      {!q.trim() ? (
        <div className="sr-empty">
          <p>{t('search.hint')}</p>
          <div className="sr-chips">
            {t('search.examples').split(',').map((w) => (
              <button key={w} type="button" onClick={() => setDraft(w.trim())}>{w.trim()}</button>
            ))}
          </div>
        </div>
      ) : shown.length === 0 ? (
        <div className="sr-empty">
          <p>{t('search.none', { q })}</p>
          <p className="sr-sub">{t('search.none_tip')} <Link to="/freeboard">{t('nav.freeboard.name')}</Link></p>
        </div>
      ) : (
        <>
          <p className="sr-count" aria-live="polite">{t('search.count', { n: shown.length })}</p>
          <ul className="sr-list">
            {shown.map((r) => (
              <li key={r.path}>
                <Link to={r.path}>
                  <span className={`sr-type sr-type-${r.type}`}>{t(`search.type_${r.type}`)}</span>
                  <strong><Marked text={r.title} ws={ws} /></strong>
                  <span className="sr-snip"><Marked text={r.snippet || r.desc} ws={ws} /></span>
                  <span className="sr-path">{r.path}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export default SearchPage;
