"use client";
// Small motion helpers. Framer Motion loads lazily (LazyMotion), so it is not in the first page download,
// and every helper renders a plain element when the visitor has "reduce motion" turned on.
import { LazyMotion, m, AnimatePresence, useReducedMotion } from "framer-motion";

const features = () => import("framer-motion").then((mod) => mod.domAnimation);
const EASE = [0.22, 1, 0.36, 1];

export { AnimatePresence, m };

export function MotionScope({ children }) {
  return <LazyMotion features={features}>{children}</LazyMotion>;
}

// Fades and rises into place. Use delay to stagger a list.
export function Reveal({ children, delay = 0, y = 10, className, style, role, id }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className} style={style} role={role} id={id}>{children}</div>;
  return (
    <LazyMotion features={features}>
      <m.div className={className} style={style} role={role} id={id} initial={{ opacity: 0, y }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38, delay, ease: EASE }}>{children}</m.div>
    </LazyMotion>
  );
}

// A little spring, for status chips and banners that should feel like they arrived.
export function Pop({ children, delay = 0, className, style, role }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className} style={style} role={role}>{children}</div>;
  return (
    <LazyMotion features={features}>
      <m.div className={className} style={style} role={role} initial={{ opacity: 0, scale: 0.94, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 420, damping: 26, delay }}>{children}</m.div>
    </LazyMotion>
  );
}

// For lists where rows come and go: new rows ease in, removed rows fold away.
// Wrap the list in <Presence> and each row in <Row key=...>.
export function Presence({ children }) {
  return <LazyMotion features={features}><AnimatePresence initial={false}>{children}</AnimatePresence></LazyMotion>;
}
export function Row({ children, className, style }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className} style={style}>{children}</div>;
  return (
    <m.div layout="position" className={className} style={style}
      initial={{ opacity: 0, y: 8, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -24, scale: 0.98, transition: { duration: 0.22, ease: EASE } }}
      transition={{ duration: 0.3, ease: EASE }}>{children}</m.div>
  );
}
