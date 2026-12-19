import { Routes, Route, Navigate } from 'react-router-dom';
import { AnimatePresence }          from 'framer-motion';
import { Toaster }                  from 'react-hot-toast';

import { AuthProvider }             from '@/context/AuthContext.jsx';
import { ProtectedRoute, PublicRoute } from '@/components/layout/ProtectedRoute.jsx';
import { useThemeStore }            from '@/store/themeStore.js';
import AppLayout                    from '@/components/layout/AppLayout.jsx';
import { ROUTES, ROLES }            from '@/utils/constants.js';

import LandingPage            from '@/pages/LandingPage.jsx';
import { LoginPage }          from '@/pages/LoginPage.jsx';
import { RegisterPage }       from '@/pages/LoginPage.jsx';
import DashboardPage          from '@/pages/DashboardPage.jsx';
import { DoctorsPage }        from '@/pages/DoctorsPage.jsx';
import { DoctorProfilePage }  from '@/pages/DoctorsPage.jsx';
import { AppointmentBookPage }from '@/pages/DoctorsPage.jsx';
import { AppointmentsPage }   from '@/pages/DoctorsPage.jsx';
import RecordsPage            from '@/pages/RecordsPage.jsx';
import TimelinePage           from '@/pages/TimelinePage.jsx';
import DoctorRecordWorkspacePage from '@/pages/DoctorRecordWorkspacePage.jsx';
import { AccessManagerPage }  from '@/pages/AccessManagerPage.jsx';
import { PrescriptionUploadPage } from '@/pages/AccessManagerPage.jsx';
import { AIStatusPage }       from '@/pages/AccessManagerPage.jsx';
import AIToolsPage            from '@/pages/AIToolsPage.jsx';
import { NotificationsPage }  from '@/pages/AccessManagerPage.jsx';
import  SettingsPage        from '@/pages/AccessManagerPage.jsx';
import {
  AdminAuditLogPage,
  AdminDashboardPage,
  AdminDoctorVerificationPage,
  AdminUsersPage,
} from '@/pages/AdminPages.jsx';

export default function App() {
  const theme = useThemeStore((s) => s.theme);

  return (
    <AuthProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: {
            background:   theme === 'dark' ? '#0F1F3D' : '#FFFFFF',
            color:        theme === 'dark' ? '#F0F4FF' : '#0A1628',
            border:       `1px solid ${theme === 'dark' ? 'rgba(0,212,255,0.2)' : 'rgba(11,94,215,0.15)'}`,
            boxShadow:    '0 4px 24px rgba(0,0,0,0.15)',
            borderRadius: '12px',
            fontFamily:   'Inter, Poppins, sans-serif',
            fontSize:     '13px',
            fontWeight:   '500',
          },
          success: { iconTheme: { primary: '#00D4FF', secondary: '#0F1F3D' } },
          error:   { iconTheme: { primary: '#F87171', secondary: '#1a0a0a' } },
        }}
      />

      <AnimatePresence mode="wait">
        <Routes>
          <Route path={ROUTES.HOME}     element={<LandingPage />} />
          <Route path={ROUTES.LOGIN}    element={<PublicRoute><LoginPage /></PublicRoute>} />
          <Route path={ROUTES.REGISTER} element={<PublicRoute><RegisterPage /></PublicRoute>} />

          <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
            <Route path={ROUTES.DASHBOARD}     element={<DashboardPage />} />
            <Route path={ROUTES.DOCTORS}       element={<DoctorsPage />} />
            <Route path={ROUTES.DOCTOR_PROFILE()} element={<DoctorProfilePage />} />
            <Route path={ROUTES.APPOINTMENTS}  element={<AppointmentsPage />} />
            <Route path={ROUTES.NOTIFICATIONS} element={<NotificationsPage />} />
            <Route path={ROUTES.SETTINGS}      element={<SettingsPage />} />
            <Route path={ROUTES.ADMIN_DASHBOARD} element={
              <ProtectedRoute roles={[ROLES.ADMIN]}><AdminDashboardPage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.ADMIN_USERS} element={
              <ProtectedRoute roles={[ROLES.ADMIN]}><AdminUsersPage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.ADMIN_DOCTORS} element={
              <ProtectedRoute roles={[ROLES.ADMIN]}><AdminDoctorVerificationPage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.ADMIN_AUDIT} element={
              <ProtectedRoute roles={[ROLES.ADMIN]}><AdminAuditLogPage /></ProtectedRoute>
            }/>

            <Route path={ROUTES.BOOK_APPT()} element={
              <ProtectedRoute roles={[ROLES.PATIENT]}><AppointmentBookPage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.RECORDS} element={
              <ProtectedRoute roles={[ROLES.PATIENT]}><RecordsPage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.PATIENT_RECORD()} element={
              <ProtectedRoute roles={[ROLES.DOCTOR]}><DoctorRecordWorkspacePage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.TIMELINE} element={
              <ProtectedRoute roles={[ROLES.PATIENT]}><TimelinePage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.ACCESS} element={
              <ProtectedRoute roles={[ROLES.PATIENT, ROLES.DOCTOR]}><AccessManagerPage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.UPLOAD} element={
              <ProtectedRoute roles={[ROLES.PATIENT]}><PrescriptionUploadPage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.AI_TOOLS} element={
              <ProtectedRoute roles={[ROLES.PATIENT]}><AIToolsPage /></ProtectedRoute>
            }/>
            <Route path={ROUTES.AI_STATUS()} element={
              <ProtectedRoute roles={[ROLES.PATIENT]}><AIStatusPage /></ProtectedRoute>
            }/>
          </Route>

          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Routes>
      </AnimatePresence>
    </AuthProvider>
  );
}
