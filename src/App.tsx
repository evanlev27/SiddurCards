import { useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { BottomNav } from './components/BottomNav';
import { migrateLegacyProgress } from './db/migrate';
import { useSettings } from './db/repo';
import { installAudioUnlock, setPlaybackAudioEnabled } from './lib/audioSession';
import { useCatalog } from './hooks';
import DeckPage from './pages/DeckPage';
import DecksPage from './pages/DecksPage';
import SettingsPage from './pages/SettingsPage';
import StatsPage from './pages/StatsPage';
import StudyPage from './pages/StudyPage';

function AudioSync() {
  const { tts } = useSettings();
  useEffect(() => installAudioUnlock(), []);
  useEffect(() => setPlaybackAudioEnabled(tts.playWhenMuted), [tts.playWhenMuted]);
  return null;
}

function Migrator() {
  const cat = useCatalog();
  useEffect(() => {
    if (cat) void migrateLegacyProgress([...cat.decks.values()].flatMap((d) => d.cards));
  }, [cat]);
  return null;
}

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
      <Migrator />
      <AudioSync />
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
