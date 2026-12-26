import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AppShell from './layouts/AppShell';
import { notifyNativeAppReady } from './lib/native';

const Admin = lazy(() => import('./pages/Admin'));
const Bookshelf = lazy(() => import('./pages/Bookshelf'));
const CourseBook = lazy(() => import('./pages/CourseBook'));
const CourseCollection = lazy(() => import('./pages/CourseCollection'));
const CourseLesson = lazy(() => import('./pages/CourseLesson'));
const CourseWordsTrainer = lazy(() => import('./pages/CourseWordsTrainer'));
const Courses = lazy(() => import('./pages/Courses'));
const Favorites = lazy(() => import('./pages/Favorites'));
const Login = lazy(() => import('./pages/Login'));
const Me = lazy(() => import('./pages/Me'));
const Notebooks = lazy(() => import('./pages/Notebooks'));
const Reader = lazy(() => import('./pages/Reader'));
const Register = lazy(() => import('./pages/Register'));
const Review = lazy(() => import('./pages/Review'));
const Settings = lazy(() => import('./pages/Settings'));
const Stats = lazy(() => import('./pages/Stats'));

function PageLoader({ text = '正在加载...' }) {
  return (
    <div className="kids-root kids-loading-screen" role="status" aria-live="polite">
      <span className="lr-spinner" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

function RequireAuth({ children }) {
  const { token, user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader text="正在加载绘本馆..." />;
  if (!token || !user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (user.mustChangePassword && location.pathname !== '/settings') {
    return <Navigate to="/settings" replace state={{ mustChangePassword: true }} />;
  }
  return children;
}

function RequireAdmin({ children }) {
  const { isAdmin } = useAuth();
  return isAdmin ? children : <Navigate to="/" replace />;
}

function PublicOnly({ children }) {
  const { token, user, loading } = useAuth();
  if (loading) return null;
  return token && user ? <Navigate to="/" replace /> : children;
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/read/:bookId" element={<RequireAuth><Reader /></RequireAuth>} />
        <Route path="/courses/:mediaId/words" element={<RequireAuth><CourseWordsTrainer /></RequireAuth>} />
        <Route path="/courses/:mediaId/lessons/:lessonId" element={<RequireAuth><CourseLesson /></RequireAuth>} />
        <Route path="/" element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route index element={<Navigate to="/courses" replace />} />
          <Route path="courses" element={<Courses />} />
          <Route path="courses/collection/:slug" element={<CourseCollection />} />
          <Route path="courses/:mediaId" element={<CourseBook />} />
          <Route path="books" element={<Bookshelf />} />
          <Route path="favorites" element={<Favorites />} />
          <Route path="notebooks" element={<Notebooks />} />
          <Route path="review" element={<Review />} />
          <Route path="stats" element={<Stats />} />
          <Route path="me" element={<Me />} />
          <Route path="settings" element={<Settings />} />
          <Route path="admin" element={<RequireAdmin><Admin /></RequireAdmin>} />
        </Route>
        <Route path="*" element={<Navigate to="/courses" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => notifyNativeAppReady());
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
