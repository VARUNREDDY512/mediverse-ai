import { Suspense, useEffect, useRef, lazy } from 'react';
import { Link }                               from 'react-router-dom';
import { motion, useScroll, useTransform }    from 'framer-motion';
import { Logo, ThemeToggle }                  from '@/components/ui';
import { RevealOnScroll }                     from '@/components/animations';
import { Shield, Brain, Clock, Globe, Lock, Zap } from 'lucide-react';

const DNAScene = lazy(() => import('@/components/3d/DNAScene'));

// ── Particle field ────────────────────────────────────────────
function ParticleField() {
  const canvasRef = useRef();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let raf;
    const particles = [];
    const resize = () => { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; };
    resize();
    window.addEventListener('resize', resize);

    for (let i = 0; i < 80; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.5 + 0.5,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -Math.random() * 0.4 - 0.1,
        o: Math.random(),
        color: Math.random() > 0.5 ? '11,94,215' : '0,212,255',
      });
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach((p) => {
        p.x  += p.vx;
        p.y  += p.vy;
        p.o  += 0.004;
        const alpha = (Math.sin(p.o) * 0.5 + 0.5) * 0.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.color},${alpha})`;
        ctx.fill();
        if (p.y < -10) { p.y = canvas.height + 10; p.x = Math.random() * canvas.width; }
        if (p.x < -10 || p.x > canvas.width + 10) p.vx *= -1;
      });

      // Connection lines
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx   = particles[i].x - particles[j].x;
          const dy   = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 100) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(11,94,215,${(1 - dist / 100) * 0.15})`;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    }
    draw();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
}

// ── Feature card ──────────────────────────────────────────────
function FeatureCard({ icon: Icon, title, desc, color = 'blue' }) {
  const colors = {
    blue:  'rgba(11,94,215,0.12)', cyan:  'rgba(0,212,255,0.1)',
    green: 'rgba(16,185,129,0.1)', amber: 'rgba(245,158,11,0.1)',
  };
  return (
    <motion.div
      whileHover={{ y: -6, scale: 1.02 }}
      className="glass-card p-6 group cursor-default"
    >
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
        style={{ background: colors[color] }}
      >
        <Icon size={20} style={{ color: color === 'blue' ? '#60A5FA' : color === 'cyan' ? '#00D4FF' : color === 'green' ? '#34D399' : '#FCD34D' }} />
      </div>
      <h3 className="font-display font-semibold text-base mb-2" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h3>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>{desc}</p>
    </motion.div>
  );
}

const FEATURES = [
  { icon: Lock,   color: 'blue',  title: 'AES-256 Encrypted',    desc: 'Every field encrypted end-to-end. Your data never leaves without your permission.' },
  { icon: Brain,  color: 'cyan',  title: 'AI-Powered OCR',        desc: 'Automatically scan prescriptions, transcribe consultations in 12 Indian languages.' },
  { icon: Shield, color: 'green', title: 'Doctor Access Control', desc: 'Grant and revoke doctor access to specific records with one click.' },
  { icon: Clock,  color: 'amber', title: 'Treatment Versioning',  desc: 'Every update is preserved as an immutable version — full audit trail.' },
  { icon: Globe,  color: 'blue',  title: 'Multilingual',          desc: 'Hindi, Tamil, Telugu, Kannada and 8 more Indian languages fully supported.' },
  { icon: Zap,    color: 'cyan',  title: 'Instant Insights',      desc: 'AI-generated treatment summaries with clinical flags and drug interactions.' },
];

const STATS = [
  { value: '2,400+', label: 'Verified Doctors' },
  { value: '50,000+', label: 'Patients' },
  { value: '1.2M+', label: 'Prescriptions Scanned' },
  { value: '12',  label: 'Languages Supported' },
];

