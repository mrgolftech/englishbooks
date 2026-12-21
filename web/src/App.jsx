import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AppShell from './layouts/AppShell';
import Admin from './pages/Admin';
import Bookshelf from './pages/Bookshelf';
import Favorites from './pages/Favorites';
import Login from './pages/Login';
import Notebooks from './pages/Notebooks';
import Reader from './pages/Reader';
import Register from './pages/Register';
import Review from './pages/Review';
import Settings from './pages/Settings';
import Stats from './pages/Stats';

function RequireAuth({ children }) {
  const { token, user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', color: 'var(--text-secondary)' }}>
        正在加载绘本馆...
      </div>
    );
  }
  if (!token || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (user.mustChangePassword && location.pathname !== '/settings') {
    return <Navigate to="/settings" replace state={{ mustChangePassword: true }} />;
  }
  return children;
}

function RequireAdmin({ children }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/" replace />;
  return children;
}

function PublicOnly({ children }) {
  const { token, user, loading } = useAuth();
  if (loading) return null;
  if (token && user) return <Navigate to="/" replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnly>
            <Login />
          </PublicOnly>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnly>
            <Register />
          </PublicOnly>
        }
      />
      <Route
        path="/read/:bookId"
        element={
          <RequireAuth>
            <Reader />
          </RequireAuth>
        }
      />
      <Route
        path="/"
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<Bookshelf />} />
        <Route path="favorites" element={<Favorites />} />
        <Route path="notebooks" element={<Notebooks />} />
        <Route path="review" element={<Review />} />
        <Route path="stats" element={<Stats />} />
        <Route path="settings" element={<Settings />} />
        <Route
          path="admin"
          element={
            <RequireAdmin>
              <Admin />
            </RequireAdmin>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
