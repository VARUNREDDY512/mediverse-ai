// ─────────────────────────────────────────────────────────────
// AccessManagerPage
// ─────────────────────────────────────────────────────────────
import { useEffect, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence }  from 'framer-motion';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDropzone }              from 'react-dropzone';
import { useAuthStore }             from '@/store/authStore';
import { useAuth }                  from '@/context/AuthContext.jsx';
import { useLazyApi }               from '@/hooks/useApi.js';
import { accessApi, prescriptionsApi, uploadToS3, notificationsApi, authApi } from '@/services/api';
import { changePassword, updateMe } from '@/services/authService.js';
import { updateMyProfile }          from '@/services/doctorService.js';
import { PageTransition, StaggerList, StaggerItem, Skeleton } from '@/components/animations';
import { SectionHeader, StatusBadge, EmptyState, Spinner } from '@/components/ui';
import { toastError }               from '@/utils/errorHandler.js';
import { ROUTES }                   from '@/utils/constants.js';
import toast                        from 'react-hot-toast';
import { format, isPast, formatDistanceToNow } from 'date-fns';
import { ShieldCheck, ShieldX, Clock, Eye, EyeOff } from 'lucide-react';
import clsx                         from 'clsx';

function normalizeGrant(grant, { isPatient, isDoctor }) {
  if (isPatient) {
    return {
      ...grant,
      created_at: grant.created_at ?? grant.requested_at,
      counterpartName: grant.doctor_name ?? grant.doctorName ?? 'Unknown',
      counterpartPrefix: 'Dr. ',
      counterpartMeta: grant.specialization ?? grant.doctorSpecialization ?? 'Specialist',
    };
  }

  if (isDoctor) {
    return {
      ...grant,
      created_at: grant.created_at ?? grant.requested_at,
      counterpartName: grant.patient_name ?? grant.patientName ?? 'Patient',
      counterpartPrefix: '',
      counterpartMeta: `Record access · ${grant.status}`,
    };
  }

  return {
    ...grant,
    created_at: grant.created_at ?? grant.requested_at,
    counterpartName: 'Unknown',
    counterpartPrefix: '',
    counterpartMeta: '',
  };
}

function GrantCard({ grant, isPatient, isDoctor, onApprove, onRevoke }) {
  const [acting, setActing] = useState(false);
  const isExpired = grant.expires_at && isPast(new Date(grant.expires_at));
  const status    = isExpired ? 'expired' : grant.status;

  return (
    <motion.div layout initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,scale:0.96}}
      whileHover={{y:-2}} className="glass-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center text-white font-display font-bold text-sm"
            style={{ background:'linear-gradient(135deg,#0B5ED7,#00D4FF)' }}>
            {(grant.counterpartName ?? 'R')[0]}
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color:'var(--text-primary)' }}>
              {grant.counterpartPrefix}{grant.counterpartName ?? 'Unknown'}
            </p>
            <p className="text-xs" style={{ color:'var(--accent-cyan)' }}>{grant.counterpartMeta ?? 'No additional details'}</p>
            {grant.reason && (
              <p className="text-xs mt-0.5 italic max-w-xs truncate" style={{ color:'var(--text-muted)' }}>"{grant.reason}"</p>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          <StatusBadge status={status} />
          {grant.expires_at && (
            <span className="flex items-center gap-1 text-[11px] font-mono" style={{ color:'var(--text-muted)' }}>
              <Clock size={10} /> {isExpired ? 'Expired' : 'Expires'} {format(new Date(grant.expires_at),'MMM d')}
            </span>
          )}
          <span className="text-[11px] font-mono" style={{ color:'var(--text-muted)' }}>
            Req. {format(new Date(grant.created_at),'MMM d, yyyy')}
          </span>
        </div>
      </div>

      {isPatient && (
        <AnimatePresence>
          {grant.status === 'pending' && !isExpired && (
            <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} exit={{opacity:0,height:0}}
              className="flex gap-2 pt-4 mt-4 border-t overflow-hidden" style={{ borderColor:'var(--border)' }}>
              <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} disabled={acting}
                onClick={async () => { setActing(true); try { await accessApi.approve(grant.id); onApprove(grant.id); toast.success('Access granted'); } catch(e){toast.error(e.response?.data?.error??'Failed');} finally{setActing(false);} }}
                className="btn-primary text-xs px-5 py-2 gap-1.5">
                {acting ? <Spinner size={14} color="white" /> : <><ShieldCheck size={13}/> Approve</>}
              </motion.button>
              <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} disabled={acting}
                onClick={async () => { setActing(true); try { await accessApi.revoke(grant.id); onRevoke(grant.id); toast.success('Access denied'); } catch(e){toast.error(e.response?.data?.error??'Failed');} finally{setActing(false);} }}
                className="btn-ghost text-xs px-5 py-2 gap-1.5" style={{ color:'#F87171', borderColor:'rgba(248,113,113,0.3)' }}>
                <ShieldX size={13}/> Deny
              </motion.button>
            </motion.div>
          )}
          {grant.status === 'approved' && !isExpired && (
            <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} exit={{opacity:0,height:0}}
              className="pt-4 mt-4 border-t overflow-hidden" style={{ borderColor:'var(--border)' }}>
              <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}} disabled={acting}
                onClick={async () => { setActing(true); try { await accessApi.revoke(grant.id); onRevoke(grant.id); toast.success('Access revoked'); } catch(e){toast.error(e.response?.data?.error??'Failed');} finally{setActing(false);} }}
                className="text-xs font-semibold" style={{ color:'#F87171' }}>
                ✕ Revoke access
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      )}
      {isDoctor && grant.status === 'approved' && grant.patient_id && (
        <div className="pt-4 mt-4 border-t" style={{ borderColor:'var(--border)' }}>
          <Link to={ROUTES.PATIENT_RECORD(grant.patient_id)}>
            <button className="btn-primary text-xs px-4 py-2">
              Open patient record
            </button>
          </Link>
        </div>
      )}
    </motion.div>
  );
}

