import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence, useScroll, useTransform } from 'framer-motion';
import { getTimeline }             from '@/services/recordService.js';
import { useAuth }                 from '@/context/AuthContext.jsx';
import { PageTransition, Skeleton } from '@/components/animations';
import { SectionHeader }           from '@/components/ui';
import { format }                  from 'date-fns';

const TYPE_CONFIG = {
  initial:         { color:'#38BDF8', glow:'rgba(56,189,248,0.22)', label:'Initial visit',    dot:'ring-2 ring-sky-300'   },
  major_update:    { color:'#F59E0B', glow:'rgba(245,158,11,0.22)', label:'Major update',     dot:'ring-2 ring-amber-300' },
  clinical_update: { color:'#60A5FA', glow:'rgba(96,165,250,0.22)', label:'Clinical update',  dot:'ring-2 ring-blue-300'  },
  vitals_update:   { color:'#34D399', glow:'rgba(52,211,153,0.22)', label:'Vitals update',    dot:'ring-2 ring-emerald-300'},
  emergency:       { color:'#F87171', glow:'rgba(248,113,113,0.22)',label:'Emergency',        dot:'ring-2 ring-red-300'    },
  minor_update:    { color:'#94A3B8', glow:'rgba(148,163,184,0.18)',label:'Minor update',     dot:''                      },
};

function TimelineNode({ entry, index, isExpanded, onToggle }) {
  const cfg = TYPE_CONFIG[entry.changeType] ?? TYPE_CONFIG.minor_update;
  const isLeft = index % 2 === 0;

  return (
    <div className="relative flex items-start gap-0 mb-8">
      {/* Connector line */}
      {index > 0 && (
        <div
          className="absolute left-1/2 -translate-x-1/2 w-px"
          style={{
            top: '-32px',
            height: '32px',
            background: `linear-gradient(180deg, ${cfg.color}22, ${cfg.color}66)`,
          }}
        />
      )}

      {/* Left card (even) */}
      {isLeft && (
        <div className="flex-1 pr-6 text-right">
          <motion.div
            initial={{ opacity:0, x:-20 }}
            animate={{ opacity:1, x:0 }}
            transition={{ delay: index * 0.07, duration:0.4, ease:[0.22,1,0.36,1] }}
            whileHover={{ x:-4 }}
            onClick={onToggle}
            className="glass-card p-4 cursor-pointer inline-block text-left w-full"
            style={{ borderColor: `${cfg.color}30` }}
          >
            <CardContent entry={entry} cfg={cfg} isExpanded={isExpanded} />
          </motion.div>
        </div>
      )}

      {/* Center dot */}
      <div className="relative z-10 flex-shrink-0 flex items-center justify-center" style={{ width:'40px' }}>
        <motion.div
          initial={{ scale:0 }}
          animate={{ scale:1 }}
          transition={{ delay: index * 0.07 + 0.1, type:'spring', stiffness:400 }}
          whileHover={{ scale:1.3 }}
          onClick={onToggle}
          className="w-4 h-4 rounded-full cursor-pointer relative"
          style={{
            background: cfg.color,
            boxShadow: `0 0 12px ${cfg.glow}, 0 0 24px ${cfg.glow}40`,
          }}
        >
          {/* Pulse ring for important entries */}
          {['initial','emergency','major_update'].includes(entry.changeType) && (
            <motion.div
              animate={{ scale:[1,1.8], opacity:[0.8,0] }}
              transition={{ duration:2, repeat:Infinity, ease:'easeOut' }}
              className="absolute inset-0 rounded-full"
              style={{ background: cfg.color }}
            />
          )}
        </motion.div>
      </div>

      {/* Right card (odd) */}
      {!isLeft && (
        <div className="flex-1 pl-6">
          <motion.div
            initial={{ opacity:0, x:20 }}
            animate={{ opacity:1, x:0 }}
            transition={{ delay: index * 0.07, duration:0.4, ease:[0.22,1,0.36,1] }}
            whileHover={{ x:4 }}
            onClick={onToggle}
            className="glass-card p-4 cursor-pointer"
            style={{ borderColor: `${cfg.color}30` }}
          >
            <CardContent entry={entry} cfg={cfg} isExpanded={isExpanded} />
          </motion.div>
        </div>
      )}

      {/* Spacer for left */}
      {!isLeft && <div className="flex-1 pr-6" />}
    </div>
  );
}

