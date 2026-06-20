import { motion } from 'framer-motion';

// ── Variants ──────────────────────────────────────────────────
export const fadeUp = {
  initial:  { opacity: 0, y: 24 },
  animate:  { opacity: 1, y: 0,  transition: { duration: 0.48, ease: [0.22, 1, 0.36, 1] } },
  exit:     { opacity: 0, y: -12, transition: { duration: 0.22 } },
};

export const fadeIn = {
  initial:  { opacity: 0 },
  animate:  { opacity: 1, transition: { duration: 0.35 } },
  exit:     { opacity: 0, transition: { duration: 0.2 } },
};

export const slideInLeft = {
  initial:  { opacity: 0, x: -32 },
  animate:  { opacity: 1, x: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
  exit:     { opacity: 0, x: 32, transition: { duration: 0.22 } },
};

export const slideInRight = {
  initial:  { opacity: 0, x: 32 },
  animate:  { opacity: 1, x: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
};

export const scaleIn = {
  initial:  { opacity: 0, scale: 0.92 },
  animate:  { opacity: 1, scale: 1,  transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } },
  exit:     { opacity: 0, scale: 0.96, transition: { duration: 0.2 } },
};

export const staggerContainer = {
  animate:  { transition: { staggerChildren: 0.09, delayChildren: 0.12 } },
};

export const staggerItem = {
  initial:  { opacity: 0, y: 18 },
  animate:  { opacity: 1, y: 0, transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] } },
};

// ── Components ────────────────────────────────────────────────
export function PageTransition({ children, className = '' }) {
  return (
    <motion.div
      variants={fadeUp}
      initial="initial"
      animate="animate"
      exit="exit"
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerList({ children, className = '' }) {
  return (
    <motion.div
      variants={staggerContainer}
      initial="initial"
      animate="animate"
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '' }) {
  return (
    <motion.div variants={staggerItem} className={className}>
      {children}
    </motion.div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton ${className}`} />;
}

export function RevealOnScroll({ children, className = '', delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1], delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
