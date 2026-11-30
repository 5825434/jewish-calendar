import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import offline from './build/offline.mjs';

export default defineConfig({
  plugins: [react(), offline()],
  base: '/jewish-calendar/',
});
