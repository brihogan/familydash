// What kind of step a badge step is — Learn, Action, Visit, Share or Earn — as
// a small coloured pill. The same kinds, colours and icons as the printed
// booklets (server/src/services/badgePrint/render.js, STEP_TYPES).
//
// The library classifies every step (know, make, go, do, social, media, meta);
// the app folds those into these five.

const TYPES = {
  learn:  { label: 'Learn',  c: '#1d4ed8', bg: '#eff6ff', dark: '#93c5fd',
    svg: 'M8 4.2C6.3 3 4.2 2.8 2 3.4v9.2c2.2-.6 4.3-.4 6 .8 1.7-1.2 3.8-1.4 6-.8V3.4c-2.2-.6-4.3-.4-6 .8zM8 4.2v9.2' },
  action: { label: 'Action', c: '#b45309', bg: '#fffbeb', dark: '#fcd34d',
    svg: 'M10.6 2.1a3.4 3.4 0 0 0-4 4.5L2.4 10.8a1.35 1.35 0 0 0 1.9 1.9l4.2-4.2a3.4 3.4 0 0 0 4.5-4l-2.1 2.1-1.9-.5-.5-1.9z' },
  visit:  { label: 'Visit',  c: '#be123c', bg: '#fff1f2', dark: '#fda4af',
    svg: 'M8 14.2s4.6-4.2 4.6-7.6a4.6 4.6 0 0 0-9.2 0c0 3.4 4.6 7.6 4.6 7.6z M9.7 6.5a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0z' },
  share:  { label: 'Share',  c: '#6d28d9', bg: '#f5f3ff', dark: '#c4b5fd',
    svg: 'M2 3h8.5v5.6H5.2L2 11z M12.4 5.6H14v6.6l-2.4-2H7.4V9.8' },
  earn:   { label: 'Earn',   c: '#0f766e', bg: '#f0fdfa', dark: '#5eead4',
    svg: 'M11.8 6a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 0 1 7.6 0z M5.7 9.1 4.6 14.3 8 12.6l3.4 1.7-1.1-5.2' },
};
const OF_MODE = { know: 'learn', media: 'learn', make: 'action', do: 'action', go: 'visit', social: 'share' };

/** The pill kind for a step: from its library kind, and "earn" for "Earn the X badge first". */
export function stepType(mode, text = '') {
  if (mode === 'meta') return /\bearn\b/i.test(text) ? 'earn' : null;
  return OF_MODE[mode] || null;
}

/**
 * @param {{ mode?: string|null, text?: string, compact?: boolean, className?: string }} props
 *   mode     the step's kind (know, make, go, do, social, media, meta)
 *   text     the step's words, to tell "earn a badge" from other bookkeeping
 *   compact  icon only (the label still read out and shown on hover)
 */
export default function StepTypePill({ mode, text = '', compact = false, className = '' }) {
  const t = TYPES[stepType(mode, text)];
  if (!t) return null;
  return (
    <span
      title={t.label}
      aria-label={t.label}
      className={`inline-flex items-center gap-1 shrink-0 rounded-full border text-[10px] font-bold uppercase tracking-wide leading-none ${compact ? 'p-1' : 'pl-1.5 pr-2 py-1'} ${className}`}
      style={{ color: t.c, background: t.bg, borderColor: `${t.c}33` }}
    >
      <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={t.svg} />
      </svg>
      {!compact && t.label}
    </span>
  );
}
