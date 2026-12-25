import { createRoot } from 'react-dom/client'
import './styles/siteFonts'
import './index.css'
import './theme-light.css'
import { i18nReady } from './i18n';
import App from './App.jsx'
import { replaceStaticTagsOnRender } from './seoTags'
import { registerServiceWorker } from './lib/offline'

replaceStaticTagsOnRender()
if (import.meta.env.PROD) registerServiceWorker()

// 영어를 고른 사람은 영어 문구를 받은 뒤 그린다 (한국어는 바로)
i18nReady.finally(() => {
  createRoot(document.getElementById('root')).render(
    <App />
  )
})
