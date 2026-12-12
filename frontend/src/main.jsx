import { createRoot } from 'react-dom/client'
import { ThemeProvider } from '@mui/material/styles'
import './styles/gameFonts'
import './index.css'
import { i18nReady } from './i18n';
import theme from './theme'
import App from './App.jsx'
import { replaceStaticTagsOnRender } from './seoTags'

replaceStaticTagsOnRender()

// 영어를 고른 사람은 영어 문구를 받은 뒤 그린다 (한국어는 바로)
i18nReady.finally(() => {
  createRoot(document.getElementById('root')).render(
    <ThemeProvider theme={theme}>
      <App />
    </ThemeProvider>
  )
})
