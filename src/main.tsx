import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { cloudEnabled } from './cloudConfig';
import './style.css';

const CloudAccount = lazy(() => import('./CloudAccount'));

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {cloudEnabled ? <Suspense fallback={<p role="status">טוען את הלוח…</p>}><CloudAccount /></Suspense> : <App />}
  </React.StrictMode>,
);
