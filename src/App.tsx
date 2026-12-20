import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { SocketProvider } from '@/providers/SocketProvider';
import LandscapePrompt from '@/components/LandscapePrompt';
import { RoomWatcher } from '@/components/RoomWatcher';
import PadMenuNav from '@/components/PadMenuNav';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { isNativeApp, isStandalone } from '@/lib/platform';
import { initNative } from '@/lib/native';
import { audioManager } from '@/utils/audioManager';
import Home from '@/screens/Home';
import ModeSelect from '@/screens/ModeSelect';
import SoloSetup from '@/screens/SoloSetup';
import Lobby from '@/screens/Lobby';
import Results from '@/screens/Results';
import { Privacy, Terms } from '@/screens/Legal';
import Support from '@/screens/Support';
import Leaderboard from '@/screens/Leaderboard';
import Admin from '@/screens/Admin';
import Settings from '@/screens/Settings';

// Phaser is most of the download; the menus shouldn't wait for it.
const loadPlayScreen = () => import('@/screens/PlayScreen');
const PlayScreen = lazy(loadPlayScreen);

/** Reading the legal pages in portrait is fine; everything else is landscape-only. */
const PORTRAIT_OK = new Set(['/privacy', '/terms']);

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const prepareGame = /^\/(solo|lobby|quick|join|game)(\/|$)/.test(location.pathname);
  // Installing the offline cache also downloads Phaser. Wait for play intent
  // on a first visit, but keep update checks active for returning installs.
  const [offlineEnabled, setOfflineEnabled] = useState(() => !!navigator.serviceWorker?.controller || isStandalone());

  useEffect(() => {
    if (prepareGame) {
      setOfflineEnabled(true);
      void loadPlayScreen().catch(() => { /* the route retries on navigation */ });
    }
  }, [prepareGame]);

  useEffect(() => {
    const install = () => setOfflineEnabled(true);
    window.addEventListener('appinstalled', install);
    return () => window.removeEventListener('appinstalled', install);
  }, []);

  useEffect(() => {
    audioManager.init();
    void initNative(() => navigate(-1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SocketProvider>
      <RoomWatcher />
      <PadMenuNav />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/play" element={<ModeSelect />} />
        <Route path="/solo" element={<SoloSetup />} />
        <Route path="/lobby" element={<Lobby />} />
        <Route path="/quick" element={<Lobby key="quick" quick />} />
        <Route path="/join/:code" element={<Lobby />} />
        <Route
          path="/game"
          element={
            <Suspense fallback={<div className="h-[100dvh] w-full bg-[#14141f]" />}>
              <PlayScreen />
            </Suspense>
          }
        />
        <Route path="/results" element={<Results />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/support" element={<Support />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/settings" element={<Settings />} />
        {/* Links from the old site. */}
        <Route path="/mode-selection" element={<Navigate to="/play" replace />} />
        <Route path="/character-selection" element={<Navigate to="/solo" replace />} />
        <Route path="/map-selection" element={<Navigate to="/solo" replace />} />
        <Route path="/multiplayer-lobby" element={<Navigate to="/lobby" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!PORTRAIT_OK.has(location.pathname) && <LandscapePrompt />}
      {offlineEnabled && !isNativeApp() && <UpdatePrompt />}
      {/* Faint CRT scanlines over everything. */}
      <div className="scanlines" aria-hidden="true" />
    </SocketProvider>
  );
}
