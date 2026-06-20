// ─────────────────────────────────────────────────────────────
// src/context/AuthContext.jsx
//
// Provides auth state to the whole app via React Context.
// Wraps the Zustand store so pages use a single hook:
//   const { user, login, logout, isPatient } = useAuth();
//
// Also:
//   • Hydrates auth state from localStorage on startup
//   • Silently refreshes token if near expiry
//   • Listens for custom window events from apiClient
//     (mc:token-refreshed, mc:session-expired)
// ─────────────────────────────────────────────────────────────

import {
  createContext, useContext, useEffect, useCallback,
  useState, useRef,
} from 'react';
import { useNavigate }   from 'react-router-dom';
import toast             from 'react-hot-toast';
import { useAuthStore }  from '../store/authStore.js';
import * as authService  from '../services/authService.js';
import { ROUTES, ROLES } from '../utils/constants.js';

// ── Context ───────────────────────────────────────────────────
const AuthContext = createContext(null);

function normalizeUserProfile(profile) {
  if (!profile) return profile;
  return {
    ...profile,
    ...(profile.doctorProfile ?? {}),
  };
}

// ── Provider ──────────────────────────────────────────────────
export function AuthProvider({ children }) {
  const navigate = useNavigate();

  // Zustand store (persisted to localStorage)
  const {
    user, accessToken,
    login:      storeLogin,
    logout:     storeLogout,
    setUser,    setAccessToken,
    isAuthenticated, isPatient, isDoctor, isAdmin,
  } = useAuthStore();

  const [initialising, setInitialising] = useState(true);
  const refreshTimerRef = useRef(null);

  // ── Hydrate on mount ────────────────────────────────────────
  // If we have a stored token that isn't expired, re-fetch the
  // user profile to ensure it's fresh.  If the token is near
  // expiry, refresh it silently.
  useEffect(() => {
    async function hydrate() {
      const storedToken = authService.getStoredToken();

      if (!storedToken) {
        setInitialising(false);
        return;
      }

      if (authService.isTokenExpired(storedToken)) {
        // Attempt silent refresh via the httpOnly cookie
        try {
          const newToken = await authService.refreshToken();
          setAccessToken(newToken);
          const profile = normalizeUserProfile(await authService.getMe());
          setUser(profile);
        } catch {
          // Cookie expired or missing — go to login
          storeLogout();
        }
      } else {
        // Token is valid — refresh the profile from the server
        try {
          const profile = normalizeUserProfile(await authService.getMe());
          setUser(profile);
        } catch {
          storeLogout();
        }
      }

      setInitialising(false);
    }

    hydrate();
  }, []); // run once on mount

  // ── Listen for window events from apiClient ─────────────────
  useEffect(() => {
    function onTokenRefreshed(e) {
      setAccessToken(e.detail.token);
    }

    function onSessionExpired() {
      storeLogout();
      toast.error('Your session has expired. Please sign in again.', {
        id: 'session-expired',
      });
      navigate(ROUTES.LOGIN);
    }

    window.addEventListener('mc:token-refreshed', onTokenRefreshed);
    window.addEventListener('mc:session-expired',  onSessionExpired);

    return () => {
      window.removeEventListener('mc:token-refreshed', onTokenRefreshed);
      window.removeEventListener('mc:session-expired',  onSessionExpired);
    };
  }, [navigate, setAccessToken, storeLogout]);

  // ── Public login action ─────────────────────────────────────
  const login = useCallback(async ({ email, password }) => {
    const { accessToken: token, user: authUser } = await authService.login({ email, password });
    // Fetch full profile (includes role, fullName etc.)
    const profile = normalizeUserProfile(await authService.getMe());
    storeLogin(profile, token);
    return profile;
  }, [storeLogin]);

  // ── Public logout action ────────────────────────────────────
  const logout = useCallback(async () => {
    await authService.logout();
    storeLogout();
    clearTimeout(refreshTimerRef.current);
    navigate(ROUTES.HOME);
    toast.success('Signed out successfully');
  }, [storeLogout, navigate]);

  // ── Public register action ──────────────────────────────────
  const register = useCallback(async (payload) => {
    await authService.register(payload);
    // Auto-login after registration
    return login({ email: payload.email, password: payload.password });
  }, [login]);

  // ── Update profile locally (after settings save) ───────────
  const updateLocalUser = useCallback((patch) => {
    setUser({ ...user, ...patch });
  }, [user, setUser]);

  const value = {
    user,
    accessToken,
    initialising,
    isAuthenticated: isAuthenticated(),
    isPatient:       isPatient(),
    isDoctor:        isDoctor(),
    isAdmin:         isAdmin(),
    login,
    logout,
    register,
    updateLocalUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ── Hook ──────────────────────────────────────────────────────
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
