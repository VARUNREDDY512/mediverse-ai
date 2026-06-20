import { useMemo, useState } from 'react';
import { motion }            from 'framer-motion';
import toast                 from 'react-hot-toast';
import { BarChart3, ClipboardList, ShieldCheck, Users } from 'lucide-react';

import { useApi, useLazyApi } from '@/hooks/useApi.js';
import { adminApi }           from '@/services/api.js';
import { PageTransition, Skeleton } from '@/components/animations/index.jsx';
import { EmptyState, SectionHeader, Spinner, StatCard, StatusBadge } from '@/components/ui/index.jsx';
import { toastError }         from '@/utils/errorHandler.js';

function Panel({ title, subtitle, children, action }) {
  return (
    <div className="glass-card p-6">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display font-semibold text-lg" style={{ color: 'var(--text-primary)' }}>
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              {subtitle}
            </p>
          )}
        </div>
        {action && <div>{action}</div>}
      </div>
      {children}
    </div>
  );
}

function SmallValue({ label, value }) {
  return (
    <div className="p-4 rounded-xl" style={{ background: 'var(--bg-surface2)' }}>
      <p className="text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
        {label}
      </p>
      <p className="font-display font-bold text-2xl mt-2" style={{ color: 'var(--text-primary)' }}>
        {value}
      </p>
    </div>
  );
}

export function AdminDashboardPage() {
  const { data: stats, loading } = useApi(async () => {
    const res = await adminApi.stats();
    return res.data.data;
  }, []);

  if (loading) {
    return (
      <PageTransition className="page-section">
        <Skeleton className="h-8 w-64 rounded-xl mb-6" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </PageTransition>
    );
  }

  return (
    <PageTransition className="page-section">
      <SectionHeader
        title="Admin Dashboard"
        subtitle="Platform health, activity, and operational status"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={Users} label="Active patients" value={stats?.active_patients ?? 0} color="blue" />
        <StatCard icon={ShieldCheck} label="Active doctors" value={stats?.active_doctors ?? 0} color="cyan" />
        <StatCard icon={ClipboardList} label="Total records" value={stats?.total_records ?? 0} color="green" />
        <StatCard icon={BarChart3} label="Total versions" value={stats?.total_versions ?? 0} color="amber" />
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <SmallValue label="Confirmed appointments" value={stats?.confirmed_appts ?? 0} />
        <SmallValue label="Scanned prescriptions" value={stats?.scanned_rx ?? 0} />
        <SmallValue label="Active grants" value={stats?.active_grants ?? 0} />
      </div>
    </PageTransition>
  );
}

