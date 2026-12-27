import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import AuthSuccess from './pages/auth/AuthSuccess';
import DashboardPage from './pages/DashboardPage';
import NotesPage from './pages/notes/NotesPage';
import TrackersPage from './pages/trackers/TrackersPage';
import CreateTrackerPage from './pages/trackers/CreateTrackerPage';
import NewTrackerPage from './pages/trackers/NewTrackerPage';
import AICreateTrackerPage from './pages/trackers/AICreateTrackerPage';
import TrackerDetailPage from './pages/trackers/TrackerDetailPage';
import ProfilePage from './pages/ProfilePage';
import TrashPage from './pages/TrashPage';
import CommandPalette from './components/ui/CommandPalette';
import AICheckInModal from './components/ai/AICheckInModal';
import InsightsPage from './pages/trackers/InsightsPage';
import LoadingSpinner from './components/shared/LoadingSpinner';

function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <LoadingSpinner fullScreen />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function GuestRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <LoadingSpinner fullScreen />;
  if (isAuthenticated) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <>
      <CommandPalette />
      <AICheckInModal />
      <Routes>
        <Route
          path="/login"
          element={
            <GuestRoute>
              <LoginPage />
            </GuestRoute>
          }
        />
        <Route
          path="/register"
          element={
            <GuestRoute>
              <RegisterPage />
            </GuestRoute>
          }
        />
        <Route path="/auth/success" element={<AuthSuccess />} />
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="notes" element={<NotesPage />} />
          <Route path="trackers" element={<TrackersPage />} />
          <Route path="trackers/new" element={<NewTrackerPage />} />
          <Route path="trackers/new/manual" element={<CreateTrackerPage />} />
          <Route path="trackers/new/ai" element={<AICreateTrackerPage />} />
          <Route path="trackers/:id" element={<TrackerDetailPage />} />
          <Route path="trackers/:id/insights" element={<InsightsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="trash" element={<TrashPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
