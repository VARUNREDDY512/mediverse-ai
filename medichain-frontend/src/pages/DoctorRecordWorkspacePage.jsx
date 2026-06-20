import { useEffect, useMemo, useState } from 'react';
import { useParams }                     from 'react-router-dom';
import { motion }                        from 'framer-motion';
import toast                             from 'react-hot-toast';

import { useAuth }                       from '@/context/AuthContext.jsx';
import { createRecordVersion, getMedicalRecord, listRecordVersions } from '@/services/recordService.js';
import { PageTransition, Skeleton }      from '@/components/animations/index.jsx';
import { EmptyState, SectionHeader, Spinner } from '@/components/ui/index.jsx';
import { toastError }                    from '@/utils/errorHandler.js';

function VersionItem({ version }) {
  return (
    <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface2)' }}>
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
          v{version.version_number} · {version.visit_type?.replace('_', ' ') ?? 'visit'}
        </p>
        <p className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
          {new Date(version.created_at).toLocaleString('en-IN')}
        </p>
      </div>
      <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
        {version.data?.diagnosis ?? 'No diagnosis'}
      </p>
      {version.chief_complaint && (
        <p className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>
          Complaint: {version.chief_complaint}
        </p>
      )}
    </div>
  );
}

export default function DoctorRecordWorkspacePage() {
  const { patientId } = useParams();
  const { user }      = useAuth();

  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [record, setRecord]     = useState(null);
  const [versions, setVersions] = useState([]);
  const [form, setForm] = useState({
    visitType: 'follow_up',
    chiefComplaint: '',
    diagnosis: '',
    symptoms: '',
    notes: '',
  });

  useEffect(() => {
    async function load() {
      try {
        const [recordData, versionsRes] = await Promise.all([
          getMedicalRecord(patientId),
          listRecordVersions(patientId, { limit: 20 }),
        ]);
        setRecord(recordData);
        setVersions(versionsRes.data ?? []);
      } catch (err) {
        toastError(err, 'Unable to load patient record');
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [patientId]);

  const expectedVersion = useMemo(() => {
    const maxLoaded = versions.reduce((max, row) => Math.max(max, row.version_number ?? 0), 0);
    return Math.max(maxLoaded, record?.version_count ?? 0);
  }, [record?.version_count, versions]);

  async function submitVersion(e) {
    e.preventDefault();
    if (!form.diagnosis.trim()) {
      toast.error('Diagnosis is required');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        expectedVersion,
        visitType: form.visitType,
        chiefComplaint: form.chiefComplaint.trim() || undefined,
        isDraft: false,
        data: {
          diagnosis: form.diagnosis.trim(),
          symptoms: form.symptoms
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          medications: [],
          notes: form.notes.trim() || undefined,
        },
      };

      const created = await createRecordVersion(patientId, payload);
      setVersions((prev) => [created, ...prev]);
      setRecord((prev) => ({ ...prev, version_count: (prev?.version_count ?? 0) + 1 }));
      setForm((prev) => ({ ...prev, diagnosis: '', symptoms: '', notes: '', chiefComplaint: '' }));
      toast.success('Treatment version created');
    } catch (err) {
      toastError(err, 'Failed to create treatment version');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <PageTransition className="page-section max-w-4xl">
        <Skeleton className="h-8 w-72 rounded-xl mb-6" />
        <Skeleton className="h-56 rounded-2xl mb-6" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      </PageTransition>
    );
  }

  if (!record) {
    return (
      <PageTransition className="page-section max-w-3xl">
        <EmptyState title="Record unavailable" description="Access may have expired or is not approved yet." />
      </PageTransition>
    );
  }

  return (
    <PageTransition className="page-section max-w-4xl">
      <SectionHeader
        title="Doctor Record Workspace"
        subtitle={`Patient: ${patientId} · Current version: ${expectedVersion}`}
      />

      <motion.form
        onSubmit={submitVersion}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-6 mb-6"
      >
        <p className="font-display font-semibold text-lg mb-4" style={{ color: 'var(--text-primary)' }}>
          Add treatment update
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Visit type
            </label>
            <select
              className="form-input"
              value={form.visitType}
              onChange={(e) => setForm((prev) => ({ ...prev, visitType: e.target.value }))}
            >
              <option value="initial">Initial</option>
              <option value="follow_up">Follow up</option>
              <option value="emergency">Emergency</option>
              <option value="teleconsult">Teleconsult</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Chief complaint
            </label>
            <input
              className="form-input"
              value={form.chiefComplaint}
              onChange={(e) => setForm((prev) => ({ ...prev, chiefComplaint: e.target.value }))}
              placeholder="Patient's primary complaint"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Diagnosis
            </label>
            <input
              className="form-input"
              value={form.diagnosis}
              onChange={(e) => setForm((prev) => ({ ...prev, diagnosis: e.target.value }))}
              placeholder="Clinical diagnosis"
              required
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Symptoms (comma separated)
            </label>
            <input
              className="form-input"
              value={form.symptoms}
              onChange={(e) => setForm((prev) => ({ ...prev, symptoms: e.target.value }))}
              placeholder="fever, cough, headache"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Notes
            </label>
            <textarea
              className="form-input resize-none"
              rows={4}
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Treatment notes"
            />
          </div>
        </div>
        <button className="btn-primary mt-5" disabled={saving}>
          {saving ? <Spinner size={15} color="white" /> : 'Save Version'}
        </button>
      </motion.form>

      <div className="glass-card p-6">
        <p className="font-display font-semibold text-lg mb-4" style={{ color: 'var(--text-primary)' }}>
          Recent versions
        </p>
        {versions.length === 0 ? (
          <EmptyState title="No versions yet" description="Create the first treatment version for this patient." />
        ) : (
          <div className="space-y-3">
            {versions.map((version) => <VersionItem key={version.id} version={version} />)}
          </div>
        )}
      </div>
    </PageTransition>
  );
}
