import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NginxTool } from './ToolPanels';
import { NGINX_SAMPLE, checkNginx } from './nginxCheckLogic';

const ORDER = { bad: 0, warn: 1, info: 2, ok: 3 };

/* ── nginx 설정 점검 (붙여 넣은 설정을 브라우저 안에서만 읽음) ── */
const NginxCheck = () => {
  const { t } = useTranslation();
  const [text, setText] = useState(NGINX_SAMPLE);
  const r = useMemo(() => checkNginx(text), [text]);
  const items = [...r.items].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.line - b.line);
  const count = (s) => r.items.filter((x) => x.status === s).length;
  return (
    <>
      <label className="tl-field">
        <span>{t('tools.nginx.check_input')}</span>
        <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} spellCheck="false" />
      </label>
      <p className="tl-note">{t('tools.sshd.privacy')}</p>
      {r.errors.length > 0 ? (
        <>
          <p className="tl-error" role="status">{t('tools.nginx.check_syntax')}</p>
          <ul className="tl-chk-list">
            {r.errors.map((e) => (
              <li key={`${e.line}-${e.msg}`} className="tl-chk-bad">
                <div className="tl-chk-head"><span className="tl-chk-badge">{t('tools.nginx.check_err')}</span><span className="tl-chk-val">{e.line}{t('tools.sshd.line')}</span></div>
                <p>{e.msg}</p>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <div className="tl-chk-sum" role="status">
            <span className="bad">{t('tools.sshd.s_bad')} {count('bad')}</span>
            <span className="warn">{t('tools.sshd.s_warn')} {count('warn')}</span>
            <span className="info">{t('tools.sshd.s_info')} {count('info')}</span>
          </div>
          {!r.items.some((x) => x.status === 'bad' || x.status === 'warn') && <p className="tl-ok">{t('tools.nginx.check_clean')}</p>}
          <ul className="tl-chk-list">
            {items.map((x) => (
              <li key={x.id} className={`tl-chk-${x.status}`}>
                <div className="tl-chk-head">
                  <span className="tl-chk-badge">{t(`tools.sshd.s_${x.status}`)}</span>
                  <code>{x.key}</code>
                  {x.line > 0 && <span className="tl-chk-val">{x.line}{t('tools.sshd.line')}</span>}
                </div>
                <p>{x.why}</p>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="tl-note">{t('tools.nginx.check_note')}</p>
    </>
  );
};

/* 만들기 / 점검 전환 */
export const NginxTabs = () => {
  const { t } = useTranslation();
  const [mode, setMode] = useState('build');
  return (
    <>
      <div className="tl-seg-row" role="tablist">
        {['build', 'check'].map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} className={`tl-copy${mode === m ? ' is-on' : ''}`} onClick={() => setMode(m)}>{t(`tools.nginx.mode_${m}`)}</button>
        ))}
      </div>
      {mode === 'build' ? <NginxTool /> : <NginxCheck />}
    </>
  );
};

export default NginxTabs;
