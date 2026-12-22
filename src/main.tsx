import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import App from './App';
import './index.css';
import './phone.css';
import { applyPalette } from './lib/useTheme';

// Dev builds run from the Vite dev server; make that visible in the tab.
if (import.meta.env.DEV) document.title = 'Campus Desk (DEV)';

// The palette is per device; set it before the first paint of the app.
applyPalette();

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
