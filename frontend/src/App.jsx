import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { LoadingSpinner } from './components/UIStates';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NetworkProvider } from './context/NetworkContext';
import AdminDashboardPage from './pages/AdminDashboardPage';
import CivicSafetyPage from './pages/CivicSafetyPage';
import FeedbackPage from './pages/FeedbackPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import IoTPage from './pages/IoTPage';
import LoginPage from './pages/LoginPage';
import OfflineModePage from './pages/OfflineModePage';
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';
import SafeCirclePage from './pages/SafeCirclePage';
import SafeRoutePage from './pages/SafeRoutePage';
import SosPage from './pages/SosPage';
import WelcomePage from './pages/WelcomePage';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="auth-page">
        <LoadingSpinner label="Verifying AEGIS AI session..." />
      </div>
    );
  }
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  if (loading) {
    return (
      <div className="auth-page">
        <LoadingSpinner label="Verifying admin access..." />
      </div>
    );
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/routes" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <NetworkProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<WelcomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/routes" element={<SafeRoutePage />} />
              <Route path="/sos" element={<SosPage />} />
              <Route path="/safe-circle" element={<SafeCirclePage />} />
              <Route path="/iot" element={<IoTPage />} />
              <Route path="/civic" element={<CivicSafetyPage />} />
              <Route path="/offline" element={<OfflineModePage />} />
              <Route path="/feedback" element={<FeedbackPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminDashboardPage />
                  </AdminRoute>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </NetworkProvider>
    </AuthProvider>
  );
}
