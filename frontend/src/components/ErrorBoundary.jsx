import React from 'react';
import i18n from '../i18n';

/**
 * 화면 하나가 오류로 멈춰도 메뉴와 나머지 사이트는 살아 있게 한다.
 * 이것이 없으면 차트 하나의 오류로 사이트 전체가 하얗게 된다. 다른 화면으로 가면(resetKey) 다시 그린다.
 */
class ErrorBoundary extends React.Component {
  state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError() { return { failed: true }; }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey === state.key ? null : { failed: false, key: props.resetKey };
  }

  componentDidCatch(error) { console.error('화면 오류:', error); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ maxWidth: 520, margin: '0 auto', padding: '6rem 1rem', textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.4rem', color: 'var(--tn-text)' }}>{i18n.t('crash.title')}</h1>
        <p style={{ color: 'var(--tn-text-2)', lineHeight: 1.7 }}>{i18n.t('crash.desc')}</p>
        <p style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="tn-btn tn-btn-primary" onClick={() => window.location.reload()}>{i18n.t('crash.reload')}</button>
          <a className="tn-btn tn-btn-ghost" href="/">{i18n.t('crash.home')}</a>
        </p>
      </div>
    );
  }
}

export default ErrorBoundary;
