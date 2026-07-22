# MedAtlas AI Frontend — voice-first healthcare experience

This frontend is the conversational shell for MedAtlas AI. ElevenLabs should power voice interaction here, while all healthcare reasoning and patient-data access remain in the backend.

## Run the full stack

```bash
# 1. Backend (terminal 1)
cd medichain-backend
cp .env.example .env   # fill DATABASE_URL, JWT_SECRET, PG_ENCRYPT_KEY
npm install
npm run dev            # API on :3000

# 2. AI workers (terminal 2, optional)
cd medichain-backend && npm run workers

# 3. Frontend (terminal 3)
cd medichain-frontend
npm install
npm run dev            # UI on :5173
```

All /api/* requests are proxied from :5173 → :3000 via vite.config.js.

## Frontend role in MedAtlas AI

The React app should present:
- microphone and continuous conversation controls
- live transcription and response history
- patient cards, timelines, prescriptions, and lab visualizations
- transparent supporting context for each spoken answer

The frontend should never talk to databases or medical documents directly. It should only call backend APIs or receive structured results that the voice layer can present naturally.

## What Phase 8 adds

### src/services/ — one file per domain
- apiClient.js      Axios: JWT inject, silent 401 refresh, 5xx toasts, network errors
- authService.js    login / register / logout / getMe / refreshToken / isTokenExpired
- doctorService.js  list / getById / availability / ratings / updateProfile
- appointmentService.js  book / list / updateStatus / cancel / reschedule
- recordService.js  getMedicalRecord / listVersions / timeline / diff / integrity
- accessService.js  requestAccess / approve / revoke / loadAllGrants
- notificationService.js  list / markRead / markAllRead / getUnreadCount
- prescriptionService.js  full upload pipeline + pollAiStatus

### src/hooks/
- useApi.js         { data, loading, error, refetch } — auto-fetches on mount
- usePolling.js     setInterval with auto-cleanup; usePollUntil variant
- useNotifications.js  30s poll → unread count → sidebar badge

### src/context/AuthContext.jsx
- login / logout / register / updateLocalUser
- Hydrates token from localStorage on startup
- Silent token refresh via httpOnly cookie
- Listens for mc:token-refreshed / mc:session-expired window events

### src/utils/
- constants.js     ROUTES, ROLES, STORAGE_KEYS, ERROR_CODES, APPT_STATUS
- storage.js       Safe localStorage wrapper
- errorHandler.js  parseError / toastError / extractFieldErrors

### src/components/layout/ProtectedRoute.jsx
- <ProtectedRoute roles?> — redirects to /login if not authenticated
- <PublicRoute> — redirects to /dashboard if already authenticated
- SplashScreen — animated loading shown while hydrating from localStorage
