import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/kids/shell.css';
import './styles/kids/home.css';
import './styles/kids/shelf.css';
import './styles/kids/reader.css';
import './styles/kids/stages.css';
import './styles/kids/exam.css';
import './styles/kids/vinyl.css';
import './styles/kids/subpages.css';
import { initNativeEnvironment } from './lib/native';
import App from './App.jsx';

initNativeEnvironment();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    const hasNativeCache = (() => {
      try {
        const raw = window.LittleReadNative?.getCapabilities?.();
        return Boolean(raw && JSON.parse(raw).webAssetCache);
      } catch {
        return false;
      }
    })();
    if (hasNativeCache) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const r of regs) r.unregister().catch(() => {});
      }).catch(() => {});
    } else {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  });
}
