import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from './ToolPanels';
import { APPLY_CMDS, SSHD_SAMPLE, checkSshd, hardeningSnippet, summarize } from './sshdLogic';

const ORDER = { bad: 0, warn: 1, ok: 2, info: 3 };

/* ── sshd_config 보안 점검 ── */
export const SshdTool = () => {
  const { t } = useTranslation();
  const [text, setText] = useState(SSHD_SAMPLE);
  const r = useMemo(() => checkSshd(text), [text]);
  const items = [...r.items].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const sum = summarize(r.items);
  const snippet = hardeningSnippet(r.items);
  return (
    <>
      <label className="tl-field">
        <span>{t('tools.sshd.input')}</span>
        <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} spellCheck="false" />
      </label>
      <p className="tl-note">{t('tools.sshd.privacy')}</p>
      <div className="tl-sshd-sum" role="status">
        <span className="bad">{t('tools.sshd.s_bad')} {sum.bad}</span>
        <span className="warn">{t('tools.sshd.s_warn')} {sum.warn}</span>
        <span className="ok">{t('tools.sshd.s_ok')} {sum.ok}</span>
      </div>
      {r.effective && <p className="tl-ok">{t('tools.sshd.effective')}</p>}
      {r.includes.some((x) => x.beforeSettings) && <p className="tl-note">{t('tools.sshd.include_first', { path: r.includes[0].value })}</p>}
      {r.includes.length > 0 && !r.includes.some((x) => x.beforeSettings) && <p className="tl-note">{t('tools.sshd.include_late', { path: r.includes[0].value })}</p>}
      {r.dupes.length > 0 && <p className="tl-error">{t('tools.sshd.dupes', { list: r.dupes.map((d) => `${d.key} (${d.kept}행 적용, ${d.ignored}행 무시)`).join(', ') })}</p>}
      {r.matchLine > 0 && <p className="tl-note">{t('tools.sshd.match', { n: r.matchLine })}</p>}
      <ul className="tl-sshd-list">
        {items.map((x) => (
          <li key={x.id} className={`tl-sshd-${x.status}`}>
            <div className="tl-sshd-head">
              <span className="tl-sshd-badge">{t(`tools.sshd.s_${x.status}`)}</span>
              <code>{x.key}</code>
              <span className="tl-sshd-val">{x.value}{x.isDefault ? ` (${t('tools.sshd.default')})` : x.line ? ` · ${x.line}${t('tools.sshd.line')}` : ''}</span>
            </div>
            <p>{x.why}</p>
          </li>
        ))}
      </ul>
      {snippet && (
        <>
          <div className="tl-code-head"><h3 className="tl-sub">{t('tools.sshd.snippet')}</h3><Copy text={snippet} /></div>
          <pre className="tl-pre"><code>{snippet}</code></pre>
          <div className="tl-code-head"><h3 className="tl-sub">{t('tools.sshd.apply')}</h3><Copy text={APPLY_CMDS} /></div>
          <pre className="tl-pre"><code>{APPLY_CMDS}</code></pre>
        </>
      )}
      <p className="tl-note">{t('tools.sshd.note')}</p>
    </>
  );
};

export default SshdTool;