export function AccessManagerPage() {
  const { user }            = useAuthStore();
  const isPatient           = user?.role === 'patient';
  const isDoctor            = user?.role === 'doctor';
  const [grants, setGrants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState('all');

  useEffect(() => {
    async function loadGrants() {
      try {
        const responses = await Promise.all([
          isPatient ? accessApi.pending() : Promise.resolve({ data: { data: [] } }),
          accessApi.myGrants(),
        ]);

        const map = new Map();
        [...(responses[0].data.data ?? []), ...(responses[1].data.data ?? [])]
          .map((grant) => normalizeGrant(grant, { isPatient, isDoctor }))
          .forEach((grant) => map.set(grant.id, grant));

        setGrants(
          [...map.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        );
      } catch {
        setGrants([]);
      } finally {
        setLoading(false);
      }
    }

    loadGrants();
  }, [isDoctor, isPatient]);

  const pendingCount = grants.filter((g) => g.status==='pending').length;
  const filtered     = filter==='all' ? grants : grants.filter((g) => g.status===filter);

  return (
    <PageTransition className="page-section max-w-3xl">
      <SectionHeader title={<span className="flex items-center gap-3">Access Control
        {pendingCount > 0 && (
          <motion.span initial={{scale:0}} animate={{scale:1}} transition={{type:'spring',stiffness:400}}
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
            style={{ background:'linear-gradient(135deg,#0B5ED7,#00D4FF)' }}>
            {pendingCount}
          </motion.span>
        )}
      </span>}
        subtitle={isPatient ? 'Manage which doctors can view your records' : 'Your record access requests'} />

      <div className="flex gap-1 p-1 rounded-xl mb-6 w-fit" style={{ background:'var(--bg-surface2)' }}>
        {['all','pending','approved','revoked'].map((tab) => (
          <motion.button key={tab} whileTap={{scale:0.96}} onClick={()=>setFilter(tab)}
            className="px-4 py-1.5 rounded-lg text-sm capitalize font-semibold transition-all duration-200 relative"
            style={filter===tab ? { background:'linear-gradient(135deg,#0B5ED7,#00D4FF)', color:'#fff' } : { color:'var(--text-muted)' }}>
            {tab}
            {tab==='pending' && pendingCount>0 && filter!=='pending' && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-amber-950 text-[8px] font-bold flex items-center justify-center">{pendingCount}</span>
            )}
          </motion.button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={<ShieldCheck size={22} style={{ color:'var(--accent-blue)' }}/>}
          title={filter==='pending' ? 'No pending requests' : `No ${filter} grants`} />
      ) : (
        <AnimatePresence mode="popLayout">
          <StaggerList className="space-y-3">
            {filtered.map((g) => (
              <StaggerItem key={g.id}>
                <GrantCard grant={g} isPatient={isPatient}
                  isDoctor={isDoctor}
                  onApprove={(id) => setGrants((p) => p.map((g) => g.id===id ? {...g,status:'approved'} : g))}
                  onRevoke={(id)  => setGrants((p) => p.map((g) => g.id===id ? {...g,status:'revoked'} : g))} />
              </StaggerItem>
            ))}
          </StaggerList>
        </AnimatePresence>
      )}
    </PageTransition>
  );
}

// ─────────────────────────────────────────────────────────────
// PrescriptionUploadPage
// ─────────────────────────────────────────────────────────────

const ACCEPTED_TYPES = {
  'image/jpeg': ['.jpg','.jpeg'], 'image/png': ['.png'],
  'image/webp': ['.webp'], 'application/pdf': ['.pdf'],
};

const STAGES = [
  { id:'upload',     label:'Uploading file',        pct: 30 },
  { id:'processing', label:'Starting AI scan',       pct: 65 },
  { id:'ocr',        label:'Reading prescription',   pct: 88 },
  { id:'done',       label:'Scan complete',          pct:100 },
];

function ScanProgress({ stage }) {
  const idx  = STAGES.findIndex((s) => s.id === stage);
  const pct  = STAGES[idx]?.pct ?? 0;
  const circ = 2 * Math.PI * 36;

  return (
    <div className="glass-card p-10 text-center">
      {/* SVG ring progress */}
      <div className="relative w-24 h-24 mx-auto mb-6">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
          <circle cx="40" cy="40" r="36" fill="none" stroke="var(--bg-surface2)" strokeWidth="6" />
          <motion.circle cx="40" cy="40" r="36" fill="none" stroke="url(#brandGrad)"
            strokeWidth="6" strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: circ - (circ * pct / 100) }}
            transition={{ duration:0.6, ease:'easeOut' }}
          />
          <defs>
            <linearGradient id="brandGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0B5ED7" />
              <stop offset="100%" stopColor="#00D4FF" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          {stage === 'done' ? (
            <motion.span initial={{scale:0}} animate={{scale:1}} transition={{type:'spring',stiffness:400}}
              className="text-2xl font-bold gradient-text">✓</motion.span>
          ) : (
            <motion.div animate={{rotate:360}} transition={{duration:2,repeat:Infinity,ease:'linear'}}
              className="w-6 h-6 rounded-full border-2 border-t-transparent"
              style={{ borderColor:'var(--accent-cyan)', borderTopColor:'transparent' }} />
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.p key={stage} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}}
          className="font-display font-semibold text-lg mb-2" style={{ color:'var(--text-primary)' }}>
          {STAGES[idx]?.label ?? 'Processing…'}
        </motion.p>
      </AnimatePresence>
      <p className="text-sm mb-6" style={{ color:'var(--text-muted)' }}>{pct}% complete</p>

      {/* Step dots */}
      <div className="flex items-center justify-center gap-2">
        {STAGES.map((s,i) => (
          <motion.div key={s.id}
            animate={{
              width:  i<=idx ? '24px' : '8px',
              background: i<idx  ? '#0B5ED7' : i===idx ? '#00D4FF' : 'var(--bg-surface2)',
            }}
            transition={{ duration:0.3 }}
            className="h-2 rounded-full"
          />
        ))}
      </div>
    </div>
  );
}

