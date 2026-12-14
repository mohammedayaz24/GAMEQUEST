import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { EventProvider } from './context/EventContext';
import { PlayerProvider } from './context/PlayerContext';
import Layout from './components/common/Layout';
import LoadingScreen from './components/common/LoadingScreen';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const CharacterSelectPage = lazy(() => import('./pages/CharacterSelectPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const LobbyPage = lazy(() => import('./pages/LobbyPage'));
const LiveMapPage = lazy(() => import('./pages/LiveMapPage'));
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage'));
const ChipsPage = lazy(() => import('./pages/ChipsPage'));
const LunchPage = lazy(() => import('./pages/LunchPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));

export default function App() {
  return (
    <EventProvider>
      <PlayerProvider>
        <Layout>
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/characters" element={<CharacterSelectPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/lobby" element={<LobbyPage />} />
              <Route path="/map" element={<LiveMapPage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/chips" element={<ChipsPage />} />
              <Route path="/lunch" element={<LunchPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Layout>
      </PlayerProvider>
    </EventProvider>
  );
}
