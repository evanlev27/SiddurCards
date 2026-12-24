import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/frank-ruhl-libre/hebrew-400.css';
import '@fontsource/frank-ruhl-libre/hebrew-500.css';
import '@fontsource/frank-ruhl-libre/hebrew-700.css';
import '@fontsource/frank-ruhl-libre/latin-400.css';
import '@fontsource/frank-ruhl-libre/latin-500.css';
import '@fontsource/frank-ruhl-libre/latin-700.css';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { watchForUpdates } from './lib/swUpdate';
import './index.css';

void navigator.storage?.persist?.();

registerSW({ immediate: true, onRegisteredSW: (_url, registration) => watchForUpdates(registration) });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
