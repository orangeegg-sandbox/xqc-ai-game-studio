import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { LanguageProvider } from './language';
import { Studio } from './projects/Studio';
import { ProviderState } from './projects/ProviderState';

const credits = new URLSearchParams(location.search).get('credits') === '1';
const Credits = lazy(() => import('./components/Credits'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      {credits ? (
        <Suspense fallback={null}><Credits /></Suspense>
      ) : (
        <ProviderState><Studio /></ProviderState>
      )}
    </LanguageProvider>
  </StrictMode>
);
