import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import './CodeBlock.css';

/** 명령 상자 + 복사 버튼. 클립보드를 못 쓰는 환경(http 등)에서는 버튼이 '복사 실패'로 알려 준다 */
const CodeBlock = ({ code, className = '' }) => {
  const { t } = useTranslation();
  const [state, setState] = useState('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setState('ok');
    } catch {
      setState('fail');
    }
    setTimeout(() => setState('idle'), 1500);
  };
  return (
    <div className={`cb ${className}`}>
      <pre className="cb-pre"><code>{code}</code></pre>
      <button type="button" className={`cb-copy ${state}`} onClick={copy} aria-live="polite">
        {state === 'ok' ? t('common.copied') : state === 'fail' ? t('common.copy_failed') : t('common.copy')}
      </button>
    </div>
  );
};

export default CodeBlock;