export function PrescriptionUploadPage() {
  const { user }    = useAuthStore();
  const navigate    = useNavigate();
  const [file, setFile]     = useState(null);
  const [preview, setPreview] = useState(null);
  const [stage, setStage]   = useState(null);

  const onDrop = useCallback((accepted) => {
    const f = accepted[0]; if (!f) return;
    setFile(f);
    if (f.type.startsWith('image/')) {
      const r = new FileReader(); r.onload=(e)=>setPreview(e.target.result); r.readAsDataURL(f);
    } else setPreview(null);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: ACCEPTED_TYPES, maxSize: 10*1024*1024, multiple: false,
    onDropRejected: (r) => toast.error(r[0]?.errors?.[0]?.message ?? 'File rejected'),
  });

  async function handleUpload() {
    if (!file) return;
    try {
      setStage('upload');
      const urlRes = await prescriptionsApi.getUploadUrl({ patientId:user.id, mimeType:file.type, fileSizeBytes:file.size, fileName:file.name });
      const { prescriptionId, uploadUrl } = urlRes.data.data;
      await uploadToS3(uploadUrl, file);
      setStage('processing');
      await prescriptionsApi.confirm(prescriptionId);
      setStage('ocr');
      await new Promise((r) => setTimeout(r, 1500));
      setStage('done');
      toast.success('Prescription uploaded — AI scan started!');
      setTimeout(() => navigate(`/ai/status/${prescriptionId}`), 1200);
    } catch (err) {
      setStage(null);
      toast.error(err.response?.data?.error ?? 'Upload failed');
    }
  }

  return (
    <PageTransition className="page-section max-w-xl">
      <SectionHeader title="Upload Prescription" subtitle="AI will extract all medication details automatically" />

      <AnimatePresence mode="wait">
        {stage ? (
          <motion.div key="progress" initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}} exit={{opacity:0}}>
            <ScanProgress stage={stage} />
          </motion.div>
        ) : (
          <motion.div key="dropzone" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
            {/* Drop zone */}
            <motion.div {...getRootProps()}
              animate={{ borderColor: isDragActive ? '#00D4FF' : file ? '#0B5ED7' : 'var(--border)' }}
              whileHover={{ borderColor:'var(--border-bright)' }}
              className="border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer mb-6 transition-colors"
              style={{ background: isDragActive ? 'rgba(0,212,255,0.04)' : 'var(--bg-glass)' }}>
              <input {...getInputProps()} />
              <AnimatePresence mode="wait">
                {isDragActive ? (
                  <motion.div key="drag" initial={{scale:0.9}} animate={{scale:1}} exit={{scale:0.9}}>
                    <p className="text-4xl mb-3">⬆</p>
                    <p className="font-semibold" style={{ color:'var(--accent-cyan)' }}>Drop your prescription here</p>
                  </motion.div>
                ) : file ? (
                  <motion.div key="file" initial={{scale:0.95}} animate={{scale:1}}>
                    {preview
                      ? <img src={preview} alt="preview" className="w-28 h-28 object-cover rounded-xl mx-auto mb-4 border" style={{ borderColor:'var(--border-bright)' }} />
                      : <div className="w-20 h-20 rounded-xl mx-auto mb-4 flex items-center justify-center text-3xl" style={{ background:'rgba(11,94,215,0.12)', border:'1px solid var(--border)' }}>📄</div>
                    }
                    <p className="font-semibold text-sm mb-1" style={{ color:'var(--text-primary)' }}>{file.name}</p>
                    <p className="text-xs" style={{ color:'var(--text-muted)' }}>{(file.size/1024).toFixed(1)} KB</p>
                    <p className="text-xs mt-2" style={{ color:'var(--accent-cyan)' }}>Click or drag to replace</p>
                  </motion.div>
                ) : (
                  <motion.div key="empty" initial={{opacity:0}} animate={{opacity:1}}>
                    <motion.div animate={{y:[0,-8,0]}} transition={{duration:2.5,repeat:Infinity,ease:'easeInOut'}} className="text-5xl mb-4">⊕</motion.div>
                    <p className="font-semibold mb-1" style={{ color:'var(--text-primary)' }}>Drop your prescription here</p>
                    <p className="text-sm mb-2" style={{ color:'var(--text-muted)' }}>or click to browse</p>
                    <p className="text-xs" style={{ color:'var(--text-muted)' }}>PNG · JPG · WEBP · PDF — up to 10 MB</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            {/* Feature badges */}
            <div className="grid grid-cols-3 gap-3 mb-6">
              {[
                { icon:'🔍', label:'Extract medications' },
                { icon:'✍', label:'Read handwriting'   },
                { icon:'💾', label:'Auto-save to record'},
              ].map(({ icon, label }) => (
                <div key={label} className="text-center p-3 rounded-xl border" style={{ background:'var(--bg-surface2)', borderColor:'var(--border)' }}>
                  <p className="text-xl mb-1">{icon}</p>
                  <p className="text-xs" style={{ color:'var(--text-muted)' }}>{label}</p>
                </div>
              ))}
            </div>

            <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.98}} onClick={handleUpload}
              disabled={!file} className="btn-primary w-full py-4 text-base disabled:opacity-40">
              {file ? 'Scan prescription →' : 'Select a file first'}
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}

// ─────────────────────────────────────────────────────────────
// AIStatusPage — live polling with animated scan
// ─────────────────────────────────────────────────────────────

function ScanLineAnimation() {
  return (
    <div className="relative w-44 h-56 mx-auto mb-8">
      <motion.div className="absolute inset-0 rounded-2xl border-2" style={{ borderColor:'rgba(0,212,255,0.3)', background:'var(--bg-surface2)' }}
        animate={{ borderColor:['rgba(0,212,255,0.3)','rgba(0,212,255,0.7)','rgba(0,212,255,0.3)'] }}
        transition={{ duration:2, repeat:Infinity }} />
      {/* Scan line */}
      <motion.div className="absolute left-4 right-4 h-0.5 rounded-full"
        style={{ background:'linear-gradient(90deg, transparent, #00D4FF, transparent)' }}
        animate={{ top:['12%','82%','12%'] }}
        transition={{ duration:2.2, repeat:Infinity, ease:'easeInOut' }} />
      {/* Text line stubs */}
      {[20,34,48,62,74].map((top,i) => (
        <motion.div key={i} className="absolute left-5 rounded-full h-1.5"
          style={{ top:`${top}%`, right: i%2===0?'20px':'36px', background:`rgba(0,212,255,${0.2+i*0.04})`, transformOrigin:'left' }}
          initial={{ scaleX:0, opacity:0 }}
          animate={{ scaleX:1, opacity:[0,0.5,0.3] }}
          transition={{ delay:i*0.25, duration:0.7, repeat:Infinity, repeatDelay:1.8 }} />
      ))}
      {/* Corner brackets */}
      {[
        'top-1 left-1 border-t border-l',
        'top-1 right-1 border-t border-r',
        'bottom-1 left-1 border-b border-l',
        'bottom-1 right-1 border-b border-r',
      ].map((cls,i) => (
        <motion.div key={i} animate={{opacity:[0.4,1,0.4]}} transition={{duration:1.5,repeat:Infinity,delay:i*0.12}}
          className={`absolute w-5 h-5 ${cls} rounded-sm`} style={{ borderColor:'var(--accent-cyan)', borderWidth:'2px' }} />
      ))}
    </div>
  );
}

export function AIStatusPage() {
  const { id }           = useParams();
  const { user }         = useAuthStore();
  const [status, setStatus] = useState('processing');
  const [result, setResult] = useState(null);
  const pollRef = useRef();

  useEffect(() => {
    async function poll() {
      try {
        const res   = await prescriptionsApi.get(user.id, id);
        const presc = res.data.data;
        if (presc.scan_status === 'complete') {
          setStatus('complete'); setResult(presc); clearInterval(pollRef.current);
        } else if (presc.scan_status === 'failed') {
          setStatus('failed'); clearInterval(pollRef.current);
        }
      } catch { setStatus('failed'); clearInterval(pollRef.current); }
    }
    poll();
    pollRef.current = setInterval(poll, 3000);
    return () => clearInterval(pollRef.current);
  }, [id, user.id]);

  return (
    <PageTransition className="page-section max-w-xl">
      <SectionHeader title="AI Processing" subtitle={`Job: ${id}`} />
      <AnimatePresence mode="wait">
        {status === 'processing' && (
          <motion.div key="scanning" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="glass-card p-8 text-center">
            <ScanLineAnimation />
            <div className="flex items-center justify-center gap-2 mb-2">
              <span className="notif-dot" />
              <p className="font-display font-semibold text-lg" style={{ color:'var(--text-primary)' }}>Scanning prescription</p>
            </div>
            <p className="text-sm" style={{ color:'var(--text-muted)' }}>AI is reading and extracting medications…</p>
            <p className="text-xs mt-2 font-mono" style={{ color:'var(--text-muted)' }}>Auto-refreshes every 3 seconds</p>
          </motion.div>
        )}
        {status === 'complete' && (
          <motion.div key="done" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}>
            <div className="glass-card p-7 text-center mb-5">
              <motion.div initial={{scale:0}} animate={{scale:1}} transition={{delay:0.1,type:'spring',stiffness:400}}
                className="w-14 h-14 rounded-full mx-auto mb-4 flex items-center justify-center"
                style={{ background:'linear-gradient(135deg,#0B5ED7,#00D4FF)', boxShadow:'0 0 30px rgba(0,212,255,0.4)' }}>
                <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </motion.div>
              <p className="font-display font-bold text-xl mb-1" style={{ color:'var(--text-primary)' }}>Scan complete</p>
              <p className="text-sm" style={{ color:'var(--text-muted)' }}>{result?.ai_medication_count ?? 0} medication(s) extracted</p>
            </div>
            {result?.medications?.length > 0 && (
              <div className="glass-card p-6 mb-5">
                <p className="text-xs font-semibold uppercase tracking-wider mb-4" style={{ color:'var(--text-muted)' }}>Extracted medications</p>
                <div className="space-y-2">
                  {result.medications.map((med,i) => (
                    <motion.div key={i} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}} transition={{delay:i*0.08}}
                      className="flex items-start gap-3 p-3 rounded-xl" style={{ background:'var(--bg-surface2)', border:'1px solid var(--border)' }}>
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
                        style={{ background:'rgba(0,212,255,0.1)', color:'var(--accent-cyan)' }}>💊</div>
                      <div>
                        <p className="text-sm font-semibold" style={{ color:'var(--text-primary)' }}>{med.name}</p>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {med.dosage    && <span className="badge badge-cyan text-[11px]">{med.dosage}</span>}
                          {med.frequency && <span className="badge badge-cyan text-[11px]">{med.frequency}</span>}
                          {med.duration  && <span className="badge badge-blue text-[11px]">{med.duration}</span>}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
            <Link to="/records"><button className="btn-primary w-full">View my records →</button></Link>
          </motion.div>
        )}
        {status === 'failed' && (
          <motion.div key="failed" initial={{opacity:0}} animate={{opacity:1}} className="glass-card p-10 text-center">
            <p className="text-4xl mb-4">⊘</p>
            <p className="font-display font-bold text-xl mb-2" style={{ color:'var(--text-primary)' }}>Scan failed</p>
            <p className="text-sm mb-6" style={{ color:'var(--text-muted)' }}>Unable to read the prescription. Please try with a clearer image.</p>
            <Link to="/prescriptions/upload"><button className="btn-primary">Try again</button></Link>
          </motion.div>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}

// ─────────────────────────────────────────────────────────────
// NotificationsPage
// ─────────────────────────────────────────────────────────────

const NOTIF_META = {
  appointment_confirmed: { icon:'📅', color:'var(--accent-cyan)' },
  appointment_cancelled: { icon:'✕',  color:'#F87171' },
  access_request:        { icon:'🔑', color:'#FCD34D' },
  access_approved:       { icon:'✓',  color:'#34D399' },
  access_revoked:        { icon:'✕',  color:'#F87171' },
  ai_complete:           { icon:'🤖', color:'#A78BFA' },
  system:                { icon:'ℹ',  color:'var(--text-muted)' },
};

export function NotificationsPage() {
  const [notifs, setNotifs]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor]   = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [unread, setUnread]   = useState(0);

  async function load(next = null) {
    const p = { limit:20 }; if (next) p.cursor = next;
    const r = await notificationsApi.list(p);
    setNotifs((v) => next ? [...v,...(r.data.data??[])] : (r.data.data??[]));
    setHasMore(r.data.meta?.hasMore ?? false);
    setCursor(r.data.meta?.nextCursor ?? null);
    setUnread(r.data.meta?.unreadCount ?? 0);
  }

  useEffect(() => { load().finally(()=>setLoading(false)); }, []);

  async function markRead(id) {
    await notificationsApi.markRead(id).catch(()=>{});
    setNotifs((p) => p.map((n) => n.id===id ? {...n,is_read:true} : n));
    setUnread((u) => Math.max(0,u-1));
  }

  async function markAll() {
    await notificationsApi.markAllRead().catch(()=>{});
    setNotifs((p) => p.map((n) => ({...n,is_read:true})));
    setUnread(0); toast.success('All marked as read');
  }

  return (
    <PageTransition className="page-section max-w-2xl">
      <SectionHeader title={
        <span className="flex items-center gap-3">Notifications
          {unread>0 && (
            <motion.span initial={{scale:0}} animate={{scale:1}} className="px-2 py-0.5 rounded-full text-xs font-bold text-white"
              style={{ background:'linear-gradient(135deg,#0B5ED7,#00D4FF)' }}>{unread}</motion.span>
          )}
        </span>
      } subtitle={`${notifs.length} notifications`}
        action={unread>0 && <button onClick={markAll} className="btn-ghost text-sm">Mark all read</button>} />

      {loading ? (
        <div className="space-y-2">{[1,2,3,4,5].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
      ) : notifs.length === 0 ? (
        <EmptyState icon="🔔" title="No notifications yet" />
      ) : (
        <>
          <AnimatePresence mode="popLayout">
            <div className="space-y-2">
              {notifs.map((n) => {
                const meta = NOTIF_META[n.type] ?? NOTIF_META.system;
                return (
                  <motion.div key={n.id} layout
                    initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}} exit={{opacity:0,x:12}}
                    whileHover={{x:3}}
                    onClick={() => !n.is_read && markRead(n.id)}
                    className={clsx('flex items-start gap-4 p-4 rounded-2xl border cursor-pointer transition-all',
                      n.is_read ? 'opacity-55 hover:opacity-75' : '')}
                    style={{ background:n.is_read?'var(--bg-surface2)':'var(--bg-glass)', backdropFilter:'blur(12px)', borderColor: n.is_read?'var(--border)':'var(--border-bright)' }}>
                    <div className="w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center text-lg"
                      style={{ background:`${meta.color}18`, border:`1px solid ${meta.color}30` }}>
                      {meta.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold leading-snug" style={{ color:'var(--text-primary)' }}>{n.title}</p>
                        <span className="text-[11px] font-mono flex-shrink-0 mt-0.5" style={{ color:'var(--text-muted)' }}>
                          {formatDistanceToNow(new Date(n.created_at),{addSuffix:true})}
                        </span>
                      </div>
                      {n.body && <p className="text-xs mt-0.5 leading-relaxed" style={{ color:'var(--text-muted)' }}>{n.body}</p>}
                    </div>
                    {!n.is_read && <motion.div initial={{scale:0}} animate={{scale:1}} className="notif-dot flex-shrink-0 mt-1.5" />}
                  </motion.div>
                );
              })}
            </div>
          </AnimatePresence>
          {hasMore && <motion.button whileHover={{scale:1.02}} onClick={()=>load(cursor)} className="btn-ghost w-full mt-4 text-sm">Load more</motion.button>}
        </>
      )}
    </PageTransition>
  );
}

function Section({ title, children }) {
  return (
    <motion.div initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }} className="glass-card p-6 mb-5">
      <h2 className="font-display font-semibold text-base mb-5 pb-4 border-b"
        style={{ color:'var(--text-primary)', borderColor:'var(--border)' }}>{title}</h2>
      {children}
    </motion.div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-6 py-4 border-b last:border-0"
      style={{ borderColor:'var(--border)' }}>
      <div className="sm:w-44 flex-shrink-0">
        <p className="text-sm font-medium" style={{ color:'var(--text-primary)' }}>{label}</p>
        {hint && <p className="text-xs mt-0.5" style={{ color:'var(--text-muted)' }}>{hint}</p>}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer">
      <div className="relative w-11 h-6">
        <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} />
        <motion.div animate={{ backgroundColor: checked ? '#0B5ED7' : 'var(--bg-surface2)' }}
          className="absolute inset-0 rounded-full border" style={{ borderColor:'var(--border)' }}>
          <motion.div animate={{ x: checked ? 20 : 2 }} transition={{ type:'spring', stiffness:500, damping:30 }}
            className="absolute top-1 w-4 h-4 bg-white rounded-full shadow" />
        </motion.div>
      </div>
      {label && <span className="text-sm" style={{ color:'var(--text-secondary)' }}>{label}</span>}
    </label>
  );
}

export default function SettingsPage() {
  const { user, updateLocalUser, isDoctor } = useAuth();

  const [profile, setProfile] = useState({
    fullName:        user?.fullName        ?? '',
    phone:           user?.phone           ?? '',
    bio:             user?.bio             ?? '',
    specialization:  user?.specialization  ?? '',
    consultationFee: user?.consultationFee ?? '',
    availableFrom:   user?.availableFrom   ?? '09:00',
    availableTo:     user?.availableTo     ?? '18:00',
  });

  const [passwords, setPw]  = useState({ currentPassword:'', newPassword:'' });
  const [privacy, setPrivacy] = useState({ profileVisible:true, ratingsVisible:true });
  const [showPw, setShowPw] = useState({ cur:false, nw:false });

  // ── Profile save ──────────────────────────────────────────
  const [saveProfile, { loading: savingProfile }] = useLazyApi(
    async () => {
      const updatedUser = await updateMe({
        fullName: profile.fullName,
        phone: profile.phone || null,
      });

      if (isDoctor) {
        const updatedDoctorProfile = await updateMyProfile(profile);
        updateLocalUser({
          ...updatedUser,
          ...(updatedDoctorProfile ?? {}),
        });
      } else {
        updateLocalUser(updatedUser);
      }
      toast.success('Profile updated');
    }
  );

  // ── Password change ───────────────────────────────────────
  const [savePw, { loading: savingPw }] = useLazyApi(
    async () => {
      if (passwords.newPassword.length < 10) {
        toast.error('New password must be at least 10 characters');
        throw new Error('too short');
      }
      await changePassword(passwords);
      setPw({ currentPassword:'', newPassword:'' });
      toast.success('Password updated successfully');
    }
  );

  function handleProfileSubmit(e) {
    e.preventDefault();
    saveProfile().catch((err) => toastError(err, 'Failed to update profile'));
  }

  function handlePasswordSubmit(e) {
    e.preventDefault();
    savePw().catch((err) => {
      if (err?.message !== 'too short') toastError(err, 'Failed to update password');
    });
  }

  const up = (k, v) => setProfile((f) => ({ ...f, [k]:v }));

  return (
    <PageTransition className="page-section max-w-2xl">
      <SectionHeader title="Settings" subtitle="Manage your profile and account preferences" />

      {/* Profile */}
      <Section title="Profile">
        <form onSubmit={handleProfileSubmit}>
          <Field label="Full name" hint="Displayed to doctors and patients">
            <input className="form-input" value={profile.fullName}
              onChange={(e) => up('fullName', e.target.value)} />
          </Field>
          <Field label="Phone" hint="Used for appointment reminders">
            <input className="form-input" type="tel" placeholder="+91 98765 43210"
              value={profile.phone} onChange={(e) => up('phone', e.target.value)} />
          </Field>
          <Field label="Role">
            <span className="badge badge-blue capitalize">{user?.role}</span>
          </Field>

          {isDoctor && (
            <>
              <Field label="Specialization">
                <input className="form-input" placeholder="e.g. Cardiology"
                  value={profile.specialization} onChange={(e) => up('specialization', e.target.value)} />
              </Field>
              <Field label="Bio" hint="Shown on your public profile">
                <textarea className="form-input resize-none" rows={3}
                  placeholder="Tell patients about your experience and approach…"
                  value={profile.bio} onChange={(e) => up('bio', e.target.value)} />
              </Field>
              <Field label="Consultation fee" hint="INR per visit">
                <input className="form-input" type="number" min="0" placeholder="500"
                  value={profile.consultationFee} onChange={(e) => up('consultationFee', e.target.value ? Number(e.target.value) : '')} />
              </Field>
              <Field label="Availability hours">
                <div className="flex items-center gap-3">
                  <input className="form-input w-32 font-mono" type="time"
                    value={profile.availableFrom} onChange={(e) => up('availableFrom', e.target.value)} />
                  <span className="text-sm" style={{ color:'var(--text-muted)' }}>to</span>
                  <input className="form-input w-32 font-mono" type="time"
                    value={profile.availableTo} onChange={(e) => up('availableTo', e.target.value)} />
                </div>
              </Field>
            </>
          )}

          <div className="pt-5">
            <motion.button type="submit" disabled={savingProfile}
              whileHover={{ scale:1.02 }} whileTap={{ scale:0.98 }} className="btn-primary">
              {savingProfile ? <Spinner size={16} color="white" /> : 'Save changes'}
            </motion.button>
          </div>
        </form>
      </Section>

      {/* Security */}
      <Section title="Security">
        <form onSubmit={handlePasswordSubmit}>
          {[
            { key:'currentPassword', label:'Current password', ac:'current-password', show:showPw.cur, toggle:()=>setShowPw((v)=>({...v,cur:!v.cur})) },
            { key:'newPassword',     label:'New password',     ac:'new-password',     show:showPw.nw,  toggle:()=>setShowPw((v)=>({...v,nw:!v.nw})),  hint:'Min. 10 characters, must include uppercase and number' },
          ].map(({ key, label, ac, show, toggle, hint }) => (
            <Field key={key} label={label} hint={hint}>
              <div className="relative">
                <input className="form-input pr-10" type={show?'text':'password'}
                  autoComplete={ac} placeholder="••••••••••"
                  value={passwords[key]}
                  onChange={(e) => setPw((p) => ({...p,[key]:e.target.value}))} />
                <button type="button" onClick={toggle}
                  className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color:'var(--text-muted)' }}>
                  {show ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>
          ))}

          <div className="pt-5">
            <motion.button type="submit"
              disabled={savingPw || !passwords.currentPassword || !passwords.newPassword}
              whileHover={{ scale:1.02 }} whileTap={{ scale:0.98 }} className="btn-primary">
              {savingPw ? <Spinner size={16} color="white" /> : 'Update password'}
            </motion.button>
          </div>
        </form>
      </Section>

      {/* Privacy */}
      <Section title="Privacy">
        <Field label="Public profile" hint="Other users can find you by name">
          <Toggle checked={privacy.profileVisible}
            onChange={(e) => setPrivacy((p) => ({...p, profileVisible:e.target.checked}))}
            label={privacy.profileVisible ? 'Visible' : 'Hidden'} />
        </Field>
        {isDoctor && (
          <Field label="Show ratings" hint="Patients can see your star rating">
            <Toggle checked={privacy.ratingsVisible}
              onChange={(e) => setPrivacy((p) => ({...p, ratingsVisible:e.target.checked}))}
              label={privacy.ratingsVisible ? 'Public' : 'Hidden'} />
          </Field>
        )}
      </Section>

      {/* Account */}
      <Section title="Account">
        <div className="flex items-center justify-between py-4 border-b" style={{ borderColor:'var(--border)' }}>
          <div>
            <p className="text-sm font-medium" style={{ color:'var(--text-primary)' }}>Export my data</p>
            <p className="text-xs mt-0.5" style={{ color:'var(--text-muted)' }}>Download all your records and data as JSON</p>
          </div>
          <motion.button whileHover={{ scale:1.03 }} className="btn-secondary text-sm"
            onClick={() => toast.success("Export requested — you'll receive an email shortly")}>
            Request export
          </motion.button>
        </div>
        <div className="flex items-center justify-between pt-4">
          <div>
            <p className="text-sm font-medium" style={{ color:'#F87171' }}>Delete account</p>
            <p className="text-xs mt-0.5" style={{ color:'var(--text-muted)' }}>Permanently remove all your data</p>
          </div>
          <motion.button whileHover={{ scale:1.03 }} className="btn-ghost text-sm"
            style={{ color:'#F87171', borderColor:'rgba(248,113,113,0.25)' }}
            onClick={() => toast.error('Please contact support to delete your account')}>
            Delete
          </motion.button>
        </div>
      </Section>
    </PageTransition>
  );
}
