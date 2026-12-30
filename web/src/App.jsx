import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { getStoredToken, prefetchApi } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import KidsLandscapeShell from './layouts/KidsLandscapeShell';
import { notifyNativeAppReady } from './lib/native';

const loadCourses = () => import('./pages/Courses');
const loadCourseBook = () => import('./pages/CourseBook');
const loadCourseLesson = () => import('./pages/CourseLesson');
const loadReader = () => import('./pages/Reader');

const Admin = lazy(() => import('./pages/Admin'));
const CourseBook = lazy(loadCourseBook);
const CourseLesson = lazy(loadCourseLesson);
const CourseWordsTrainer = lazy(() => import('./pages/CourseWordsTrainer'));
const Courses = lazy(loadCourses);
const Favorites = lazy(() => import('./pages/Favorites'));
const Login = lazy(() => import('./pages/Login'));
const Notebooks = lazy(() => import('./pages/Notebooks'));
const Reader = lazy(loadReader);
const Register = lazy(() => import('./pages/Register'));
const Review = lazy(() => import('./pages/Review'));
const Settings = lazy(() => import('./pages/Settings'));
const Stats = lazy(() => import('./pages/Stats'));

// Break initial boot waterfall: kick off active route chunk + API prefetch in parallel with /api/auth/me
if (typeof window !== 'undefined' && getStoredToken()) {
  const p = window.location.pathname || '/';
  if (p === '/' || p === '/courses' || p === '/books') {
    loadCourses().catch(() => {});
    prefetchApi('/api/courses/overview');
    prefetchApi('/api/series');
    prefetchApi('/api/courses/collections');
    prefetchApi('/api/user/stats');
  } else if (/^\/courses\/[^/]+\/lessons\/[^/]+/.test(p)) {
    loadCourseLesson().catch(() => {});
    const lid = decodeURIComponent(p.split('/')[4] || '');
    if (lid) prefetchApi(`/api/courses/lessons/${encodeURIComponent(lid)}`);
  } else if (/^\/courses\/[^/]+$/.test(p)) {
    loadCourseBook().catch(() => {});
    const mid = decodeURIComponent(p.split('/')[2] || '');
    if (mid) prefetchApi(`/api/courses/books/${encodeURIComponent(mid)}`);
  } else if (/^\/read\/[^/]+/.test(p)) {
    loadReader().catch(() => {});
    const bid = decodeURIComponent(p.split('/')[2] || '');
    if (bid) prefetchApi(`/api/books/${encodeURIComponent(bid)}`);
  }
}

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

function BooksRedirect() {
  const [sp] = useSearchParams();
  const series = sp.get('series');
  const target = series
    ? `/courses?section=intensive-books&col=${encodeURIComponent(series)}`
    : '/courses?section=intensive-books';
  return <Navigate to={target} replace />;
}

function CollectionRedirect() {
  const { slug } = useParams();
  const target = slug ? `/courses?section=all&col=${encodeURIComponent(slug)}` : '/courses';
  return <Navigate to={target} replace />;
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
        <Route path="/" element={<RequireAuth><KidsLandscapeShell /></RequireAuth>}>
          <Route index element={<Navigate to="/courses" replace />} />
          <Route path="courses" element={<Courses />} />
          <Route path="courses/collection/:slug" element={<CollectionRedirect />} />
          <Route path="courses/:mediaId" element={<CourseBook />} />
          <Route path="books" element={<BooksRedirect />} />
          <Route path="favorites" element={<Favorites />} />
          <Route path="notebooks" element={<Notebooks />} />
          <Route path="review" element={<Review />} />
          <Route path="stats" element={<Stats />} />
          <Route path="me" element={<Navigate to="/settings" replace />} />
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
