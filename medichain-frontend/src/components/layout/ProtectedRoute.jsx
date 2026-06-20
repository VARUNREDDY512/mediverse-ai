// ─────────────────────────────────────────────────────────────
// src/components/layout/ProtectedRoute.jsx
//
// Wraps any route that requires authentication.
// While auth is initialising (hydrating from localStorage) it
// shows the splash screen — never flashes the login page.
// ─────────────────────────────────────────────────────────────

import { Navigate, useLocation } from 'react-router-dom';
import { motion }                from 'framer-motion';
import { useAuth }               from '@/context/AuthContext.jsx';
import { ROUTES, getDefaultRouteForRole } from '@/utils/constants.js';

// ── Splash / loading screen ────────────────────────────────────
function SplashScreen() {
  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center"
      style={{ background: 'var(--bg-base)' }}
    >
      {/* Animated logo ring */}
      <motion.div
        className="relative w-20 h-20 mb-6"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
      >
        {/* Outer spinning ring */}
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-t-transparent border-r-transparent"
          style={{ borderColor: 'rgba(0,212,255,0.3)', borderTopColor: 'transparent', borderRightColor: 'transparent' }}
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
        />
        {/* Inner spinning ring (opposite) */}
        <motion.div
          className="absolute inset-2 rounded-full border-2 border-b-transparent border-l-transparent"
          style={{ borderColor: 'rgba(11,94,215,0.5)', borderBottomColor: 'transparent', borderLeftColor: 'transparent' }}
          animate={{ rotate: -360 }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
        />
        {/* Center dot */}
        <div
          className="absolute inset-0 flex items-center justify-center"
        >
          <motion.div
            className="w-4 h-4 rounded-full"
            style={{ background: 'linear-gradient(135deg, #0B5ED7, #00D4FF)' }}
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          />
        </div>
      </motion.div>

      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="font-display font-semibold text-lg"
        style={{ color: 'var(--text-primary)' }}
      >
        Medi<span className="gradient-text">Chain</span>
      </motion.p>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="text-xs font-mono mt-2"
        style={{ color: 'var(--text-muted)' }}
      >
        Securing your health data…
      </motion.p>
    </div>
  );
}

// ── Protected route ────────────────────────────────────────────
/**
 * @param {string[]} [roles]  Optional array of allowed roles.
 *                            If omitted, any authenticated user may access.
 * @param {React.ReactNode} children
 */
export function ProtectedRoute({ children, roles }) {
  const { isAuthenticated, initialising, user } = useAuth();
  const location = useLocation();

  // Show splash while we're checking localStorage / refreshing token
  if (initialising) return <SplashScreen />;

  // Not logged in — redirect to login, preserving intended destination
  if (!isAuthenticated) {
    return (
      <Navigate
        to={ROUTES.LOGIN}
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  // Role check
  if (roles && roles.length > 0 && !roles.includes(user?.role)) {
    return (
      <Navigate to={getDefaultRouteForRole(user?.role)} replace />
    );
  }

  return children;
}

// ── Public-only route (login / register) ──────────────────────
/**
 * Redirects already-authenticated users away from login/register.
 */
export function PublicRoute({ children }) {
  const { isAuthenticated, initialising, user } = useAuth();

  if (initialising) return <SplashScreen />;
  if (isAuthenticated) return <Navigate to={getDefaultRouteForRole(user?.role)} replace />;

  return children;
}

export { SplashScreen };
