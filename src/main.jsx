import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import './index.css'
import App from './App.jsx'
import { installAudioUnlock } from './lib/alertSound.js'

installAudioUnlock()

createRoot(document.getElementById('root')).render(<App />)
