import { motion, AnimatePresence } from 'framer-motion';
import { Link }                    from 'react-router-dom';
import { useThemeStore }           from '@/store/themeStore';
import { ROUTES }                  from '@/utils/constants.js';
import { Sun, Moon }               from 'lucide-react';
import clsx                        from 'clsx';

// ── Theme toggle button ───────────────────────────────────────
export function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useThemeStore();
  return (
    <motion.button
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      onClick={toggleTheme}
      className={clsx(
        'w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200 border',
        'border-[var(--border)] hover:border-[var(--border-bright)]',
        'bg-[var(--bg-surface2)] hover:bg-[var(--accent-glow)]',
        className
      )}
      aria-label="Toggle theme"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={theme}
          initial={{ rotate: -90, opacity: 0 }}
          animate={{ rotate: 0,   opacity: 1 }}
          exit={{ rotate: 90, opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {theme === 'dark'
            ? <Sun  size={16} className="text-[var(--accent-cyan)]" />
            : <Moon size={16} className="text-[var(--accent-blue)]" />
          }
        </motion.div>
      </AnimatePresence>
    </motion.button>
  );
}

// ── Logo mark ─────────────────────────────────────────────────
export function Logo({ size = 'md' }) {
  const sizes = { sm: 'h-7', md: 'h-8', lg: 'h-10' };
  return (
    <Link to={ROUTES.HOME} className="flex items-center gap-2.5 group cursor-pointer select-none" aria-label="Go to home">
      <div className={clsx(
        'aspect-square rounded-xl flex items-center justify-center',
        'bg-gradient-to-br from-brand-blue to-brand-cyan',
        'shadow-glow-blue transition-transform duration-200 group-hover:scale-105 group-hover:shadow-[0_0_28px_rgba(0,212,255,0.25)]',
        sizes[size]
      )}
        style={{ padding: '6px' }}
      >
        <svg viewBox="0 0 20 20" fill="none" className="w-full h-full">
          <path d="M10 2L2 7v6l8 5 8-5V7L10 2z" stroke="white" strokeWidth="1.5" strokeLinejoin="round" fill="rgba(255,255,255,0.12)" />
          <path d="M10 8v8M7 9.5l3-1.5 3 1.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
      <span
        className="font-display font-bold tracking-tight"
        style={{
          fontSize: size === 'lg' ? '22px' : size === 'md' ? '18px' : '15px',
          color: 'var(--text-primary)',
        }}
      >
        Medi<span className="gradient-text">Chain</span>
      </span>
    </Link>
  );
}

// ── Spinner ───────────────────────────────────────────────────
export function Spinner({ size = 20, color = 'var(--accent-cyan)' }) {
  return (
    <motion.svg
      width={size} height={size}
      viewBox="0 0 20 20"
      animate={{ rotate: 360 }}
      transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
    >
      <circle cx="10" cy="10" r="8" fill="none" stroke={color} strokeWidth="2.5" strokeOpacity="0.2" />
      <path d="M10 2a8 8 0 018 8" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
    </motion.svg>
  );
}

// ── Empty state ───────────────────────────────────────────────
export function EmptyState({ icon, title, description, action }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-20 text-center"
    >
      {icon && (
        <div className="w-16 h-16 rounded-2xl glass-card flex items-center justify-center text-3xl mb-5">
          {icon}
        </div>
      )}
      <p className="font-display font-semibold text-lg text-[var(--text-primary)] mb-2">{title}</p>
      {description && <p className="text-sm text-[var(--text-muted)] max-w-xs">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

// ── Status badge ──────────────────────────────────────────────
const STATUS_CLASSES = {
  confirmed: 'badge-green', pending: 'badge-amber', cancelled: 'badge-red',
  completed: 'badge-blue',  approved: 'badge-green', revoked: 'badge-red',
  failed: 'badge-red',      complete: 'badge-green', processing: 'badge-amber',
};

export function StatusBadge({ status, label }) {
  return (
    <span className={clsx('badge capitalize', STATUS_CLASSES[status] ?? 'badge-blue')}>
      {label ?? status?.replace('_', ' ')}
    </span>
  );
}

// ── Section header ────────────────────────────────────────────
export function SectionHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={clsx('flex items-start justify-between gap-4 mb-6', className)}>
      <div>
        <h1 className="font-display font-bold text-2xl text-[var(--text-primary)]">{title}</h1>
        {subtitle && <p className="text-sm text-[var(--text-muted)] mt-1">{subtitle}</p>}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
}

// ── Stat card ─────────────────────────────────────────────────
export function StatCard({ icon: Icon, label, value, trend, color = 'blue', onClick }) {
  const colorMap = {
    blue:  { bg: 'rgba(11,94,215,0.12)',  border: 'rgba(11,94,215,0.25)',  text: '#60A5FA' },
    cyan:  { bg: 'rgba(0,212,255,0.1)',   border: 'rgba(0,212,255,0.25)',  text: '#00D4FF' },
    green: { bg: 'rgba(16,185,129,0.1)',  border: 'rgba(16,185,129,0.2)',  text: '#34D399' },
    amber: { bg: 'rgba(245,158,11,0.1)',  border: 'rgba(245,158,11,0.2)',  text: '#FCD34D' },
  };
  const c = colorMap[color] ?? colorMap.blue;

  return (
    <motion.div
      whileHover={{ y: -4, scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="glass-card p-5 cursor-pointer"
      style={{ background: `linear-gradient(135deg, ${c.bg}, transparent)`, borderColor: c.border }}
    >
      <div className="flex items-start justify-between mb-3">
        {Icon && (
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: c.bg, border: `1px solid ${c.border}` }}>
            <Icon size={18} style={{ color: c.text }} />
          </div>
        )}
        {trend !== undefined && (
          <span className={clsx('text-xs font-medium', trend >= 0 ? 'text-green-400' : 'text-red-400')}>
            {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
          </span>
        )}
      </div>
      <p className="font-display font-bold text-2xl" style={{ color: 'var(--text-primary)' }}>{value}</p>
      <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{label}</p>
    </motion.div>
  );
}