function CardContent({ entry, cfg, isExpanded }) {
  const meds = entry.data?.medications ?? entry.diff?.changes?.filter((c) => c.field==='medications') ?? [];
  return (
    <>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-mono" style={{ color:'var(--text-muted)' }}>v{entry.versionNumber}</span>
            <span className="badge text-[10px]" style={{ background:`${cfg.color}18`, color:cfg.color, borderColor:`${cfg.color}30` }}>
              {cfg.label}
            </span>
            {entry.isLatest && <span className="badge badge-cyan text-[10px]">Latest</span>}
          </div>
          <p className="text-sm font-semibold" style={{ color:'var(--text-primary)' }}>
            {entry.visitType?.replace('_',' ') || 'Visit'}
            {entry.chiefComplaint && ` — ${entry.chiefComplaint}`}
          </p>
        </div>
        <p className="text-[11px] font-mono flex-shrink-0" style={{ color:'var(--text-muted)' }}>
          {format(new Date(entry.createdAt), 'MMM d')}
        </p>
      </div>
      <p className="text-xs" style={{ color:'var(--text-muted)' }}>{entry.changeSummary}</p>

      {/* Flags */}
      {entry.flags?.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {entry.flags.map((f) => (
            <span key={f} className="badge badge-amber text-[10px]">⚠ {f.replace('_',' ')}</span>
          ))}
        </div>
      )}

      {/* Diff preview */}
      <AnimatePresence>
        {isExpanded && entry.diff?.changes?.length > 0 && (
          <motion.div
            initial={{ height:0, opacity:0 }}
            animate={{ height:'auto', opacity:1 }}
            exit={{ height:0, opacity:0 }}
            transition={{ duration:0.25 }}
            className="overflow-hidden"
          >
            <div className="mt-3 pt-3 border-t space-y-1.5" style={{ borderColor:'var(--border)' }}>
              <p className="text-[10px] font-semibold uppercase tracking-wider mb-2" style={{ color:'var(--text-muted)' }}>Changes</p>
              {entry.diff.changes.slice(0,6).map((c,i) => (
                <div key={i} className="flex items-start gap-2 text-xs">
                  <span style={{ color: c.type==='added'?'#34D399':c.type==='removed'?'#F87171':'#FCD34D' }}>
                    {c.type==='added' ? '＋' : c.type==='removed' ? '－' : '≈'}
                  </span>
                  <span style={{ color:'var(--text-secondary)' }}>
                    <span className="capitalize">{c.field.replace(/\./g,' › ')}</span>
                    {c.current !== undefined && <span style={{ color:'var(--text-muted)' }}> → {String(c.current).slice(0,50)}</span>}
                    {c.value && <span style={{ color:'var(--text-muted)' }}> {c.value}</span>}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default function TimelinePage() {
  const { user }          = useAuth();
  const [timeline, setTimeline] = useState(null);
  const [loading, setLoading]   = useState(true);
  const [expanded, setExpanded] = useState(new Set());
  const containerRef            = useRef();
  const { scrollYProgress }     = useScroll({ container: containerRef });

  useEffect(() => {
    getTimeline(user.id)
      .then((r) => setTimeline(r.data.data))
      .catch(() => setTimeline(null))
      .finally(() => setLoading(false));
  }, [user.id]);

  function toggle(id) {
    setExpanded((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  if (loading) return (
    <PageTransition className="page-section">
      <Skeleton className="h-8 w-48 rounded-xl mb-8" />
      <div className="space-y-8">
        {[1,2,3].map((i) => (
          <div key={i} className="flex gap-5 items-start">
            <div className="flex-1"><Skeleton className="h-20 rounded-2xl" /></div>
            <div className="w-4 h-4 rounded-full bg-[var(--bg-surface2)] mt-3" />
            <div className="flex-1"><Skeleton className="h-20 rounded-2xl opacity-50" /></div>
          </div>
        ))}
      </div>
    </PageTransition>
  );

  const entries = [...(timeline?.entries ?? [])].reverse();

  return (
    <PageTransition className="page-section">
      <SectionHeader title="Treatment Timeline"
        subtitle={timeline ? `${timeline.totalVersions} visits · ${format(new Date(timeline.dateRange?.first ?? Date.now()),'MMM yyyy')} – ${format(new Date(timeline.dateRange?.last ?? Date.now()),'MMM yyyy')}` : ''} />

      {/* Current meds summary */}
      {timeline?.medicationHistory?.filter((m) => m.periods.some((p) => p.isCurrent)).length > 0 && (
        <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
          className="glass-card p-5 mb-8">
          <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color:'var(--text-muted)' }}>Current medications</p>
          <div className="flex flex-wrap gap-2">
            {timeline.medicationHistory
              .filter((m) => m.periods.some((p) => p.isCurrent))
              .map((med) => {
                const cur = med.periods.find((p) => p.isCurrent);
                return (
                  <span key={med.name} className="badge badge-cyan text-xs">
                    {med.name} {cur?.dosage} {cur?.frequency}
                  </span>
                );
              })}
          </div>
        </motion.div>
      )}

      {entries.length === 0 ? (
        <div className="text-center py-24" style={{ color:'var(--text-muted)' }}>
          <p className="text-4xl mb-4">⋯</p>
          <p>No treatment history yet.</p>
        </div>
      ) : (
        <div className="relative">
          {/* Central vertical line */}
          <div
            className="absolute left-1/2 -translate-x-1/2 w-px"
            style={{
              top:0, bottom:0,
              background: 'linear-gradient(180deg, transparent, rgba(56,189,248,0.18) 10%, rgba(96,165,250,0.14) 90%, transparent)',
            }}
          />
          <div className="relative">
            {entries.map((entry, i) => (
              <TimelineNode
                key={entry.versionId}
                entry={entry}
                index={i}
                isExpanded={expanded.has(entry.versionId)}
                onToggle={() => toggle(entry.versionId)}
              />
            ))}
          </div>
        </div>
      )}
    </PageTransition>
  );
}
