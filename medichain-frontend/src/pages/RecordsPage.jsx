import { useEffect, useState }     from 'react';
import { Link }                     from 'react-router-dom';
import { motion, AnimatePresence }  from 'framer-motion';
import { getMedicalRecord, listRecordVersions } from '@/services/recordService.js';
import { useAuth }                  from '@/context/AuthContext.jsx';
import { PageTransition, StaggerList, StaggerItem, Skeleton } from '@/components/animations';
import { SectionHeader, StatusBadge, EmptyState } from '@/components/ui';
import { ChevronDown, ChevronRight, Pill, Heart, FileText, GitBranch } from 'lucide-react';
import { format }                   from 'date-fns';

const VISIT_ICON = { initial:'🌱', follow_up:'↩', emergency:'🚨', teleconsult:'💻', review:'🔍' };

function MetaBadge({ label, value, accent }) {
  return (
    <div className="text-center">
      <p className="font-display font-bold text-lg" style={{ color: accent ?? 'var(--accent-cyan)' }}>{value}</p>
      <p className="text-[11px] uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>{label}</p>
    </div>
  );
}

function VersionCard({ version }) {
  const [open, setOpen] = useState(false);
  const meds    = version.data?.medications ?? [];
  const vitals  = version.data?.vitals ?? {};
  const symptoms= version.data?.symptoms ?? [];

  return (
    <motion.div layout className="glass-card overflow-hidden">
      {/* Header row — always visible */}
      <motion.div
        onClick={() => setOpen((o) => !o)}
        whileHover={{ backgroundColor:'var(--accent-glow)' }}
        className="flex items-start justify-between gap-4 p-5 cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <span className="text-xl">{VISIT_ICON[version.visit_type] ?? '◎'}</span>
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-xs font-mono" style={{ color:'var(--text-muted)' }}>v{version.version_number}</span>
              <span className="badge badge-blue capitalize text-[10px]">{version.visit_type?.replace('_',' ')}</span>
            </div>
            <p className="font-semibold text-sm" style={{ color:'var(--text-primary)' }}>
              {version.data?.diagnosis ?? 'No diagnosis recorded'}
            </p>
            {version.chief_complaint && (
              <p className="text-xs mt-0.5" style={{ color:'var(--text-muted)' }}>{version.chief_complaint}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="text-right">
            <p className="text-xs font-mono" style={{ color:'var(--text-muted)' }}>
              {format(new Date(version.created_at), 'MMM d, yyyy')}
            </p>
          </div>
          <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration:0.2 }}>
            <ChevronDown size={16} style={{ color:'var(--text-muted)' }} />
          </motion.div>
        </div>
      </motion.div>

      {/* Expandable body */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height:0, opacity:0 }}
            animate={{ height:'auto', opacity:1 }}
            exit={{ height:0, opacity:0 }}
            transition={{ duration:0.28, ease:[0.22,1,0.36,1] }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 pt-0 space-y-4 border-t" style={{ borderColor:'var(--border)' }}>
              {meds.length > 0 && (
                <div className="pt-4">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color:'var(--text-muted)' }}>
                    <Pill size={11}/> Medications
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {meds.map((m,i) => (
                      <span key={i} className="badge badge-blue text-[11px]">{m.name} {m.dosage} {m.frequency}</span>
                    ))}
                  </div>
                </div>
              )}
              {Object.keys(vitals).length > 0 && (
                <div>
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color:'var(--text-muted)' }}>
                    <Heart size={11}/> Vitals
                  </p>
                  <div className="flex flex-wrap gap-3 text-xs font-mono" style={{ color:'var(--text-secondary)' }}>
                    {vitals.bloodPressure && <span>BP {vitals.bloodPressure}</span>}
                    {vitals.heartRate     && <span>HR {vitals.heartRate} bpm</span>}
                    {vitals.weight        && <span>Wt {vitals.weight} kg</span>}
                    {vitals.oxygenSat     && <span>SpO₂ {vitals.oxygenSat}%</span>}
                  </div>
                </div>
              )}
              {symptoms.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color:'var(--text-muted)' }}>Symptoms</p>
                  <div className="flex flex-wrap gap-1.5">
                    {symptoms.map((s,i) => (
                      <span key={i} className="px-2 py-0.5 rounded-md text-xs capitalize"
                        style={{ background:'var(--bg-surface2)', color:'var(--text-secondary)', border:'1px solid var(--border)' }}>{s}</span>
                    ))}
                  </div>
                </div>
              )}
              {version.data?.notes && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color:'var(--text-muted)' }}>Notes</p>
                  <p className="text-sm leading-relaxed" style={{ color:'var(--text-secondary)' }}>{version.data.notes}</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function RecordsPage() {
  const { user }              = useAuth();
  const [record, setRecord]   = useState(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor]   = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const [recordData, versionsRes] = await Promise.all([
          getMedicalRecord(user.id),
          listRecordVersions(user.id, { limit:10 }),
        ]);
        setRecord(recordData);
        setVersions(versionsRes.data ?? []);
        setHasMore(versionsRes.meta?.hasMore ?? false);
        setCursor(versionsRes.meta?.nextCursor ?? null);
      } catch (err) {
        console.error(err);
      }
      finally { setLoading(false); }
    }
    load();
  }, [user.id]);

  async function loadMore() {
    if (!cursor) return;
    const versionsRes = await listRecordVersions(user.id, { limit:10, cursor });
    setVersions((v) => [...v, ...(versionsRes.data ?? [])]);
    setHasMore(versionsRes.meta?.hasMore ?? false);
    setCursor(versionsRes.meta?.nextCursor ?? null);
  }

  if (loading) return (
    <PageTransition className="page-section max-w-3xl">
      <Skeleton className="h-8 w-48 rounded-xl mb-6" />
      <Skeleton className="h-28 rounded-2xl mb-5" />
      {[1,2,3].map((i) => <Skeleton key={i} className="h-20 rounded-2xl mb-3" />)}
    </PageTransition>
  );

  return (
    <PageTransition className="page-section max-w-3xl">
      <SectionHeader title="Medical Records" subtitle={`${versions.length} visit${versions.length!==1?'s':''} recorded`}
        action={<Link to="/records/timeline"><button className="btn-secondary text-sm"><GitBranch size={14}/> Timeline</button></Link>} />

      {/* Record meta */}
      {record && (
        <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} className="glass-card p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <p className="font-display font-semibold" style={{ color:'var(--text-primary)' }}>Health summary</p>
            <span className="badge badge-green">Active</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
            <MetaBadge label="Blood type"  value={record.blood_type ?? '—'} accent="#60A5FA" />
            <MetaBadge label="Allergies"   value={record.allergies?.length ?? 0} accent="#F87171" />
            <MetaBadge label="Conditions"  value={record.chronic_conditions?.length ?? 0} accent="#FCD34D" />
            <MetaBadge label="Total visits" value={record.version_count ?? 0} accent="var(--accent-cyan)" />
          </div>
        </motion.div>
      )}

      {versions.length === 0 ? (
        <EmptyState icon={<FileText size={22} style={{ color:'var(--accent-blue)' }} />}
          title="No treatment records yet"
          description="Visit notes from your doctor or medications from an uploaded prescription will appear here." />
      ) : (
        <>
          <StaggerList className="space-y-3">
            {versions.map((v) => <StaggerItem key={v.id}><VersionCard version={v} /></StaggerItem>)}
          </StaggerList>
          {hasMore && (
            <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.98}}
              onClick={loadMore} className="btn-ghost w-full mt-4 text-sm">Load more</motion.button>
          )}
        </>
      )}
    </PageTransition>
  );
}
