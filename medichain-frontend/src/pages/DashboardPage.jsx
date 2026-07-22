import { Link }                             from 'react-router-dom';
import { motion }                           from 'framer-motion';
import { useAuth }                          from '@/context/AuthContext.jsx';
import { useApi }                           from '@/hooks/useApi.js';
import { listAppointments }                 from '@/services/appointmentService.js';
import { getUnreadCount }                   from '@/services/notificationService.js';
import { getMedicalRecord }                 from '@/services/recordService.js';
import { ROUTES }                           from '@/utils/constants.js';
import { PageTransition, StaggerList, StaggerItem, Skeleton } from '@/components/animations/index.jsx';
import { StatusBadge, EmptyState } from '@/components/ui/index.jsx';
import { Calendar, Bell, FileText, Upload, Users, Clock, GitBranch, ShieldCheck, ArrowRight, Sparkles, HeartPulse } from 'lucide-react';
import { format, isToday, isTomorrow }      from 'date-fns';

function friendlyAppointmentTitle(appt) {
  return appt.appointment_type === 'teleconsult' ? 'Teleconsult' : 'In-person visit';
}

function friendlyAppointmentWhen(appt) {
  const date = new Date(appt.scheduled_at);
  return isToday(date) ? 'Today' : isTomorrow(date) ? 'Tomorrow' : format(date, 'EEE, MMM d');
}

function AppointmentRow({ appt }) {
  const date = new Date(appt.scheduled_at);
  const when = friendlyAppointmentWhen(appt);
  return (
    <motion.div whileHover={{ x: 4 }}
      className="flex items-center justify-between gap-4 rounded-2xl border px-4 py-4 transition-colors"
      style={{ borderColor: 'var(--border)', background: 'var(--bg-surface2)' }}>
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
          style={{ background:'rgba(11,94,215,0.12)', border:'1px solid rgba(11,94,215,0.2)' }}>
          <Calendar size={16} style={{ color:'#60A5FA' }} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color:'var(--text-primary)' }}>
            {friendlyAppointmentTitle(appt)}
          </p>
          <p className="text-xs mt-1" style={{ color:'var(--text-muted)' }}>
            {when} · {format(date, 'h:mm a')}
          </p>
        </div>
      </div>
      <StatusBadge status={appt.status} />
    </motion.div>
  );
}

function MetricCard({ label, value, icon: Icon, tone = 'blue' }) {
  const tones = {
    blue:  { bg: 'rgba(11,94,215,0.12)',  border: 'rgba(11,94,215,0.22)',  text: '#60A5FA' },
    cyan:  { bg: 'rgba(0,212,255,0.10)',  border: 'rgba(0,212,255,0.22)',  text: '#00D4FF' },
    green: { bg: 'rgba(16,185,129,0.10)', border: 'rgba(16,185,129,0.20)', text: '#34D399' },
    amber: { bg: 'rgba(245,158,11,0.10)', border: 'rgba(245,158,11,0.20)', text: '#FCD34D' },
  };
  const c = tones[tone] ?? tones.blue;

  return (
    <div className="rounded-2xl border p-4" style={{ background: 'var(--bg-surface)', borderColor: c.border }}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ color: 'var(--text-muted)' }}>
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {value}
          </p>
        </div>
        {Icon && (
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: c.bg, border: `1px solid ${c.border}` }}>
            <Icon size={18} style={{ color: c.text }} />
          </div>
        )}
      </div>
    </div>
  );
}

function ActionLink({ to, icon: Icon, label, description }) {
  return (
    <Link to={to} className="block">
      <motion.div
        whileHover={{ x: 4 }}
        whileTap={{ scale: 0.98 }}
        className="flex items-center gap-4 rounded-2xl border px-4 py-3 transition-colors"
        style={{ background: 'var(--bg-surface2)', borderColor: 'var(--border)' }}
      >
        <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(11,94,215,0.10)', border: '1px solid rgba(11,94,215,0.18)' }}>
          <Icon size={16} style={{ color: 'var(--accent-cyan)' }} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{label}</p>
          <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>{description}</p>
        </div>
        <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
      </motion.div>
    </Link>
  );
}

