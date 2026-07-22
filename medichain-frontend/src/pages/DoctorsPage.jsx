// ─────────────────────────────────────────────────────────────
// DoctorsPage — includes DoctorProfilePage, AppointmentBookPage, AppointmentsPage
// ─────────────────────────────────────────────────────────────
import { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence }          from 'framer-motion';
import { doctorsApi, appointmentsApi }      from '@/services/api';
import { useAuthStore }                     from '@/store/authStore';
import { PageTransition, StaggerList, StaggerItem, Skeleton } from '@/components/animations';
import { SectionHeader, StatusBadge, EmptyState, Spinner } from '@/components/ui';
import { Search, Star, Clock, Calendar, Users, GitBranch, ShieldCheck, Upload, Sparkles } from 'lucide-react';
import { format, isPast }                   from 'date-fns';
import toast                                from 'react-hot-toast';

const SPECS = ['All','General Practice','Cardiology','Dermatology','Neurology','Orthopedics','Pediatrics','Psychiatry','Gynecology','ENT'];

function DoctorCard({ doc }) {
  return (
    <Link to={`/doctors/${doc.id}`}>
      <motion.div
        whileHover={{ y:-6, boxShadow:'0 16px 40px rgba(11,94,215,0.14)' }}
        whileTap={{ scale:0.98 }}
        className="glass-card p-5 h-full flex flex-col cursor-pointer"
        style={{ background: 'var(--bg-surface)' }}
      >
        <div className="flex items-start gap-4 mb-4">
          <div className="w-14 h-14 rounded-2xl flex-shrink-0 flex items-center justify-center font-display font-bold text-xl text-white"
            style={{ background: 'linear-gradient(135deg, #0B5ED7, #00D4FF)', boxShadow: '0 10px 24px rgba(11,94,215,0.18)' }}>
            {(doc.fullName ?? 'D')[0]}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-display font-semibold truncate" style={{ color:'var(--text-primary)' }}>
              Dr. {doc.fullName}
            </p>
            <p className="text-xs mt-0.5 font-medium" style={{ color:'var(--accent-cyan)' }}>{doc.specialization}</p>
            <div className="flex items-center gap-1 mt-1">
              <Star size={12} className="fill-amber-400 text-amber-400" />
              <span className="text-xs" style={{ color:'var(--text-muted)' }}>
                {doc.avgRating?.toFixed(1) ?? '—'} ({doc.totalRatings ?? 0})
              </span>
            </div>
          </div>
          {doc.licenseVerified && <span className="badge badge-green text-[10px]">✓ Verified</span>}
        </div>

        <div className="flex items-center gap-4 text-xs mt-auto pt-3 border-t" style={{ borderColor:'var(--border)', color:'var(--text-muted)' }}>
          {doc.yearsExperience && <span className="flex items-center gap-1"><Clock size={11}/> {doc.yearsExperience} yrs</span>}
          {doc.consultationFee && <span className="ml-auto font-semibold" style={{ color:'var(--text-primary)' }}>₹{doc.consultationFee}</span>}
        </div>

        <motion.div initial={{ opacity:0 }} whileHover={{ opacity:1 }}
            className="mt-3 pt-3 border-t text-center text-xs font-semibold" style={{ borderColor:'var(--border)', color:'var(--accent-cyan)' }}>
          Book appointment →
        </motion.div>
      </motion.div>
    </Link>
  );
}

