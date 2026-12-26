import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from './ToolPanels';
import { BLKID_SAMPLE, FSTAB_SAMPLE, FSTAB_VERIFY, checkFstab, fstabSummary } from './fstabLogic';

const worst = (r) => (r.issues.some((x) => x.level === 'bad') ? 'bad' : r.issues.some((x) => x.level === 'warn') ? 'warn' : 'ok');

/* ── /etc/fstab 검사 ── */
export const FstabTool = () => {
  const { t } = useTranslation();
  const [text, setText] = useState(FSTAB_SAMPLE);
  const [ids, setIds] = useState(BLKID_SAMPLE);
  const rows = useMemo(() => checkFstab(text, ids), [text, ids]);
  const sum = fstabSummary(rows);
  const fixedAll = rows.some((r) => r.fixed) ? rows.map((r) => r.fixed || r.text).join('\n') : '';
  return (
    <>
      <div className="tl-grid">
        <label className="tl-field"><span>{t('tools.fstab.input')}</span><textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} spellCheck="false" /></label>
        <label className="tl-field"><span>{t('tools.fstab.blkid')}</span><textarea rows={9} value={ids} onChange={(e) => setIds(e.target.value)} spellCheck="false" placeholder="sudo blkid" /></label>
      </div>
      <p className="tl-note">{t('tools.sshd.privacy')}</p>
      <div className="tl-chk-sum" role="status">
        <span className="bad">{t('tools.sshd.s_bad')} {sum.bad}</span>
        <span className="warn">{t('tools.sshd.s_warn')} {sum.warn}</span>
        <span className="ok">{t('tools.fstab.clean', { n: sum.clean, total: sum.lines })}</span>
      </div>
      <ul className="tl-chk-list">
        {rows.map((r) => (
          <li key={r.line} className={`tl-chk-${worst(r)}`}>
            <div className="tl-chk-head">
              <span className="tl-chk-badge">{r.line}{t('tools.sshd.line')}</span>
              <code className="tl-chk-val">{r.text}</code>
            </div>
            {r.issues.length === 0 && <p>{t('tools.fstab.fine')}</p>}
            {r.issues.map((x) => <p key={x.msg} className={`tl-chk-msg-${x.level}`}><b>{t(`tools.fstab.l_${x.level}`)}</b> {x.msg}</p>)}
            {r.fixed && <p className="tl-chk-fix"><b>{t('tools.fstab.fixed')}</b> <code>{r.fixed}</code></p>}
          </li>
        ))}
      </ul>
      {fixedAll && (
        <>
          <div className="tl-code-head"><h3 className="tl-sub">{t('tools.fstab.fixed_all')}</h3><Copy text={fixedAll} /></div>
          <pre className="tl-pre"><code>{fixedAll}</code></pre>
        </>
      )}
      <div className="tl-code-head"><h3 className="tl-sub">{t('tools.fstab.verify')}</h3><Copy text={FSTAB_VERIFY} /></div>
      <pre className="tl-pre"><code>{FSTAB_VERIFY}</code></pre>
      <p className="tl-note">{t('tools.fstab.note')}</p>
    </>
  );
};

export default FstabTool;