export default function LandingPage() {
  const { scrollY } = useScroll();
  const heroOpacity = useTransform(scrollY, [0, 400], [1, 0.3]);
  const heroY       = useTransform(scrollY, [0, 400], [0, -60]);

  return (
    <div style={{ background: 'var(--bg-base)' }} className="min-h-screen overflow-x-hidden">
      {/* ── Navbar ── */}
      <motion.nav
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0,   opacity: 1 }}
        transition={{ duration: 0.45 }}
        className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 md:px-12 py-4 border-b"
        style={{ background: 'var(--bg-glass-2)', backdropFilter: 'blur(14px)', borderColor: 'var(--border)' }}
      >
        <Logo />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link to="/login">
            <button className="btn-ghost text-sm py-2 px-4">Sign in</button>
          </Link>
          <Link to="/register">
            <button className="btn-primary text-sm py-2 px-5">Get started</button>
          </Link>
        </div>
      </motion.nav>

      {/* ── Hero ── */}
      <section className="relative min-h-screen flex flex-col lg:flex-row items-center pt-20 overflow-hidden">
        {/* Particle background */}
        <div className="absolute inset-0">
          <ParticleField />
          {/* Radial glow */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(ellipse at center, rgba(11,94,215,0.06) 0%, transparent 70%)' }}
          />
        </div>

        {/* Left: copy */}
        <motion.div
          style={{ opacity: heroOpacity, y: heroY }}
          className="flex-1 relative z-10 px-6 md:px-12 lg:px-20 py-16 lg:py-0"
        >
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border mb-6"
            style={{ background: 'rgba(0,212,255,0.08)', borderColor: 'rgba(0,212,255,0.25)' }}
          >
            <span className="notif-dot" />
            <span className="text-xs font-medium font-mono uppercase tracking-wider" style={{ color: 'var(--accent-cyan)' }}>
              India's #1 healthcare record platform
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.55 }}
            className="font-display font-extrabold text-5xl md:text-6xl xl:text-7xl leading-[1.07] text-balance mb-6"
            style={{ color: 'var(--text-primary)' }}
          >
            Healthcare Records.
            <br />
            <span className="gradient-text">Powered by AI.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.42, duration: 0.5 }}
            className="text-lg md:text-xl leading-relaxed max-w-lg mb-8"
            style={{ color: 'var(--text-secondary)' }}
          >
            Store encrypted medical records, grant time-limited doctor access, and let AI scan
            prescriptions in Hindi, Tamil, Telugu and more.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.52 }}
            className="flex flex-wrap gap-3"
          >
            <Link to="/register">
              <button className="btn-primary text-base px-8 py-3.5">
                Start for free →
              </button>
            </Link>
            <Link to="/login">
              <button className="btn-secondary text-base px-8 py-3.5">Sign in</button>
            </Link>
          </motion.div>

          {/* Social proof */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.7 }}
            className="mt-6 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            Trusted by 50,000+ patients · No credit card required
          </motion.p>
        </motion.div>

        {/* Right: 3D scene */}
        <div className="flex-1 w-full h-[500px] lg:h-screen relative z-10">
          <Suspense fallback={
            <div className="w-full h-full flex items-center justify-center" style={{ color: 'var(--text-muted)' }}>
              <div className="text-center">
                <div className="w-16 h-16 rounded-full border-2 border-[var(--accent-blue)] border-t-[var(--accent-cyan)] animate-spin mx-auto mb-4" />
                <p className="text-sm font-mono">Loading 3D scene…</p>
              </div>
            </div>
          }>
            <DNAScene />
          </Suspense>
        </div>
      </section>

      {/* ── Stats ── */}
      <section className="relative z-10 max-w-5xl mx-auto px-6 md:px-12 pb-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="grid grid-cols-2 md:grid-cols-4 gap-px overflow-hidden rounded-2xl border"
          style={{ borderColor: 'var(--border)' }}
        >
          {STATS.map((s) => (
            <div key={s.label} className="p-6 text-center" style={{ background: 'var(--bg-surface)' }}>
              <p className="font-display font-bold text-3xl gradient-text mb-1">{s.value}</p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{s.label}</p>
            </div>
          ))}
        </motion.div>
      </section>

      {/* ── Features ── */}
      <section className="max-w-6xl mx-auto px-6 md:px-12 pb-24">
        <RevealOnScroll className="text-center mb-14">
          <h2 className="font-display font-bold text-4xl mb-4" style={{ color: 'var(--text-primary)' }}>
            Everything your health needs
          </h2>
          <p className="max-w-xl mx-auto" style={{ color: 'var(--text-muted)' }}>
            A complete healthcare platform — private, intelligent, and built around patient control.
          </p>
        </RevealOnScroll>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f, i) => (
            <RevealOnScroll key={f.title} delay={i * 0.07}>
              <FeatureCard {...f} />
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* ── CTA ── */}
      <RevealOnScroll className="max-w-3xl mx-auto px-6 md:px-12 pb-24">
        <div
          className="rounded-2xl p-[1px]"
          style={{ background: 'linear-gradient(135deg, #0B5ED7, #00D4FF)' }}
        >
          <div className="rounded-2xl px-8 py-14 text-center"
            style={{ background: 'var(--bg-surface)', backdropFilter: 'blur(12px)' }}>
            <h2 className="font-display font-bold text-3xl mb-4" style={{ color: 'var(--text-primary)' }}>
              Take control of your health records
            </h2>
            <p className="mb-8" style={{ color: 'var(--text-secondary)' }}>
              Join 50,000+ patients managing their health on MediChain.
            </p>
            <Link to="/register">
              <button className="btn-primary text-base px-10 py-4">
                Create free account
              </button>
            </Link>
          </div>
        </div>
      </RevealOnScroll>

      {/* ── Footer ── */}
      <footer className="border-t px-6 md:px-12 py-8" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Logo size="sm" />
          <p className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
            © 2026 MediChain · Built for India
          </p>
        </div>
      </footer>
    </div>
  );
}