export function DoctorsPage() {
  const [docs, setDocs]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [spec, setSpec]     = useState('All');

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      const p = {};
      if (search)       p.name = search;
      if (spec !== 'All') p.specialization = spec;
      const r = await doctorsApi.list(p);
      setDocs(r.data.data ?? []);
    } catch { setDocs([]); }
    finally { setLoading(false); }
  }, [search, spec]);

  useEffect(() => { fetch(); }, [fetch]);

  return (
    <PageTransition className="page-section">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card relative overflow-hidden p-6 md:p-8 mb-6"
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: 'radial-gradient(circle at 18% 18%, rgba(0,212,255,0.12), transparent 28%), radial-gradient(circle at 86% 10%, rgba(11,94,215,0.14), transparent 30%), linear-gradient(135deg, var(--bg-surface), var(--bg-surface2))',
          }}
        />
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em]" style={{ color: 'var(--accent-cyan)' }}>
              <Sparkles size={12} />
              <span>Find care</span>
            </div>
            <h1 className="mt-3 font-display font-bold text-3xl md:text-4xl" style={{ color: 'var(--text-primary)' }}>
              Choose a specialist with confidence
            </h1>
            <p className="mt-3 text-sm md:text-base leading-7" style={{ color: 'var(--text-secondary)' }}>
              Browse verified specialists, compare ratings, and book the right appointment without the usual medical portal friction.
            </p>
          </div>
        </div>
      </motion.div>

      <SectionHeader title="Doctor Directory" subtitle="Browse verified specialists and book appointments" />

      {/* Search + filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color:'var(--text-muted)' }} />
          <input className="form-input pl-10" placeholder="Search by name…"
            value={search} onChange={(e) => { setSearch(e.target.value); }} />
        </div>
        <select className="form-input sm:w-52" value={spec} onChange={(e) => setSpec(e.target.value)}
          style={{ background:'var(--bg-surface2)' }}>
          {SPECS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Spec pills */}
      <div className="flex flex-wrap gap-2 mb-8">
        {SPECS.map((s) => (
          <motion.button key={s} whileHover={{ scale:1.05 }} whileTap={{ scale:0.95 }}
            onClick={() => setSpec(s)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-200"
            style={spec===s
              ? { background:'linear-gradient(135deg,#0B5ED7,#00D4FF)', color:'#fff' }
              : { background:'var(--bg-surface2)', color:'var(--text-muted)', border:'1px solid var(--border)' }}>
            {s}
          </motion.button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div key="sk" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1,2,3,4,5,6].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
          </motion.div>
        ) : docs.length === 0 ? (
          <EmptyState key="empty" icon="⚕" title="No doctors found"
            action={<button onClick={() => { setSearch(''); setSpec('All'); }} className="btn-secondary text-sm">Clear filters</button>} />
        ) : (
          <StaggerList key="grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {docs.map((d) => <StaggerItem key={d.id}><DoctorCard doc={d} /></StaggerItem>)}
          </StaggerList>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}

// ─────────────────────────────────────────────────────────────
// DoctorProfilePage
// ─────────────────────────────────────────────────────────────

export function DoctorProfilePage() {
  const { id } = useParams();
  const [doctor, setDoctor]   = useState(null);
  const [ratings, setRatings] = useState([]);
  const [slots, setSlots]     = useState([]);
  const [date, setDate]       = useState(() => new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);

  useEffect(() => {
    Promise.all([doctorsApi.getOne(id), doctorsApi.getRatings(id)])
      .then(([d, r]) => { setDoctor(d.data.data); setRatings(r.data.data ?? []); })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!doctor) return;
    setSlotsLoading(true);
    doctorsApi.availability(id, date)
      .then((r) => setSlots(r.data.data?.slots ?? []))
      .catch(() => setSlots([]))
      .finally(() => setSlotsLoading(false));
  }, [id, doctor, date]);

  if (loading) return <PageTransition className="page-section"><Skeleton className="h-64 rounded-2xl" /></PageTransition>;
  if (!doctor) return <PageTransition className="page-section"><EmptyState icon="⚕" title="Doctor not found" /></PageTransition>;

  return (
    <PageTransition className="page-section max-w-4xl">
      {/* Profile card */}
          <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
        className="glass-card p-7 mb-6 relative overflow-hidden" style={{ background: 'var(--bg-surface)' }}>
        <div className="absolute top-0 right-0 w-64 h-64 rounded-full pointer-events-none"
          style={{ background:'radial-gradient(ellipse at center, rgba(0,212,255,0.06), transparent 70%)' }} />
        <div className="flex flex-col sm:flex-row items-start gap-6">
          <motion.div initial={{scale:0.8}} animate={{scale:1}} transition={{type:'spring',stiffness:300}}
            className="w-20 h-20 rounded-2xl flex-shrink-0 flex items-center justify-center text-white font-display font-bold text-3xl"
            style={{ background:'linear-gradient(135deg,#0B5ED7,#00D4FF)', boxShadow:'0 0 30px rgba(0,212,255,0.3)' }}>
            {(doctor.fullName ?? 'D')[0]}
          </motion.div>
          <div className="flex-1">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="font-display font-bold text-2xl" style={{ color:'var(--text-primary)' }}>
                  Dr. {doctor.fullName}
                </h1>
                <p className="font-medium mt-0.5" style={{ color:'var(--accent-cyan)' }}>{doctor.specialization}</p>
                {doctor.hospitalAffiliation && <p className="text-xs mt-1" style={{ color:'var(--text-muted)' }}>🏥 {doctor.hospitalAffiliation}</p>}
              </div>
              <div className="flex flex-col items-end gap-2">
                {doctor.licenseVerified && <span className="badge badge-green">✓ License verified</span>}
                {doctor.consultationFee && (
                  <span className="font-display font-bold text-xl" style={{ color:'var(--text-primary)' }}>
                    ₹{doctor.consultationFee}<span className="text-xs font-sans font-normal ml-1" style={{ color:'var(--text-muted)' }}>/visit</span>
                  </span>
                )}
              </div>
            </div>
            {/* Rating stars */}
            <div className="flex items-center gap-2 mt-3">
              <div className="flex gap-0.5">
                {[1,2,3,4,5].map((i) => (
                  <motion.span key={i} initial={{scale:0}} animate={{scale:1}} transition={{delay:i*0.05,type:'spring'}}
                    className="text-lg">{i <= Math.round(doctor.avgRating ?? 0) ? '★' : '☆'}
                  </motion.span>
                ))}
              </div>
              <span className="font-display font-bold text-xl" style={{ color:'var(--text-primary)' }}>{doctor.avgRating?.toFixed(1) ?? '—'}</span>
              <span className="text-sm" style={{ color:'var(--text-muted)' }}>({doctor.totalRatings ?? 0} reviews)</span>
            </div>
            {doctor.bio && <p className="text-sm leading-relaxed mt-4 pt-4 border-t" style={{ borderColor:'var(--border)', color:'var(--text-secondary)' }}>{doctor.bio}</p>}
          </div>
        </div>
      </motion.div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Availability */}
        <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{delay:0.15}} className="glass-card p-6" style={{ background: 'var(--bg-surface)' }}>
          <h2 className="font-display font-semibold text-lg mb-4" style={{ color:'var(--text-primary)' }}>Book appointment</h2>
          <div className="mb-4">
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>Select date</label>
            <input type="date" className="form-input font-mono"
              value={date} min={new Date().toISOString().split('T')[0]}
              onChange={(e) => setDate(e.target.value)} />
          </div>
          {slotsLoading ? (
            <div className="grid grid-cols-3 gap-2">{[1,2,3,4,5,6].map((i) => <Skeleton key={i} className="h-9 rounded-lg" />)}</div>
          ) : slots.length === 0 ? (
            <p className="text-sm text-center py-6" style={{ color:'var(--text-muted)' }}>No slots available on this date.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 max-h-52 overflow-y-auto scrollbar-thin">
              {slots.map((slot, i) => (
                <Link key={i} to={`/doctors/${id}/book`} state={{ date, time: slot.time, doctor }}>
                  <motion.button whileHover={{ scale:1.05 }} whileTap={{ scale:0.95 }}
                    disabled={!slot.available}
                    className="w-full py-2 rounded-lg text-xs font-mono transition-all duration-200"
                    style={slot.available
                      ? { background:'rgba(11,94,215,0.12)', color:'#60A5FA', border:'1px solid rgba(11,94,215,0.25)' }
                      : { background:'var(--bg-surface2)', color:'var(--text-muted)', textDecoration:'line-through' }}>
                    {new Date(slot.time).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}
                  </motion.button>
                </Link>
              ))}
            </div>
          )}
        </motion.div>

        {/* Reviews */}
        <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{delay:0.22}} className="glass-card p-6" style={{ background: 'var(--bg-surface)' }}>
          <h2 className="font-display font-semibold text-lg mb-4" style={{ color:'var(--text-primary)' }}>
            Reviews <span className="text-sm font-sans font-normal" style={{ color:'var(--text-muted)' }}>({ratings.length})</span>
          </h2>
          {ratings.length === 0 ? (
            <EmptyState icon="⋆" title="No reviews yet" />
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto scrollbar-thin">
              {ratings.map((r) => (
                <motion.div key={r.id} whileHover={{ x:3 }}
                  className="p-3 rounded-xl" style={{ background:'var(--bg-surface2)', border:'1px solid var(--border)' }}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex gap-0.5">{[1,2,3,4,5].map((i)=><span key={i} className="text-xs">{i<=r.rating?'★':'☆'}</span>)}</div>
                    <span className="text-[11px] font-mono" style={{ color:'var(--text-muted)' }}>{format(new Date(r.created_at),'MMM d, yyyy')}</span>
                  </div>
                  {r.review && <p className="text-xs leading-relaxed" style={{ color:'var(--text-secondary)' }}>{r.review}</p>}
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </PageTransition>
  );
}

// ─────────────────────────────────────────────────────────────
// AppointmentBookPage  — confirmation modal
// ─────────────────────────────────────────────────────────────

function ConfirmModal({ appt, onDone }) {
  return (
    <motion.div initial={{opacity:0}} animate={{opacity:1}}
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background:'rgba(6,14,30,0.85)', backdropFilter:'blur(10px)' }}>
      <motion.div initial={{scale:0.8,opacity:0,y:24}} animate={{scale:1,opacity:1,y:0}}
        transition={{type:'spring',stiffness:260,damping:20}}
        className="glass-card p-8 max-w-sm w-full text-center">
        {/* Check circle */}
        <motion.div initial={{scale:0}} animate={{scale:1}} transition={{delay:0.15,type:'spring',stiffness:400}}
          className="w-16 h-16 rounded-full mx-auto mb-5 flex items-center justify-center"
          style={{ background:'linear-gradient(135deg,#0B5ED7,#00D4FF)', boxShadow:'0 0 30px rgba(0,212,255,0.4)' }}>
          <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </motion.div>
        <motion.h2 initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
          className="font-display font-bold text-2xl mb-2" style={{ color:'var(--text-primary)' }}>
          Appointment booked!
        </motion.h2>
        <motion.p initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.32}}
          className="text-sm mb-6" style={{ color:'var(--text-muted)' }}>
          Your request has been sent to the doctor for confirmation.
        </motion.p>
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.38}}
          className="p-4 rounded-xl mb-6 text-left space-y-2" style={{ background:'var(--bg-surface2)' }}>
          <div className="flex justify-between text-sm">
            <span style={{ color:'var(--text-muted)' }}>Status</span>
            <StatusBadge status={appt?.status} />
          </div>
          <div className="flex justify-between text-sm">
            <span style={{ color:'var(--text-muted)' }}>Date</span>
            <span className="font-mono text-xs" style={{ color:'var(--text-primary)' }}>
              {appt?.scheduled_at ? format(new Date(appt.scheduled_at),'MMM d, yyyy · h:mm a') : '—'}
            </span>
          </div>
        </motion.div>
        <motion.button initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.45}}
          whileHover={{scale:1.02}} whileTap={{scale:0.98}}
          onClick={onDone} className="btn-primary w-full">View appointments →</motion.button>
      </motion.div>
    </motion.div>
  );
}

