import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { initLang } from './i18n.js'

// the saved language is loaded first, so the app never flashes English
initLang().finally(() => createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>))
