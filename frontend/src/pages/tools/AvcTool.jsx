import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from './ToolPanels';
import { AVC_SAMPLE, AVC_NEVER, analyzeAvc } from '../../lib/avc';

/* ── SELinux 거부(AVC) 로그 풀이 ── */
export const AvcTool = () => {
  const { t } = useTranslation();
  const [text, setText] = useState(AVC_SAMPLE);
  const res = useMemo(() => analyzeAvc(text), [text]);
  return (
    <>
      <label className="tl-field">
        <span>{t('tools.avc.input')}</span>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck="false" />
      </label>
      <div className="tl-checks">
        <button type="button" className="tl-copy" onClick={() => setText(AVC_SAMPLE)}>{t('tools.avc.sample')}</button>
        {text && <button type="button" className="tl-copy" onClick={() => setText('')}>{t('tools.avc.clear')}</button>}
      </div>
      <p className="tl-note">{t('tools.sshd.privacy')}</p>
      {text.trim() && (
        <div className="tl-chk-sum" role="status">
          <span className="bad">{t('tools.avc.total')} {res.total}</span>
          <span className="info">{t('tools.avc.kinds')} {res.groups.length}</span>
        </div>
      )}
      {text.trim() && !res.total && <p className="tl-note">{t('tools.avc.none')}</p>}
      <ul className="tl-chk-list">
        {res.groups.map((g, i) => {
          const cmds = g.ex.fixes.map((f) => f.cmd).join('\n');
          return (
            <li key={i} className={g.rec.permissive ? 'tl-chk-info' : 'tl-chk-bad'}>
              <div className="tl-chk-head">
                <span className="tl-chk-badge">{g.rec.permissive ? 'permissive' : 'denied'}</span>
                {g.count > 1 && <span className="tl-chk-val">×{g.count}</span>}
                {g.rec.comm && <span className="tl-chk-val">comm={g.rec.comm}</span>}
              </div>
              <dl className="tl-avc">
                <dt>{t('tools.avc.who')}</dt><dd>{g.ex.who} <code>{g.rec.source}</code></dd>
                <dt>{t('tools.avc.what')}</dt><dd>{g.ex.what}</dd>
                <dt>{t('tools.avc.act')}</dt><dd>{g.ex.act}</dd>
              </dl>
              {g.ex.cause && <p>{g.ex.cause}</p>}
              {g.ex.fixes.length > 0 && (
                <>
                  <div className="tl-code-head"><h4 className="tl-sub">{t('tools.avc.fix')}</h4><Copy text={cmds} /></div>
                  <ol className="tl-avc-fix">
                    {g.ex.fixes.map((f, k) => (
                      <li key={k}><code>{f.cmd}</code><span>{f.why}</span></li>
                    ))}
                  </ol>
                </>
              )}
              {g.ex.notes.map((n, k) => <p key={k} className="tl-note">{n}</p>)}
            </li>
          );
        })}
      </ul>
      <h3 className="tl-sub">{t('tools.avc.never')}</h3>
      <ul className="tl-avc-never">
        {AVC_NEVER.map((n) => <li key={n}>{n}</li>)}
      </ul>
      <div className="tl-code-head"><h3 className="tl-sub">{t('tools.avc.collect')}</h3><Copy text={COLLECT} /></div>
      <pre className="tl-pre"><code>{COLLECT}</code></pre>
    </>
  );
};

const COLLECT = 'ausearch -m avc -ts recent          # 최근 10분\nausearch -m avc -ts today -i         # 오늘, 사람이 읽기 쉬운 형식\njournalctl -t setroubleshoot --since -1h   # setroubleshoot 가 있으면 설명까지\nsemodule -DB                         # 기록이 안 남으면 숨겨진 거부(dontaudit)까지 보이게\nsemodule -B                          # 확인 뒤 원래대로';

export default AvcTool;
