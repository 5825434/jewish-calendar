import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { cloudEnabled, nativeAndroid, webPlatform } from './cloudConfig';
import './style.css';

const CloudAccount = lazy(() => import('./CloudAccount'));

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {cloudEnabled ? <Suspense fallback={<p role="status">טוען את הלוח…</p>}><CloudAccount /></Suspense> : <App />}
  </React.StrictMode>,
);

if (import.meta.env.PROD && webPlatform && !nativeAndroid && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {
      // The calendar is still available while online if offline storage is unavailable.
    });
  }, { once: true });
}
