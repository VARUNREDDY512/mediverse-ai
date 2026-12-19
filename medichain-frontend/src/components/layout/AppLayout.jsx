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
  ClipboardList, Shield, Sparkles,
} from 'lucide-react';

const PATIENT_NAV = [
  { to: ROUTES.DASHBOARD, icon: LayoutDashboard, label: 'Dashboard' },
  { to: ROUTES.DOCTORS, icon: Users, label: 'Doctors' },
  { to: ROUTES.APPOINTMENTS, icon: Calendar, label: 'Appointments' },
  { to: ROUTES.RECORDS, icon: FileText, label: 'Records' },
  { to: ROUTES.TIMELINE, icon: GitBranch, label: 'Timeline' },
  { to: ROUTES.ACCESS, icon: ShieldCheck, label: 'Access Control' },
  { to: ROUTES.UPLOAD, icon: Upload, label: 'Upload Rx' },
  { to: ROUTES.AI_TOOLS, icon: Sparkles, label: 'AI Tools' },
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
            'relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
            'transition-all duration-200 cursor-pointer group',
            isActive
              ? 'text-white border'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          )}
          style={isActive ? {
            background: 'linear-gradient(135deg, rgba(11,94,215,0.2), rgba(0,212,255,0.1))',
            borderColor: 'rgba(0,212,255,0.2)',
          } : undefined}
          onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'var(--accent-glow)'; }}
          onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
        >
          {isActive && (
            <motion.div
              layoutId="nav-active-bar"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-full"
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
      {/* Sidebar */}
      <motion.aside
        initial={{ x: -260 }}
        animate={{ x: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-[240px] flex-shrink-0 flex flex-col border-r"
        style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
      >
        {/* Logo */}
        <div className="px-5 py-5 border-b" style={{ borderColor: 'var(--border)' }}>
          <Logo />
        </div>

        {/* User pill */}
        <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl"
            style={{ background: 'var(--bg-surface2)' }}>
            <div className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #0B5ED7, #00D4FF)' }}>
              {(user?.fullName ?? user?.role ?? 'U')[0].toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                {user?.fullName?.split(' ')[0] ?? 'User'}
              </p>
              <p className="text-[11px] capitalize" style={{ color: 'var(--accent-cyan)' }}>
                {user?.role}
              </p>
            </div>
          </div>
        </div>

        {/* Main nav */}
        <nav className="flex-1 overflow-y-auto scrollbar-none px-3 py-3 space-y-0.5">
          {navItems.map((item) => <NavItem key={item.to} {...item} />)}
          <div className="pt-2 mt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            {BOTTOM_NAV.map((item) => (
              <NavItem key={item.to} {...item} unread={item.isNotif ? unread : 0} />
            ))}
          </div>
        </nav>

        {/* Footer */}
        <div className="px-4 py-4 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between px-3 py-2 rounded-xl"
            style={{ background: 'var(--bg-surface2)' }}>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Appearance</span>
            <ThemeToggle />
          </div>
          <motion.button
            whileHover={{ x: 3 }} whileTap={{ scale: 0.97 }}
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-200"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#F87171'}
            onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
          >
            <LogOut size={16} />
            Sign out
          </motion.button>
        </div>
      </motion.aside>

      {/* Page content */}
      <main className="flex-1 overflow-y-auto" style={{ background: 'var(--bg-base)' }}>
        <AnimatePresence mode="wait">
          <Outlet />
        </AnimatePresence>
      </main>
    </div>
  );
}
