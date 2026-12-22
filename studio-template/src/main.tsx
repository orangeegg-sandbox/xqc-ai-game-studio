import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { LanguageProvider } from './language';
import { Studio } from './projects/Studio';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider><Studio /></LanguageProvider>
  </StrictMode>
);
