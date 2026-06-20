import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user:        null,
      accessToken: null,
      login:          (user, accessToken) => set({ user, accessToken }),
      setAccessToken: (accessToken)        => set({ accessToken }),
      setUser:        (user)               => set({ user }),
      logout:         ()                   => set({ user: null, accessToken: null }),
      isAuthenticated: () => !!(get().accessToken && get().user),
      isPatient:  () => get().user?.role === 'patient',
      isDoctor:   () => get().user?.role === 'doctor',
      isAdmin:    () => get().user?.role === 'admin',
    }),
    {
      name: 'mc-auth',
      partialize: (s) => ({ user: s.user, accessToken: s.accessToken }),
    }
  )
);
