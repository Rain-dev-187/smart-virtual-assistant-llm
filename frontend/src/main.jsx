import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import DiagramPage from './components/DiagramPage.jsx'
import { applyTheme } from './lib/theme.js'

/* Terapkan warna tema yang tersimpan sebelum render (tanpa kedip). */
applyTheme()

/* Rute diagram: /diagram menampilkan semua diagram, /diagram-<slug>
   satu diagram saja (mis. /diagram-arsitektur). Bentuk #/diagram...
   juga diterima untuk hosting statis tanpa rewrite. Selebihnya
   aplikasi utama. */
const jalur = (window.location.hash.startsWith('#/')
  ? window.location.hash.slice(1)
  : window.location.pathname
).replace(/\/+$/, '')
const cocokDiagram = jalur.match(/^\/diagram(?:-([a-z-]+))?$/)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {cocokDiagram ? <DiagramPage slug={cocokDiagram[1] || ''} /> : <App />}
  </StrictMode>,
)
