import { useNavigate, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './NotFoundPage.css';

const GLITCH_CHARS = '!@#$%^&*?/\\<>[]{}|~0123456789ABCDEF';
const glitch = (str) =>
  str.split('').map((c) =>
    Math.random() < 0.15
      ? GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)]
      : c
  ).join('');

const NotFoundPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const last = location.pathname.split('/').filter(Boolean).pop() || '';
  let word = last;
  try { word = decodeURIComponent(last); } catch { /* 잘못된 %xx 는 그대로 */ }
  const guess = word.replace(/\.html$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 40);
  const [displayText, setDisplayText] = useState('404');
  const [scanY, setScanY] = useState(0);

  // 글리치 숫자 애니메이션
  useEffect(() => {
    let count = 0;
    const id = setInterval(() => {
      if (count < 18) {
        setDisplayText(glitch('404'));
        count++;
      } else {
        setDisplayText('404');
        clearInterval(id);
      }
    }, 60);
    return () => clearInterval(id);
  }, []);

  // 스캔라인 애니메이션
  useEffect(() => {
    const id = setInterval(() => {
      setScanY((y) => (y + 1) % 100);
    }, 20);
    return () => clearInterval(id);
  }, []);

  return (
    <>
      <Helmet>
        <title>{`404 — ${t('notfound.title')} | TerminalNexus`}</title>
      </Helmet>

      <div className="nf-root">
        {/* 배경 그리드 */}
        <div className="nf-grid" />
        {/* 스캔라인 */}
        <div className="nf-scanline" style={{ top: `${scanY}%` }} />

        <div className="nf-container">
          {/* 메인 404 텍스트 */}
          {/* 화면에는 글리치 숫자만 보이고, 화면 읽기 프로그램과 검색엔진에는 제목으로 읽힌다 */}
          <h1 className="nf-code" aria-label={`404 ${t('notfound.title')}`}>
            <span className="nf-glitch" data-text={displayText} aria-hidden="true">{displayText}</span>
          </h1>

          {/* 터미널 스타일 메시지 */}
          <div className="nf-terminal">
            <div className="nf-terminal-header">
              <span className="nf-dot nf-dot-red" />
              <span className="nf-dot nf-dot-yellow" />
              <span className="nf-dot nf-dot-green" />
              <span className="nf-terminal-title">terminal — error</span>
            </div>
            <div className="nf-terminal-body">
              <p><span className="nf-prompt">$</span> <span className="nf-cmd">navigate</span> <span className="nf-arg">"{location.pathname}"</span></p>
              <p className="nf-error">Error: No static resource found at this path.</p>
              <p className="nf-hint">{'>'} {t('notfound.hint')}</p>
              <p className="nf-blink">_</p>
            </div>
          </div>

          {/* 버튼 그룹 */}
          <div className="nf-actions">
            <button className="nf-btn nf-btn-primary" onClick={() => navigate('/')}>
              <span className="nf-btn-icon">⌂</span> {t('notfound.home')}
            </button>
            <button className="nf-btn nf-btn-secondary" onClick={() => navigate(-1)}>
              <span className="nf-btn-icon">←</span> {t('notfound.back')}
            </button>
          </div>

          {/* 빠른 링크 */}
          <div className="nf-links">
            <span className="nf-links-label">{t('notfound.quick')}:</span>
            {[
              // 없는 주소의 마지막 낱말로 사이트 검색 (예: /learn/lvm-extnd → lvm extnd)
              ...(guess ? [{ path: '/search?q=' + encodeURIComponent(guess), label: t('notfound.search', { q: guess }) }] : []),
              { path: '/playbook', label: t('nav.playbook.name') },
              { path: '/learn', label: t('nav.learn.name') },
              { path: '/paths', label: t('nav.paths.name') },
            ].map(({ path, label }) => (
              <button key={path} className="nf-quick-link" onClick={() => navigate(path)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
};

export default NotFoundPage;
