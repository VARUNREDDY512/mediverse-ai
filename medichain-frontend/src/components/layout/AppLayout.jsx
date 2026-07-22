import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/context/AuthContext.jsx';
import { useNotifications } from '@/hooks/useNotifications.js';
import { Logo, ThemeToggle } from '@/components/ui/index.jsx';
import { ROUTES } from '@/utils/constants.js';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import {
  LayoutDashboard, Users, Calendar, FileText,
  GitBranch, ShieldCheck, Upload, Bell,
  Settings, LogOut,
  ClipboardList, Shield,
} from 'lucide-react';

const PATIENT_NAV = [
  { to: ROUTES.DASHBOARD, icon: LayoutDashboard, label: 'Dashboard' },
  { to: ROUTES.DOCTORS, icon: Users, label: 'Doctors' },
  { to: ROUTES.APPOINTMENTS, icon: Calendar, label: 'Appointments' },
  { to: ROUTES.RECORDS, icon: FileText, label: 'Records' },
  { to: ROUTES.TIMELINE, icon: GitBranch, label: 'Timeline' },
  { to: ROUTES.ACCESS, icon: ShieldCheck, label: 'Access Control' },
  { to: ROUTES.UPLOAD, icon: Upload, label: 'Upload Rx' },
];

const DOCTOR_NAV = [
  { to: ROUTES.DASHBOARD, icon: LayoutDashboard, label: 'Dashboard' },
  { to: ROUTES.APPOINTMENTS, icon: Calendar, label: 'Appointments' },
  { to: ROUTES.ACCESS, icon: ShieldCheck, label: 'Access' },
];

const ADMIN_NAV = [
  { to: ROUTES.ADMIN_DASHBOARD, icon: LayoutDashboard, label: 'Dashboard' },
  { to: ROUTES.ADMIN_USERS, icon: Users, label: 'Users' },
  { to: ROUTES.ADMIN_DOCTORS, icon: Shield, label: 'Doctor Verification' },
  { to: ROUTES.ADMIN_AUDIT, icon: ClipboardList, label: 'Audit Log' },
];

const BOTTOM_NAV = [
  { to: ROUTES.NOTIFICATIONS, icon: Bell, label: 'Notifications', isNotif: true },
  { to: ROUTES.SETTINGS, icon: Settings, label: 'Settings' },
];

function NavItem({ to, icon: Icon, label, unread = 0 }) {
  return (
    <NavLink to={to} end={to === ROUTES.DASHBOARD}>
      {({ isActive }) => (
        <motion.div
          whileHover={{ x: 3 }}
          whileTap={{ scale: 0.97 }}
          className={clsx(
            'relative flex items-center gap-3 px-3.5 py-2.75 rounded-2xl text-sm font-medium border',
            'transition-all duration-200 cursor-pointer group',
            isActive
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          )}
          style={isActive ? {
            background: 'linear-gradient(135deg, rgba(11,94,215,0.14), rgba(0,212,255,0.06))',
            borderColor: 'rgba(0,212,255,0.22)',
            boxShadow: '0 10px 24px rgba(11,94,215,0.08)',
          } : {
            borderColor: 'transparent',
          }}
          onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'var(--accent-glow)'; }}
          onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
        >
          {isActive && (
            <motion.div
              layoutId="nav-active-bar"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 rounded-full"
              style={{ background: 'linear-gradient(180deg, #0B5ED7, #00D4FF)' }}
            />
          )}
          <Icon size={16} className={clsx(
            'flex-shrink-0 transition-colors',
            isActive
              ? 'text-[var(--accent-cyan)]'
              : 'group-hover:text-[var(--accent-cyan)]'
          )} />
          <span className="flex-1">{label}</span>
          {unread > 0 && (
            <span className="w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg,#0B5ED7,#00D4FF)' }}>
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </motion.div>
      )}
    </NavLink>
  );
}

export default function AppLayout() {
  const { user, logout, isPatient, isAdmin } = useAuth();
  const { unread } = useNotifications();

  let navItems = DOCTOR_NAV;
  if (isPatient) navItems = PATIENT_NAV;
  if (isAdmin) navItems = ADMIN_NAV;

  async function handleLogout() {
    await logout();
    toast.success('Signed out');
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>
      <motion.aside
        initial={{ x: -260 }}
        animate={{ x: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-[284px] flex-shrink-0 flex flex-col border-r relative overflow-hidden"
        style={{
          borderColor: 'var(--border)',
          background: 'linear-gradient(180deg, var(--bg-surface) 0%, var(--bg-surface2) 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-44"
          style={{
            background: 'radial-gradient(circle at 20% 20%, rgba(0,212,255,0.10), transparent 35%), radial-gradient(circle at 80% 0%, rgba(11,94,215,0.14), transparent 35%)',
          }}
        />

        <div className="relative z-10 px-5 py-5 border-b" style={{ borderColor: 'var(--border)' }}>
          <Logo />
        </div>

        <div className="relative z-10 px-4 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="rounded-3xl p-4 border" style={{ background: 'var(--bg-glass)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                style={{ background: 'linear-gradient(135deg, #0B5ED7, #00D4FF)' }}>
                {(user?.fullName ?? user?.role ?? 'U')[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {user?.fullName?.split(' ')[0] ?? 'User'}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize"
                    style={{ background: 'var(--accent-glow)', color: 'var(--accent-cyan)' }}>
                    {user?.role}
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Care hub</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <nav className="relative z-10 flex-1 overflow-y-auto scrollbar-none px-3 py-3 space-y-0.5">
          <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.24em]" style={{ color: 'var(--text-muted)' }}>
            Navigation
          </div>
          {navItems.map((item) => <NavItem key={item.to} {...item} />)}
          <div className="pt-3 mt-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.24em]" style={{ color: 'var(--text-muted)' }}>
              More
            </div>
            {BOTTOM_NAV.map((item) => (
              <NavItem key={item.to} {...item} unread={item.isNotif ? unread : 0} />
            ))}
          </div>
        </nav>

        <div className="relative z-10 px-4 py-4 border-t space-y-3" style={{ borderColor: 'var(--border)' }}>
          <div className="rounded-3xl p-3 border flex items-center justify-between gap-3" style={{ background: 'var(--bg-glass)', borderColor: 'var(--border)' }}>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ color: 'var(--text-muted)' }}>Appearance</p>
              <p className="text-sm mt-1" style={{ color: 'var(--text-primary)' }}>Dark or light</p>
            </div>
            <ThemeToggle />
          </div>

          <motion.button
            whileHover={{ x: 3 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-colors duration-200 border"
            style={{ color: 'var(--text-muted)', background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#F87171'; e.currentTarget.style.borderColor = 'rgba(248,113,113,0.35)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--border)'; }}
          >
            <LogOut size={16} />
            Sign out
          </motion.button>
        </div>
      </motion.aside>

      <main className="flex-1 overflow-y-auto" style={{ background: 'var(--bg-base)' }}>
        <AnimatePresence mode="wait">
          <Outlet />
        </AnimatePresence>
      </main>
    </div>
  );
}
