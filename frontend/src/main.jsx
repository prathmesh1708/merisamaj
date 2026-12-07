import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initSafeArea } from './core/utils/safeArea'
import { installKeyboardAwareInputs } from './core/utils/keyboardAwareInputs'

initSafeArea();
// Keep the field being typed in visible above the phone keyboard (all screens)
installKeyboardAwareInputs();

createRoot(document.getElementById('root')).render(
  <App />
);
