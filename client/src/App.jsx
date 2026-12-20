import { Suspense, lazy } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import PageSkeleton from './components/PageSkeleton.jsx';
import { pageVariants } from './lib/motion.js';
import { homeFor, useAuth } from './context/authContextValue.js';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Receiver = lazy(() => import('./pages/Receiver.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const SettingsPage = lazy(() => import('./pages/Settings.jsx'));
const Demo = lazy(() => import('./pages/Demo.jsx'));
const GuestSandbox = lazy(() => import('./pages/GuestSandbox.jsx'));

const OPS = ['broadcaster', 'admin'];

function NotFound() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="font-display text-3xl font-bold">Page not found</h1>
      <p className="mt-2 text-muted">That address does not exist in ZeroSignal.</p>
      <a className="mt-4 inline-block text-primary underline" href={user ? homeFor(user.role) : '/'}>Go to your home page</a>
    </div>
  );
}

export default function App() {
  const location = useLocation();
  // Group authenticated shell routes under one key so Layout (navbar) stays mounted and only Outlet animates.
  const isShell = ['/dashboard', '/analytics', '/demo', '/admin', '/receiver', '/settings'].some(
    (p) => location.pathname === p || location.pathname.startsWith(`${p}/`),
  );
  const routeKey = isShell ? '__shell__' : location.pathname;

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<PageSkeleton />}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={routeKey}
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <Routes location={location}>
              <Route path="/" element={<Landing />} />
              <Route path="/sandbox" element={<GuestSandbox />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword mode="reset" />} />
              <Route path="/setup-account" element={<ResetPassword mode="invite" />} />
              <Route element={<Layout />}>
                <Route path="/dashboard" element={<ProtectedRoute roles={OPS}><Dashboard /></ProtectedRoute>} />
                <Route path="/analytics" element={<ProtectedRoute roles={OPS}><Analytics /></ProtectedRoute>} />
                <Route path="/demo" element={<ProtectedRoute roles={OPS}><Demo /></ProtectedRoute>} />
                <Route path="/admin" element={<ProtectedRoute roles={['admin']}><Admin /></ProtectedRoute>} />
                <Route path="/receiver/:broadcastId?" element={<ProtectedRoute><Receiver /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </motion.div>
        </AnimatePresence>
      </Suspense>
    </MotionConfig>
  );
}
