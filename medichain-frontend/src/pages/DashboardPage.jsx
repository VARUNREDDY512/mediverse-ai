import { useEffect, useState, useCallback } from 'react';
import { Link }                             from 'react-router-dom';
import { motion }                           from 'framer-motion';
import { useAuth }                          from '@/context/AuthContext.jsx';
import { useApi }                           from '@/hooks/useApi.js';
import { listAppointments }                 from '@/services/appointmentService.js';
import { getUnreadCount }                   from '@/services/notificationService.js';
import { getMedicalRecord }                 from '@/services/recordService.js';
import { toastError }                       from '@/utils/errorHandler.js';
import { ROUTES, ROLES }                    from '@/utils/constants.js';
import { PageTransition, StaggerList, StaggerItem, Skeleton } from '@/components/animations/index.jsx';
import { StatCard, SectionHeader, StatusBadge, EmptyState } from '@/components/ui/index.jsx';
import { Calendar, Bell, FileText, Upload, Users, Clock, GitBranch, ShieldCheck } from 'lucide-react';
import { format, isToday, isTomorrow }      from 'date-fns';

function AppointmentRow({ appt }) {
  const date = new Date(appt.scheduled_at);
  const when = isToday(date) ? 'Today' : isTomorrow(date) ? 'Tomorrow' : format(date, 'MMM d');
  return (
    <motion.div whileHover={{ x: 4 }}
      className="flex items-center justify-between py-3 border-b last:border-0"
      style={{ borderColor: 'var(--border)' }}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background:'rgba(11,94,215,0.12)', border:'1px solid rgba(11,94,215,0.2)' }}>
          <Clock size={15} style={{ color:'#60A5FA' }} />
        </div>
        <div>
          <p className="text-sm font-medium" style={{ color:'var(--text-primary)' }}>
            {appt.appointment_type === 'teleconsult' ? '💻 Teleconsult' : '🏥 In-person visit'}
          </p>
          <p className="text-xs mt-0.5" style={{ color:'var(--text-muted)' }}>
            {when} · {format(date, 'h:mm a')}
          </p>
        </div>
      </div>
      <StatusBadge status={appt.status} />
    </motion.div>
  );
}

export default function DashboardPage() {
  const { user, isPatient } = useAuth();

  // Fetch upcoming appointments
  const { data: apptRes, loading: apptLoading } = useApi(
    () => listAppointments({ status: 'confirmed', limit: 5 }),
    [user?.id]
  );

  // Fetch unread notification count
  const { data: notifCount, loading: notifLoading } = useApi(
    () => getUnreadCount(),
    [user?.id]
  );

  const appts  = apptRes?.data ?? [];
  const unread = notifCount ?? 0;

  const hour     = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.fullName?.split(' ')[0] ?? 'there';

  return (
    <PageTransition className="page-section">
      {/* Header */}
      <div className="mb-8">
        <p className="text-sm font-mono mb-1" style={{ color:'var(--accent-cyan)' }}>
          {greeting} · {format(new Date(), 'EEEE, MMMM d yyyy')}
        </p>
        <h1 className="font-display font-bold text-3xl" style={{ color:'var(--text-primary)' }}>
          {greeting}, {firstName} 👋
        </h1>
      </div>

      {/* Stat cards */}
      <StaggerList className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StaggerItem>
          <StatCard icon={Calendar} label="Upcoming appointments"
            value={apptLoading ? '—' : appts.length} color="blue"
            onClick={() => window.location.href = ROUTES.APPOINTMENTS} />
        </StaggerItem>
        <StaggerItem>
          <StatCard icon={Bell} label="Unread notifications"
            value={notifLoading ? '—' : unread} color="amber"
            onClick={() => window.location.href = ROUTES.NOTIFICATIONS} />
        </StaggerItem>
        {isPatient && (
          <>
            <StaggerItem>
              <StatCard icon={FileText} label="Medical records" value="1" color="cyan"
                onClick={() => window.location.href = ROUTES.RECORDS} />
            </StaggerItem>
            <StaggerItem>
              <StatCard icon={Upload} label="Upload prescription" value="+" color="green"
                onClick={() => window.location.href = ROUTES.UPLOAD} />
            </StaggerItem>
          </>
        )}
      </StaggerList>

      {/* Body grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Appointments */}
        <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.3 }}
          className="lg:col-span-2 glass-card p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display font-semibold text-lg" style={{ color:'var(--text-primary)' }}>
              Upcoming appointments
            </h2>
            <Link to={ROUTES.APPOINTMENTS}
              className="text-xs font-semibold hover:underline" style={{ color:'var(--accent-cyan)' }}>
              View all →
            </Link>
          </div>

          {apptLoading ? (
            <div className="space-y-3">
              {[1,2,3].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
            </div>
          ) : appts.length === 0 ? (
            <EmptyState
              icon={<Calendar size={22} style={{ color:'var(--accent-blue)' }} />}
              title="No upcoming appointments"
              action={
                <Link to={ROUTES.DOCTORS}>
                  <button className="btn-secondary text-sm">Find a doctor</button>
                </Link>
              }
            />
          ) : (
            appts.map((a) => <AppointmentRow key={a.id} appt={a} />)
          )}
        </motion.div>

        {/* Quick actions */}
        <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.38 }}
          className="glass-card p-6">
          <h2 className="font-display font-semibold text-lg mb-5" style={{ color:'var(--text-primary)' }}>
            Quick actions
          </h2>
          <div className="space-y-1.5">
            {[
              { to: ROUTES.DOCTORS,      label:'Find a doctor',       Icon: Users        },
              { to: ROUTES.TIMELINE,     label:'View timeline',       Icon: GitBranch    },
              { to: ROUTES.UPLOAD,       label:'Upload prescription', Icon: Upload       },
              { to: ROUTES.ACCESS,       label:'Manage access',       Icon: ShieldCheck  },
            ].filter((item) => isPatient || [ROUTES.DOCTORS, ROUTES.APPOINTMENTS].includes(item.to))
             .map(({ to, label, Icon }) => (
              <Link key={to} to={to}>
                <motion.div whileHover={{ x:4 }}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer group transition-colors"
                  style={{ color:'var(--text-secondary)' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--accent-glow)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}>
                  <Icon size={16} style={{ color:'var(--accent-blue)' }} />
                  <span className="text-sm font-medium">{label}</span>
                  <span className="ml-auto text-xs" style={{ color:'var(--text-muted)' }}>→</span>
                </motion.div>
              </Link>
            ))}
          </div>
        </motion.div>
      </div>
    </PageTransition>
  );
}
