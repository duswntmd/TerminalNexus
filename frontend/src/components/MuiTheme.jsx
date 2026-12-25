import { useEffect, useState } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import theme, { lightTheme } from '../theme';

// MUI는 게시판·회원·로또 등 일부 화면에서만 쓴다. 앱 전체를 감싸면 첫 화면도 MUI를 받아야 해서
// 그 화면들만 여기서 감싼다 (App.jsx의 lazyMuiPage). MUI를 쓰는 새 화면은 lazyMuiPage로 등록할 것.
// html 의 data-theme(themeMode.js)을 지켜보다가 밝은·어두운 MUI 테마를 바꿔 끼운다
const useHtmlTheme = () => {
  const read = () => (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const [mode, setMode] = useState(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setMode(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return mode;
};

export const withMui = (Page) => {
  const Wrapped = (props) => {
    const mode = useHtmlTheme();
    return (
      <ThemeProvider theme={mode === 'light' ? lightTheme : theme}>
        <Page {...props} />
      </ThemeProvider>
    );
  };
  Wrapped.displayName = `withMui(${Page.displayName || Page.name || 'Page'})`;
  return Wrapped;
};
