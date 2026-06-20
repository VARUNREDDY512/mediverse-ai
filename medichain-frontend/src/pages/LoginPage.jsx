import { useState }           from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion }             from 'framer-motion';
import { useAuth }            from '@/context/AuthContext.jsx';
import { Logo, ThemeToggle, Spinner } from '@/components/ui/index.jsx';
import { fadeUp }             from '@/components/animations/index.jsx';
import { extractFieldErrors } from '@/utils/errorHandler.js';
import { ROUTES, getDefaultRouteForRole } from '@/utils/constants.js';
import toast                  from 'react-hot-toast';
import { Eye, EyeOff }        from 'lucide-react';

function AuthLayout({ children }) {
  return (
    <div className="min-h-screen flex" style={{ background: 'var(--bg-base)' }}>
      <div className="hidden lg:flex flex-1 relative overflow-hidden items-center justify-center"
        style={{ background: 'linear-gradient(135deg, #060E1E, #0A1628, #0F1F3D)' }}>
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 40% 50%, rgba(11,94,215,0.12), transparent 60%)' }} />
        <div className="relative z-10 text-center max-w-md px-8">
          <div className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-6"
            style={{ background: 'linear-gradient(135deg, #0B5ED7, #00D4FF)', boxShadow: '0 0 40px rgba(0,212,255,0.3)' }}>
            <svg viewBox="0 0 32 32" fill="none" className="w-10 h-10">
              <path d="M16 3L3 11v10l13 8 13-8V11L16 3z" stroke="white" strokeWidth="2" strokeLinejoin="round" fill="rgba(255,255,255,0.12)" />
              <path d="M16 13v10M11 15.5l5-2.5 5 2.5" stroke="white" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <h2 className="font-display font-bold text-3xl text-white mb-3">MediChain</h2>
          <p style={{ color:'rgba(255,255,255,0.55)' }} className="text-sm leading-relaxed">Your health records, encrypted and accessible only to you and doctors you trust.</p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-8">
            {['🔒 AES-256 Encrypted','⚕ Verified Doctors','🤖 AI-Powered'].map((s) => (
              <span key={s} className="text-xs px-3 py-1.5 rounded-full" style={{ background:'rgba(255,255,255,0.08)', color:'rgba(255,255,255,0.6)' }}>{s}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center px-6 relative">
        <div className="absolute top-4 right-4"><ThemeToggle /></div>
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login }    = useAuth();
  const navigate     = useNavigate();
  const location     = useLocation();
  const from         = location.state?.from;
  const [form, setForm]     = useState({ email:'', password:'' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault(); setErrors({}); setLoading(true);
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.fullName?.split(' ')[0] ?? 'there'}! 👋`);
      navigate(from ?? getDefaultRouteForRole(user.role), { replace: true });
    } catch (err) {
      const fe = extractFieldErrors(err);
      if (fe) setErrors(fe);
      if (err?.response?.status === 401) toast.error('Invalid email or password');
    } finally { setLoading(false); }
  }

  return (
    <AuthLayout>
      <motion.div variants={fadeUp} initial="initial" animate="animate">
        <div className="mb-8">
          <div className="mb-4 lg:hidden"><Logo /></div>
          <h1 className="font-display font-bold text-2xl mb-1" style={{ color:'var(--text-primary)' }}>Welcome back</h1>
          <p className="text-sm" style={{ color:'var(--text-muted)' }}>Sign in to your MediChain account</p>
        </div>
        <div className="glass-card p-7">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>Email</label>
              <input type="email" required autoComplete="email"
                className={`form-input ${errors.email?'border-red-500/60':''}`}
                placeholder="you@example.com" value={form.email}
                onChange={(e) => setForm((f) => ({...f,email:e.target.value}))} />
              {errors.email && <p className="text-xs text-red-400 mt-1">{errors.email}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>Password</label>
              <div className="relative">
                <input type={showPw?'text':'password'} required autoComplete="current-password"
                  className={`form-input pr-10 ${errors.password?'border-red-500/60':''}`}
                  placeholder="••••••••••" value={form.password}
                  onChange={(e) => setForm((f) => ({...f,password:e.target.value}))} />
                <button type="button" onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color:'var(--text-muted)' }}>
                  {showPw?<EyeOff size={15}/>:<Eye size={15}/>}
                </button>
              </div>
              {errors.password && <p className="text-xs text-red-400 mt-1">{errors.password}</p>}
            </div>
            <motion.button type="submit" disabled={loading}
              whileHover={{scale:1.02}} whileTap={{scale:0.98}} className="btn-primary w-full py-3.5 mt-2">
              {loading ? <Spinner size={18} color="white"/> : 'Sign in'}
            </motion.button>
          </form>
          <div className="mt-5 pt-5 text-center border-t" style={{ borderColor:'var(--border)' }}>
            <p className="text-sm" style={{ color:'var(--text-muted)' }}>
              New to MediChain?{' '}
              <Link to={ROUTES.REGISTER} style={{ color:'var(--accent-cyan)' }} className="font-semibold hover:underline">Create account</Link>
            </p>
          </div>
        </div>
      </motion.div>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate     = useNavigate();
  const [form, setForm]     = useState({ email:'', password:'', fullName:'', role:'patient', phone:'', specialization:'', licenseNumber:'' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const up = (k,v) => setForm((f) => ({...f,[k]:v}));

  async function handleSubmit(e) {
    e.preventDefault(); setErrors({}); setLoading(true);
    try {
      await register(form);
      toast.success('Account created! Welcome to MediChain 🎉');
      navigate(getDefaultRouteForRole(form.role));
    } catch (err) {
      const fe = extractFieldErrors(err);
      if (fe) setErrors(fe);
      else if (err?.response?.status === 409) setErrors({ email:'An account with this email already exists' });
    } finally { setLoading(false); }
  }

  return (
    <AuthLayout>
      <motion.div variants={fadeUp} initial="initial" animate="animate">
        <div className="mb-8">
          <div className="mb-4 lg:hidden"><Logo /></div>
          <h1 className="font-display font-bold text-2xl mb-1" style={{ color:'var(--text-primary)' }}>Create your account</h1>
          <p className="text-sm" style={{ color:'var(--text-muted)' }}>Free forever — no credit card needed</p>
        </div>
        <div className="glass-card p-7">
          <div className="flex gap-1 p-1 rounded-xl mb-5" style={{ background:'var(--bg-surface2)' }}>
            {['patient','doctor'].map((role) => (
              <motion.button key={role} type="button" whileTap={{scale:0.96}} onClick={() => up('role',role)}
                className="flex-1 py-2 rounded-lg text-sm font-semibold capitalize transition-all duration-200"
                style={form.role===role
                  ? { background:'linear-gradient(135deg,#0B5ED7,#00D4FF)',color:'#fff',boxShadow:'0 4px 12px rgba(11,94,215,0.3)' }
                  : { color:'var(--text-muted)' }}>
                {role==='patient'?'👤 Patient':'⚕ Doctor'}
              </motion.button>
            ))}
          </div>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {[
              {k:'fullName',label:'Full name',    type:'text', ph:'Priya Sharma',         ac:'name'},
              {k:'email',   label:'Email',         type:'email',ph:'you@example.com',      ac:'email'},
              {k:'phone',   label:'Phone (opt.)',  type:'tel',  ph:'+91 98765 43210',      ac:'tel', opt:true},
              ...(form.role === 'doctor' ? [
                {k:'specialization',label:'Specialization', type:'text', ph:'Cardiology', ac:'off'},
                {k:'licenseNumber', label:'License Number', type:'text', ph:'MCI-1234',   ac:'off'}
              ] : [])
            ].map(({k,label,type,ph,ac,opt}) => (
              <div key={k}>
                <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>{label}</label>
                <input type={type} autoComplete={ac} required={!opt}
                  className={`form-input ${errors[k]?'border-red-500/60':''}`}
                  placeholder={ph} value={form[k]} onChange={(e) => up(k,e.target.value)} />
                {errors[k] && <p className="text-xs text-red-400 mt-1">{errors[k]}</p>}
              </div>
            ))}
            <div>
              <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wider" style={{ color:'var(--text-muted)' }}>Password</label>
              <div className="relative">
                <input type={showPw?'text':'password'} required minLength={10} autoComplete="new-password"
                  className={`form-input pr-10 ${errors.password?'border-red-500/60':''}`}
                  placeholder="Min. 10 chars, uppercase + number" value={form.password}
                  onChange={(e) => up('password',e.target.value)} />
                <button type="button" onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color:'var(--text-muted)' }}>
                  {showPw?<EyeOff size={15}/>:<Eye size={15}/>}
                </button>
              </div>
              {errors.password && <p className="text-xs text-red-400 mt-1">{errors.password}</p>}
            </div>
            <motion.button type="submit" disabled={loading}
              whileHover={{scale:1.02}} whileTap={{scale:0.98}} className="btn-primary w-full py-3.5 mt-2">
              {loading ? <Spinner size={18} color="white"/> : `Create ${form.role} account`}
            </motion.button>
          </form>
          <div className="mt-5 pt-5 text-center border-t" style={{ borderColor:'var(--border)' }}>
            <p className="text-sm" style={{ color:'var(--text-muted)' }}>
              Already have an account?{' '}
              <Link to={ROUTES.LOGIN} style={{ color:'var(--accent-cyan)' }} className="font-semibold hover:underline">Sign in</Link>
            </p>
          </div>
        </div>
      </motion.div>
    </AuthLayout>
  );
}

export default LoginPage;