export default function DashboardPage() {
  const { user, isPatient, isDoctor, isAdmin } = useAuth();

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

  const { data: record, loading: recordLoading } = useApi(
    () => (isPatient && user?.id ? getMedicalRecord(user.id) : Promise.resolve(null)),
    [user?.id, isPatient]
  );

  const appts  = apptRes?.data ?? [];
  const unread = notifCount ?? 0;
  const nextAppt = appts[0] ?? null;

  const hour     = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.fullName?.split(' ')[0] ?? 'there';
  const roleLabel = user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'Member';

  const primaryAction = isPatient ? ROUTES.DOCTORS : ROUTES.APPOINTMENTS;
  const secondaryAction = isPatient ? ROUTES.RECORDS : ROUTES.TIMELINE;

  const quickActions = isAdmin ? [
    { to: ROUTES.ADMIN_USERS, label: 'Manage users', description: 'Review patient and staff accounts', icon: Users },
    { to: ROUTES.ADMIN_DOCTORS, label: 'Verify doctors', description: 'Approve onboarding profiles', icon: ShieldCheck },
    { to: ROUTES.ADMIN_AUDIT, label: 'View audit log', description: 'Track sensitive activity', icon: GitBranch },
  ] : isDoctor ? [
    { to: ROUTES.APPOINTMENTS, label: 'Today’s appointments', description: 'See the day at a glance', icon: Calendar },
    { to: ROUTES.ACCESS, label: 'Access requests', description: 'Review permissions', icon: ShieldCheck },
    { to: ROUTES.NOTIFICATIONS, label: 'Notifications', description: 'Stay on top of updates', icon: Bell },
  ] : [
    { to: ROUTES.DOCTORS, label: 'Find a doctor', description: 'Start a new consultation', icon: Users },
    { to: ROUTES.TIMELINE, label: 'View timeline', description: 'Track your care history', icon: GitBranch },
    { to: ROUTES.UPLOAD, label: 'Upload prescription', description: 'Add a new prescription scan', icon: Upload },
    { to: ROUTES.ACCESS, label: 'Manage access', description: 'Control who can view records', icon: ShieldCheck },
  ];

  const metricCards = isPatient ? [
    { label: 'Upcoming appointments', value: apptLoading ? '—' : appts.length, icon: Calendar, tone: 'blue' },
    { label: 'Unread notifications', value: notifLoading ? '—' : unread, icon: Bell, tone: 'amber' },
    { label: 'Medical records', value: recordLoading ? '—' : (record?.version_count ?? 0), icon: FileText, tone: 'cyan' },
    { label: 'Conditions', value: recordLoading ? '—' : (record?.chronic_conditions?.length ?? 0), icon: HeartPulse, tone: 'green' },
  ] : [
    { label: 'Upcoming appointments', value: apptLoading ? '—' : appts.length, icon: Calendar, tone: 'blue' },
    { label: 'Unread notifications', value: notifLoading ? '—' : unread, icon: Bell, tone: 'amber' },
    { label: 'Role', value: roleLabel, icon: Sparkles, tone: 'cyan' },
    { label: 'Priority tasks', value: quickActions.length, icon: GitBranch, tone: 'green' },
  ];

  return (
    <PageTransition className="page-section">
      <div className="space-y-6">
        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.55fr)]">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="glass-card relative overflow-hidden p-6 md:p-8"
          >
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: 'radial-gradient(circle at 18% 18%, rgba(0,212,255,0.15), transparent 28%), radial-gradient(circle at 85% 12%, rgba(11,94,215,0.18), transparent 30%), linear-gradient(135deg, var(--bg-surface), var(--bg-surface2))',
              }}
            />

            <div className="relative z-10">
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.24em]" style={{ color: 'var(--accent-cyan)' }}>
                <span>{greeting}</span>
                <span className="opacity-60">•</span>
                <span>{format(new Date(), 'EEEE, MMMM d yyyy')}</span>
              </div>

              <div className="mt-3 flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold shadow-lg" style={{ background: 'linear-gradient(135deg, #0B5ED7, #00D4FF)' }}>
                  {(user?.fullName ?? user?.role ?? 'U')[0].toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>Welcome back</p>
                  <h1 className="font-display font-bold text-3xl md:text-4xl" style={{ color: 'var(--text-primary)' }}>
                    Hi, {firstName} 👋
                  </h1>
                </div>
              </div>

              <p className="mt-4 max-w-2xl text-sm md:text-base leading-7" style={{ color: 'var(--text-secondary)' }}>
                {isPatient
                  ? 'Your care is organized in one place. Review appointments, track your records, and take the next step without digging through menus.'
                  : 'Your workspace is ready. Review appointments, monitor updates, and jump into the most important tasks first.'}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link to={primaryAction} className="btn-primary text-sm">
                  {isPatient ? 'Find a doctor' : 'View appointments'}
                </Link>
                <Link to={secondaryAction} className="btn-secondary text-sm">
                  {isPatient ? 'View records' : 'Open timeline'}
                </Link>
              </div>

              <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {metricCards.map((card) => (
                  <MetricCard key={card.label} {...card} />
                ))}
              </div>
            </div>
          </motion.div>

          <motion.aside
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className="glass-card p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em]" style={{ color: 'var(--text-muted)' }}>
                  Care snapshot
                </p>
                <h2 className="mt-2 font-display font-semibold text-xl" style={{ color: 'var(--text-primary)' }}>
                  Next up
                </h2>
              </div>
              <span className="badge badge-cyan">{roleLabel}</span>
            </div>

            <div className="mt-5 rounded-3xl border p-5" style={{ background: 'var(--bg-surface2)', borderColor: 'var(--border)' }}>
              {nextAppt ? (
                <>
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(0,212,255,0.10)', border: '1px solid rgba(0,212,255,0.18)' }}>
                      <Clock size={18} style={{ color: 'var(--accent-cyan)' }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {friendlyAppointmentTitle(nextAppt)}
                      </p>
                      <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                        {friendlyAppointmentWhen(nextAppt)} · {format(new Date(nextAppt.scheduled_at), 'h:mm a')}
                      </p>
                    </div>
                    <StatusBadge status={nextAppt.status} />
                  </div>

                  <div className="mt-4 rounded-2xl p-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: 'var(--text-muted)' }}>Appointment type</p>
                    <p className="mt-2 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                      {nextAppt.appointment_type === 'teleconsult' ? 'Video visit' : 'In-person visit'}
                    </p>
                    <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                      Keep this dashboard open so you can jump to the appointment details quickly.
                    </p>
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={<Calendar size={22} style={{ color: 'var(--accent-blue)' }} />}
                  title="No upcoming appointments"
                  description="Book a visit when you need one. Your next appointment will appear here with a clear date and time."
                  action={<Link to={ROUTES.DOCTORS} className="btn-secondary text-sm">Find a doctor</Link>}
                />
              )}
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <MetricCard label="Unread notifications" value={notifLoading ? '—' : unread} icon={Bell} tone="amber" />
              <MetricCard label="Appointments" value={apptLoading ? '—' : appts.length} icon={Calendar} tone="blue" />
            </div>
          </motion.aside>
        </section>

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
            className="glass-card p-6"
          >
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display font-semibold text-xl" style={{ color: 'var(--text-primary)' }}>
                  Upcoming appointments
                </h2>
                <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                  A simple view of what is coming next.
                </p>
              </div>
              <Link to={ROUTES.APPOINTMENTS} className="text-sm font-semibold hover:underline" style={{ color: 'var(--accent-cyan)' }}>
                View all →
              </Link>
            </div>

            {apptLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
              </div>
            ) : appts.length === 0 ? (
              <EmptyState
                icon={<Calendar size={22} style={{ color: 'var(--accent-blue)' }} />}
                title="No upcoming appointments"
                description="When you schedule a visit, it will show here with the date, time, and status."
                action={<Link to={ROUTES.DOCTORS} className="btn-secondary text-sm">Find a doctor</Link>}
              />
            ) : (
              <StaggerList className="space-y-3">
                {appts.map((a) => (
                  <StaggerItem key={a.id}>
                    <AppointmentRow appt={a} />
                  </StaggerItem>
                ))}
              </StaggerList>
            )}
          </motion.div>

          <div className="space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.14 }}
              className="glass-card p-6"
            >
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <h2 className="font-display font-semibold text-xl" style={{ color: 'var(--text-primary)' }}>
                    Quick actions
                  </h2>
                  <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                    Jump into the next most useful task.
                  </p>
                </div>
                <Sparkles size={18} style={{ color: 'var(--accent-cyan)' }} />
              </div>

              <div className="space-y-3">
                {quickActions.map((item) => (
                  <ActionLink key={item.to} {...item} />
                ))}
              </div>
            </motion.div>

            {isPatient && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.18 }}
                className="glass-card p-6"
              >
                <div className="flex items-start justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display font-semibold text-xl" style={{ color: 'var(--text-primary)' }}>
                      Health summary
                    </h2>
                    <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                      A quick look at your record details.
                    </p>
                  </div>
                  <HeartPulse size={18} style={{ color: 'var(--accent-cyan)' }} />
                </div>

                {recordLoading ? (
                  <div className="space-y-3">
                    {[1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}
                  </div>
                ) : record ? (
                  <div className="grid grid-cols-2 gap-3">
                    <MetricCard label="Blood type" value={record.blood_type ?? '—'} icon={FileText} tone="cyan" />
                    <MetricCard label="Allergies" value={record.allergies?.length ?? 0} icon={ShieldCheck} tone="amber" />
                    <MetricCard label="Conditions" value={record.chronic_conditions?.length ?? 0} icon={HeartPulse} tone="green" />
                    <MetricCard label="Visits" value={record.version_count ?? 0} icon={GitBranch} tone="blue" />
                  </div>
                ) : (
                  <EmptyState
                    icon={<FileText size={22} style={{ color: 'var(--accent-blue)' }} />}
                    title="No record summary yet"
                    description="Once your records are available, the important details will appear here in a simple snapshot."
                  />
                )}
              </motion.div>
            )}
          </div>
        </section>
      </div>
    </PageTransition>
  );
}
