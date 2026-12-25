import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { clearOffline, offlinePageCount, offlineSaved, offlineSupported, saveAllOffline } from '../lib/offline';
import './OfflineBox.css';

// 절차서·학습 글·연습을 통째로 저장해 인터넷 없는 곳(전산실·폐쇄망)에서도 열게 한다
const OfflineBox = () => {
  const { t } = useTranslation();
  const [count, setCount] = useState(0);
  const [saved, setSaved] = useState(offlineSaved);
  const [prog, setProg] = useState(null);
  const [msg, setMsg] = useState('');
  const supported = offlineSupported();

  useEffect(() => { if (supported) offlinePageCount().then(setCount); }, [supported, prog]);

  if (!supported) return null;

  const save = async () => {
    setMsg(''); setProg({ done: 0, total: 1 });
    try {
      const r = await saveAllOffline((done, total) => setProg({ done, total }));
      setSaved(offlineSaved());
      setMsg(r.failed ? t('offline.partial', { n: r.failed }) : t('offline.done'));
    } catch { setMsg(t('offline.fail')); }
    setProg(null);
  };
  const clear = async () => { await clearOffline(); setSaved(null); setCount(0); setMsg(t('offline.cleared')); };

  return (
    <section className="ofl">
      <div className="ofl-text">
        <h2>{t('offline.title')}</h2>
        <p>{t('offline.desc')}</p>
        <small>
          {saved ? t('offline.status', { n: count, date: new Date(saved.at).toLocaleDateString() }) : t('offline.status_none', { n: count })}
        </small>
        {msg && <small className="ofl-msg" role="status">{msg}</small>}
      </div>
      <div className="ofl-act">
        {prog ? (
          <div className="ofl-prog" role="progressbar" aria-valuemin={0} aria-valuemax={prog.total} aria-valuenow={prog.done}>
            <i style={{ width: `${Math.round((prog.done / prog.total) * 100)}%` }} />
            <span>{prog.done} / {prog.total}</span>
          </div>
        ) : (
          <>
            <button type="button" className="tn-btn tn-btn-primary" onClick={save}>{saved ? t('offline.resave') : t('offline.save')}</button>
            {count > 0 && <button type="button" className="ofl-clear" onClick={clear}>{t('offline.clear')}</button>}
          </>
        )}
      </div>
    </section>
  );
};

export default OfflineBox;