export function AdminUsersPage() {
  const [role, setRole]         = useState('');
  const [status, setStatus]     = useState('all');
  const [page]                  = useState(1);
  const [adminForm, setAdminForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
  });
  const [runStatus, statusState] = useLazyApi(async (userId, isActive) => {
    const res = await adminApi.setUserStatus(userId, { isActive });
    return res.data.data;
  });
  const [runCreateAdmin, createAdminState] = useLazyApi(async (payload) => {
    const res = await adminApi.createAdmin(payload);
    return res.data.data;
  });

  const { data: users, loading, refetch, setData } = useApi(async () => {
    const res = await adminApi.listUsers({
      page,
      role: role || undefined,
      isActive: status === 'all' ? undefined : status === 'active',
    });
    return res.data.data ?? [];
  }, [role, status, page]);

  async function toggleUser(user) {
    try {
      const updated = await runStatus(user.id, !user.is_active);
      setData((current) => (current ?? []).map((row) => (
        row.id === user.id ? { ...row, ...updated } : row
      )));
      toast.success(`User ${updated.is_active ? 'reactivated' : 'deactivated'}`);
    } catch (err) {
      toastError(err, 'Failed to update user status');
    }
  }

  async function createAdmin(e) {
    e.preventDefault();
    try {
      await runCreateAdmin({
        fullName: adminForm.fullName.trim(),
        email: adminForm.email.trim(),
        phone: adminForm.phone.trim() || undefined,
        password: adminForm.password,
      });
      toast.success('Admin account created');
      setAdminForm({ fullName: '', email: '', phone: '', password: '' });
      refetch();
    } catch (err) {
      toastError(err, 'Failed to create admin account');
    }
  }

  return (
    <PageTransition className="page-section">
      <SectionHeader title="User Management" subtitle="Filter, review, and control platform access" />

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <select className="form-input sm:w-48" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          <option value="patient">Patients</option>
          <option value="doctor">Doctors</option>
          <option value="admin">Admins</option>
        </select>
        <select className="form-input sm:w-48" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <button className="btn-secondary sm:w-auto" onClick={() => refetch()}>
          Refresh
        </button>
      </div>

      <Panel title="Create Admin (Dev/Test)" subtitle="Disabled in production by backend guard">
        <form onSubmit={createAdmin} className="grid md:grid-cols-2 gap-3">
          <input
            className="form-input"
            placeholder="Full name"
            value={adminForm.fullName}
            onChange={(e) => setAdminForm((prev) => ({ ...prev, fullName: e.target.value }))}
            required
          />
          <input
            className="form-input"
            placeholder="Email"
            type="email"
            value={adminForm.email}
            onChange={(e) => setAdminForm((prev) => ({ ...prev, email: e.target.value }))}
            required
          />
          <input
            className="form-input"
            placeholder="Phone (optional)"
            value={adminForm.phone}
            onChange={(e) => setAdminForm((prev) => ({ ...prev, phone: e.target.value }))}
          />
          <input
            className="form-input"
            placeholder="Password"
            type="password"
            minLength={10}
            value={adminForm.password}
            onChange={(e) => setAdminForm((prev) => ({ ...prev, password: e.target.value }))}
            required
          />
          <div className="md:col-span-2">
            <button className="btn-primary text-sm" disabled={createAdminState.loading}>
              {createAdminState.loading ? <Spinner size={14} color="white" /> : 'Create Admin'}
            </button>
          </div>
        </form>
      </Panel>

      <Panel title="Users" subtitle={`${users?.length ?? 0} loaded`}>
        {loading ? (
          <div className="space-y-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
        ) : !users?.length ? (
          <EmptyState icon={<Users size={22} style={{ color: 'var(--accent-blue)' }} />} title="No users found" />
        ) : (
          <div className="space-y-3">
            {users.map((user) => (
              <motion.div
                key={user.id}
                whileHover={{ y: -2 }}
                className="rounded-2xl p-4 border"
                style={{ background: 'var(--bg-surface2)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{user.fullName}</p>
                    <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{user.email}</p>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <span className="badge badge-blue capitalize">{user.role}</span>
                      <StatusBadge status={user.is_active ? 'approved' : 'revoked'} label={user.is_active ? 'active' : 'inactive'} />
                      {user.role === 'doctor' && (
                        <StatusBadge
                          status={user.license_verified ? 'approved' : 'pending'}
                          label={user.license_verified ? 'verified doctor' : 'unverified doctor'}
                        />
                      )}
                    </div>
                  </div>
                  <button
                    className="btn-ghost text-sm"
                    style={{ color: user.is_active ? '#F87171' : 'var(--accent-cyan)' }}
                    disabled={statusState.loading}
                    onClick={() => toggleUser(user)}
                  >
                    {statusState.loading ? <Spinner size={14} color="currentColor" /> : user.is_active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </Panel>
    </PageTransition>
  );
}

export function AdminDoctorVerificationPage() {
  const [runVerify, verifyState] = useLazyApi(async (doctorId) => {
    const res = await adminApi.verifyDoctor(doctorId);
    return res.data.data;
  });

  const { data: doctors, loading, setData, refetch } = useApi(async () => {
    const res = await adminApi.listUsers({ role: 'doctor', page: 1, limit: 100 });
    return (res.data.data ?? []).filter((user) => !user.license_verified);
  }, []);

  async function verify(doctorId) {
    try {
      await runVerify(doctorId);
      setData((current) => (current ?? []).filter((doctor) => doctor.id !== doctorId));
      toast.success('Doctor verified successfully');
    } catch (err) {
      toastError(err, 'Failed to verify doctor');
    }
  }

  return (
    <PageTransition className="page-section">
      <SectionHeader
        title="Doctor Verification"
        subtitle="Review and verify doctors before they become bookable"
        action={<button className="btn-secondary text-sm" onClick={() => refetch()}>Refresh</button>}
      />

      <Panel title="Pending verification" subtitle="Doctors waiting for approval">
        {loading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
        ) : !doctors?.length ? (
          <EmptyState icon={<ShieldCheck size={22} style={{ color: 'var(--accent-blue)' }} />} title="No pending doctor verifications" />
        ) : (
          <div className="space-y-3">
            {doctors.map((doctor) => (
              <div key={doctor.id} className="rounded-2xl p-4 border" style={{ background: 'var(--bg-surface2)', borderColor: 'var(--border)' }}>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{doctor.fullName}</p>
                    <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{doctor.email}</p>
                    <p className="text-sm mt-2" style={{ color: 'var(--accent-cyan)' }}>{doctor.specialization ?? 'Specialization not provided'}</p>
                  </div>
                  <button className="btn-primary text-sm" disabled={verifyState.loading} onClick={() => verify(doctor.id)}>
                    {verifyState.loading ? <Spinner size={14} color="white" /> : 'Verify doctor'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </PageTransition>
  );
}

export function AdminAuditLogPage() {
  const [action, setAction]         = useState('');
  const [targetType, setTargetType] = useState('');

  const { data: rows, loading, refetch } = useApi(async () => {
    const res = await adminApi.auditLog({
      page: 1,
      action: action || undefined,
      targetType: targetType || undefined,
    });
    return res.data.data ?? [];
  }, [action, targetType]);

  const grouped = useMemo(() => rows ?? [], [rows]);

  return (
    <PageTransition className="page-section">
      <SectionHeader title="Audit Log" subtitle="Operational trace for sensitive actions" />

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <input
          className="form-input sm:w-56"
          placeholder="Filter by action"
          value={action}
          onChange={(e) => setAction(e.target.value)}
        />
        <input
          className="form-input sm:w-56"
          placeholder="Filter by target type"
          value={targetType}
          onChange={(e) => setTargetType(e.target.value)}
        />
        <button className="btn-secondary sm:w-auto" onClick={() => refetch()}>
          Refresh
        </button>
      </div>

      <Panel title="Recent events" subtitle={`${grouped.length} entries loaded`}>
        {loading ? (
          <div className="space-y-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
        ) : !grouped.length ? (
          <EmptyState icon={<ClipboardList size={22} style={{ color: 'var(--accent-blue)' }} />} title="No audit entries found" />
        ) : (
          <div className="space-y-3">
            {grouped.map((row) => (
              <div key={row.id} className="rounded-2xl p-4 border" style={{ background: 'var(--bg-surface2)', borderColor: 'var(--border)' }}>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="font-semibold capitalize" style={{ color: 'var(--text-primary)' }}>
                      {row.action?.replace(/_/g, ' ')}
                    </p>
                    <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                      Target: {row.target_type ?? 'unknown'} {row.target_id ? `· ${row.target_id}` : ''}
                    </p>
                    <p className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>
                      Actor: {row.actor_id ?? 'system'}
                    </p>
                  </div>
                  <p className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                    {new Date(row.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </PageTransition>
  );
}
