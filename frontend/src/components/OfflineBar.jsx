import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// 인터넷이 끊기면 화면 맨 아래에 알림 (저장한 화면만 열린다는 것)
const OfflineBar = () => {
  const { t } = useTranslation();
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const on = () => setOffline(false); const off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', bottom: 16, transform: 'translateX(-50%)', zIndex: 2000, padding: '0.55rem 1rem', borderRadius: 8, background: '#2b2f37', color: '#eceef1', border: '1px solid #3a404a', fontSize: '0.85rem', boxShadow: '0 8px 24px rgba(0,0,0,0.35)', maxWidth: 'calc(100vw - 32px)' }}>
      {t('offline.bar')}
    </div>
  );
};

export default OfflineBar;
