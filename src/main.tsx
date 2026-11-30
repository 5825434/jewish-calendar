import React from 'react';
import { createRoot } from 'react-dom/client';
import CloudAccount from './CloudAccount';
import './style.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><CloudAccount /></React.StrictMode>);
