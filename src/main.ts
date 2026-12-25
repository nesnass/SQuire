import { createApp } from 'vue'
import App from './App.vue'
import { loadLanguage } from './i18n'
import { installHostBridge } from './native/lyrplay'
import { installDevStorePlugin } from './store/dev-store'
import './style.css'
import { installTheme } from './theme'

// Carries settings over from the skin's earlier name; must run before any store reads storage
try {
  for (const key of ['playerId', 'homeRecent']) {
    const old = localStorage.getItem(`altskin.${key}`)
    if (old !== null && localStorage.getItem(`squire.${key}`) === null) localStorage.setItem(`squire.${key}`, old)
    localStorage.removeItem(`altskin.${key}`)
  }
} catch {
  // storage unavailable (private mode); nothing to carry over
}

const app = createApp(App)
installDevStorePlugin(app)
installHostBridge()
installTheme()
// Labels are read as components are set up, so the language has to be there first
void loadLanguage().then(() => app.mount('#app'))
