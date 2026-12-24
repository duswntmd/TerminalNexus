import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './Toc.css';

// 긴 글·절차서 목차. 넓은 화면에서는 본문 오른쪽에 붙어 따라오고, 좁은 화면에서는 머리 아래 접이식 상자.
// items: [{ id, label, sub? }] — id 는 본문 제목 요소의 id
const Toc = ({ items, offset = 430 }) => {
  const { t } = useTranslation();
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean);
    if (!els.length || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-80px 0px -65% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  if (items.length < 3) return null;
  const list = (
    <ol>
      {items.map((i) => (
        <li key={i.id} className={`${i.sub ? 'sub' : ''} ${active === i.id ? 'on' : ''}`}>
          <a href={`#${i.id}`} aria-current={active === i.id ? 'location' : undefined}>{i.label}</a>
        </li>
      ))}
    </ol>
  );
  return (
    <>
      <details className="tn-toc-box">
        <summary>{t('toc.title')} <span>{items.length}</span></summary>
        {list}
      </details>
      <nav className="tn-toc-side" aria-label={t('toc.title')} style={{ '--toc-offset': `${offset}px` }}>
        <p>{t('toc.title')}</p>
        {list}
      </nav>
    </>
  );
};

export default Toc;
