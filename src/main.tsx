import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import App from './App';
import './index.css';

// Dev builds run from the Vite dev server; make that visible in the tab.
if (import.meta.env.DEV) document.title = 'Campus Desk (DEV)';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
