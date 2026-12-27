import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { CatalogProvider } from './catalog';
import { BottomNav } from './components/BottomNav';
import { Loading } from './components/Controls';
import { migrateLegacyIfNeeded } from './db/migrate';
import { installClipUnlock } from './lib/clips';
import DecksPage from './pages/DecksPage';

const DeckPage = lazy(() => import('./pages/DeckPage'));
const WordsPage = lazy(() => import('./pages/WordsPage'));
const StatsPage = lazy(() => import('./pages/StatsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const StudyPage = lazy(() => import('./pages/StudyPage'));

function Startup() {
  useEffect(() => {
    void migrateLegacyIfNeeded().catch(() => {});
    return installClipUnlock();
  }, []);
  return null;
}

function Layout() {
  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)] pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      <main className="mx-auto w-full max-w-xl px-4 py-4">
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
      <BottomNav />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <CatalogProvider>
        <Startup />
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<DecksPage />} />
              <Route path="/deck/:deckId" element={<DeckPage />} />
              <Route path="/words" element={<WordsPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="/study" element={<StudyPage />} />
            <Route path="/study/:deckId" element={<StudyPage />} />
          </Routes>
        </Suspense>
      </CatalogProvider>
    </BrowserRouter>
  );
}
