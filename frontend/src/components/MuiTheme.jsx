import { ThemeProvider } from '@mui/material/styles';
import theme from '../theme';

// MUI는 게시판·회원·로또 등 일부 화면에서만 쓴다. 앱 전체를 감싸면 첫 화면도 MUI를 받아야 해서
// 그 화면들만 여기서 감싼다 (App.jsx의 lazyMuiPage). MUI를 쓰는 새 화면은 lazyMuiPage로 등록할 것.
export const withMui = (Page) => {
  const Wrapped = (props) => (
    <ThemeProvider theme={theme}>
      <Page {...props} />
    </ThemeProvider>
  );
  Wrapped.displayName = `withMui(${Page.displayName || Page.name || 'Page'})`;
  return Wrapped;
};