export function AppointmentBookPage() {
  const { state }   = useLocation();
  const navigate    = useNavigate();
  const { user }    = useAuthStore();
  const doctor      = state?.doctor;
  const [form, setForm] = useState({
    doctorId: doctor?.id ?? '',
    scheduledAt: state?.time ?? `${state?.date ?? new Date().toISOString().split('T')[0]}T09:00`,
    durationMins: 30,
    appointmentType: 'in_person',
    reason: '',
  });
  const [loading, setLoading]   = useState(false);
  const [confirmed, setConfirmed] = useState(null);
  const up = (k,v) => setForm((f) => ({ ...f, [k]:v }));

  async function submit(e) {
    e.preventDefault();
    if (!form.reason.trim()) { toast.error('Please describe your reason for visit'); return; }
    setLoading(true);
    try {
      const res = await appointmentsApi.book({ ...form, scheduledAt: new Date(form.scheduledAt).toISOString() });
      setConfirmed(res.data.data);
    } catch (err) { toast.error(err.response?.data?.error ?? 'Booking failed'); }
    finally { setLoading(false); }
  }

  return (
    <PageTransition className="page-section max-w-xl">
      <AnimatePresence>{confirmed && <ConfirmModal appt={confirmed} onDone={() => navigate('/appointments')} />}</AnimatePresence>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-6 mb-6"
        style={{ background: 'var(--bg-surface)' }}
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-white"
            style={{ background: 'linear-gradient(135deg,#0B5ED7,#00D4FF)' }}>
            <Sparkles size={16} />
          </div>
          <div>
            <h1 className="font-display font-bold text-3xl" style={{ color:'var(--text-primary)' }}>Book appointment</h1>
            {doctor && <p className="text-sm mt-1" style={{ color:'var(--text-muted)' }}>with <span style={{ color:'var(--accent-cyan)' }}>Dr. {doctor.fullName}</span>{doctor.specialization && ` · ${doctor.specialization}`}</p>}
          </div>
        </div>
      </motion.div>

      <div className="glass-card p-7" style={{ background: 'var(--bg-surface)' }}>
        <form onSubmit={submit} className="space-y-5">
          {/* Type toggle */}
          <div>
            <label className="block text-xs font-semibold mb-2 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>Appointment type</label>
            <div className="flex gap-2">
              {['in_person','teleconsult'].map((t) => (
                <motion.button key={t} type="button" whileTap={{scale:0.96}} onClick={() => up('appointmentType',t)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 border"
                  style={form.appointmentType===t
                    ? { background:'linear-gradient(135deg,#0B5ED7,#00D4FF)', color:'#fff', border:'none' }
                    : { background:'var(--bg-surface2)', color:'var(--text-muted)', borderColor:'var(--border)' }}>
                  {t==='in_person' ? '🏥 In-person' : '💻 Teleconsult'}
                </motion.button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>Date & time</label>
            <input type="datetime-local" className="form-input font-mono"
              value={form.scheduledAt} min={new Date().toISOString().slice(0,16)}
              onChange={(e) => up('scheduledAt',e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>Duration</label>
            <select className="form-input" value={form.durationMins} onChange={(e) => up('durationMins',parseInt(e.target.value))}>
              {[15,30,45,60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>Reason for visit</label>
            <textarea className="form-input resize-none" rows={3} required placeholder="Describe your symptoms or reason…"
              value={form.reason} onChange={(e) => up('reason',e.target.value)} />
          </div>
          {doctor?.consultationFee && (
            <div className="flex items-center justify-between p-4 rounded-xl" style={{ background:'var(--bg-surface2)' }}>
              <span className="text-sm" style={{ color:'var(--text-muted)' }}>Consultation fee</span>
              <span className="font-display font-bold text-xl" style={{ color:'var(--text-primary)' }}>₹{doctor.consultationFee}</span>
            </div>
          )}
          <motion.button type="submit" disabled={loading} whileHover={{scale:1.02}} whileTap={{scale:0.98}} className="btn-primary w-full py-4 text-base">
            {loading ? <Spinner size={18} color="white" /> : 'Confirm booking'}
          </motion.button>
        </form>
      </div>
    </PageTransition>
  );
}

// ─────────────────────────────────────────────────────────────
// AppointmentsPage
// ─────────────────────────────────────────────────────────────

export function AppointmentsPage() {
  const { user }          = useAuthStore();
  const [appts, setAppts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState('upcoming');

  useEffect(() => {
    appointmentsApi.list({ page:1 }).then((r) => setAppts(r.data.data ?? [])).catch(()=>setAppts([])).finally(()=>setLoading(false));
  }, []);

  function updateStatus(id, status) { setAppts((p) => p.map((a) => a.id===id ? {...a,status} : a)); }

  const filtered = appts.filter((a) => {
    if (filter==='upcoming')  return ['pending','confirmed'].includes(a.status);
    if (filter==='past')      return ['completed','no_show'].includes(a.status);
    if (filter==='cancelled') return a.status==='cancelled';
    return true;
  });

  return (
    <PageTransition className="page-section">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card relative overflow-hidden p-6 md:p-8 mb-6"
      >
        <div className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(circle at 18% 18%, rgba(0,212,255,0.10), transparent 28%), radial-gradient(circle at 82% 10%, rgba(11,94,215,0.12), transparent 30%)' }} />
        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em]" style={{ color: 'var(--accent-cyan)' }}>Schedule</p>
            <h1 className="mt-3 font-display font-bold text-3xl" style={{ color:'var(--text-primary)' }}>Appointments</h1>
            <p className="text-sm mt-2" style={{ color:'var(--text-secondary)' }}>{appts.length} total · A clearer view of past, upcoming, and cancelled visits</p>
          </div>
          {user?.role==='patient' && <Link to="/doctors"><button className="btn-primary text-sm">+ Book new</button></Link>}
        </div>
      </motion.div>

      <SectionHeader title="Appointments" subtitle={`${appts.length} total`} />

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl mb-6 w-fit" style={{ background:'var(--bg-surface2)' }}>
        {['upcoming','past','cancelled','all'].map((tab) => (
          <motion.button key={tab} whileTap={{scale:0.96}} onClick={() => setFilter(tab)}
            className="px-4 py-1.5 rounded-lg text-sm capitalize font-semibold transition-all duration-200"
            style={filter===tab ? { background:'linear-gradient(135deg,#0B5ED7,#00D4FF)', color:'#fff' } : { color:'var(--text-muted)' }}>
            {tab}
          </motion.button>
        ))}
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 gap-4">{[1,2,3,4].map((i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Calendar size={22} style={{ color:'var(--accent-blue)' }} />}
          title={`No ${filter} appointments`}
          action={filter==='upcoming' ? <Link to="/doctors"><button className="btn-secondary text-sm">Find a doctor</button></Link> : null} />
      ) : (
        <AnimatePresence mode="popLayout">
          <div className="grid md:grid-cols-2 gap-4">
            {filtered.map((appt) => (
              <AppointmentCard key={appt.id} appt={appt} userRole={user?.role} onStatusChange={updateStatus} />
            ))}
          </div>
        </AnimatePresence>
      )}
    </PageTransition>
  );
}

function AppointmentCard({ appt, userRole, onStatusChange }) {
  const [acting, setActing] = useState(false);
  const date   = new Date(appt.scheduled_at);
  const isPastAppt = isPast(date);
  const isDoctor   = userRole === 'doctor';

  async function changeStatus(status) {
    setActing(true);
    try { await appointmentsApi.updateStatus(appt.id,{status}); onStatusChange(appt.id,status); toast.success(`Appointment ${status}`); }
    catch (err) { toast.error(err.response?.data?.error ?? 'Failed'); }
    finally { setActing(false); }
  }

  return (
    <motion.div layout initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,scale:0.96}}
      whileHover={{y:-3}} className="glass-card p-5" style={{ background: 'var(--bg-surface)' }}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <StatusBadge status={appt.status} />
            <span className="text-xs capitalize" style={{ color:'var(--text-muted)' }}>{appt.appointment_type?.replace('_',' ')}</span>
          </div>
          <p className="font-display font-semibold" style={{ color:'var(--text-primary)' }}>{format(date,'EEEE, MMMM d, yyyy')}</p>
          <p className="text-sm font-mono mt-0.5" style={{ color:'var(--accent-cyan)' }}>{format(date,'h:mm a')}</p>
        </div>
        <span className="text-xs font-mono" style={{ color:'var(--text-muted)' }}>{appt.duration_mins} min</span>
      </div>
      {appt.reason && <p className="text-sm leading-relaxed mb-4 pt-3 border-t" style={{ borderColor:'var(--border)', color:'var(--text-secondary)' }}>{appt.reason}</p>}
      {!isPastAppt && appt.status !== 'cancelled' && appt.status !== 'completed' && (
        <div className="flex gap-2 pt-3 border-t" style={{ borderColor:'var(--border)' }}>
          {isDoctor && appt.status==='pending' && (
            <motion.button whileTap={{scale:0.96}} disabled={acting} onClick={()=>changeStatus('confirmed')}
              className="btn-primary text-xs px-4 py-1.5">✓ Confirm</motion.button>
          )}
          {isDoctor && appt.status==='confirmed' && (
            <motion.button whileTap={{scale:0.96}} disabled={acting} onClick={()=>changeStatus('completed')}
              className="btn-primary text-xs px-4 py-1.5">✓ Complete</motion.button>
          )}
          <motion.button whileTap={{scale:0.96}} disabled={acting} onClick={()=>changeStatus('cancelled')}
            className="btn-ghost text-xs px-4 py-1.5" style={{ color:'#F87171', borderColor:'rgba(248,113,113,0.25)' }}>
            Cancel
          </motion.button>
        </div>
      )}
    </motion.div>
  );
}
