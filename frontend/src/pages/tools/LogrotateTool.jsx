import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from './ToolPanels';
import { LOGROTATE_SAMPLE, checkLogrotate, recommendLogrotate, verifyCmds } from '../../lib/logrotate';

const ORDER = { error: 0, warn: 1, info: 2 };
const CLS = { error: 'bad', warn: 'warn', info: 'info' };

/* ── logrotate 설정 점검 ── */
export const LogrotateTool = () => {
  const { t } = useTranslation();
  const [text, setText] = useState(LOGROTATE_SAMPLE);
  const items = useMemo(() => (text.trim() ? checkLogrotate(text) : []).map((x, i) => ({ ...x, id: i })).sort((a, b) => ORDER[a.level] - ORDER[b.level] || a.line - b.line), [text]);
  const count = (lv) => items.filter((x) => x.level === lv).length;
  const rec = useMemo(() => recommendLogrotate(text), [text]);
  const verify = verifyCmds();
  return (
    <>
      <label className="tl-field">
        <span>{t('tools.logrotate.input')}</span>
        <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} spellCheck="false" />
      </label>
      <div className="tl-checks">
        <button type="button" className="tl-copy" onClick={() => setText(LOGROTATE_SAMPLE)}>{t('tools.logrotate.sample')}</button>
        {text && <button type="button" className="tl-copy" onClick={() => setText('')}>{t('tools.logrotate.clear')}</button>}
      </div>
      <p className="tl-note">{t('tools.sshd.privacy')}</p>
      {text.trim() && (
        <>
          <div className="tl-chk-sum" role="status">
            <span className="bad">{t('tools.logrotate.l_error')} {count('error')}</span>
            <span className="warn">{t('tools.logrotate.l_warn')} {count('warn')}</span>
            <span className="info">{t('tools.logrotate.l_info')} {count('info')}</span>
          </div>
          {!items.length && <p className="tl-ok">{t('tools.logrotate.fine')}</p>}
          <ul className="tl-chk-list">
            {items.map((x) => (
              <li key={x.id} className={`tl-chk-${CLS[x.level]}`}>
                <div className="tl-chk-head">
                  <span className="tl-chk-badge">{t(`tools.logrotate.l_${x.level}`)}</span>
                  {x.line > 0 && <span className="tl-chk-val">{x.line}{t('tools.sshd.line')}</span>}
                </div>
                <p>{x.msg}</p>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="tl-code-head"><h3 className="tl-sub">{t('tools.logrotate.recommend')}</h3><Copy text={rec} /></div>
      <pre className="tl-pre"><code>{rec}</code></pre>
      <div className="tl-code-head"><h3 className="tl-sub">{t('tools.logrotate.verify')}</h3><Copy text={verify} /></div>
      <pre className="tl-pre"><code>{verify}</code></pre>
      <p className="tl-note">{t('tools.logrotate.note')}</p>
    </>
  );
};

export default LogrotateTool;
