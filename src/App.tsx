import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { BottomNav } from './components/BottomNav';
import DeckPage from './pages/DeckPage';
import DecksPage from './pages/DecksPage';
import SettingsPage from './pages/SettingsPage';
import StatsPage from './pages/StatsPage';
import StudyPage from './pages/StudyPage';

function Layout() {
  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)] pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      <main className="mx-auto w-full max-w-xl px-4 py-4">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<DecksPage />} />
          <Route path="/deck/:deckId" element={<DeckPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="/study" element={<StudyPage />} />
        <Route path="/study/:deckId" element={<StudyPage />} />
      </Routes>
    </BrowserRouter>
  );
}
