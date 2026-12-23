import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { LanguageProvider } from './language';
import { Studio } from './projects/Studio';
import { ProviderState } from './projects/ProviderState';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider><ProviderState><Studio /></ProviderState></LanguageProvider>
  </StrictMode>
);
