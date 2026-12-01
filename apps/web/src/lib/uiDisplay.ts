/** Display helpers for badges and rate cards (no business-rule changes). */

export function formatUnreadBadgeCount(count: number): string | null {
  if (count <= 0) return null;
  if (count > 9) return '9+';
  return String(count);
}

export type RateTone = 'green' | 'amber' | 'red' | 'none';

/** Colour bands for completion / discipline percentages. Null = nothing to measure. */
export function rateTone(percent: number | null): RateTone {
  if (percent === null) return 'none';
  if (percent >= 90) return 'green';
  if (percent >= 70) return 'amber';
  return 'red';
}

export function rateToneTextClass(tone: RateTone): string {
  switch (tone) {
    case 'green':
      return 'text-emerald-600';
    case 'amber':
      return 'text-amber-600';
    case 'red':
      return 'text-rose-600';
    default:
      return 'text-slate-400';
  }
}

export function rateToneBadgeClass(tone: RateTone): string {
  switch (tone) {
    case 'green':
      return 'bg-emerald-100 text-emerald-800';
    case 'amber':
      return 'bg-amber-100 text-amber-800';
    case 'red':
      return 'bg-rose-100 text-rose-800';
    default:
      return 'bg-slate-100 text-slate-500';
  }
}

export function showDevTools(): boolean {
  return Boolean(import.meta.env.DEV) || import.meta.env.VITE_DEV_TOOLS === 'true';
}

export const SAFETY_BANNER_DISMISS_KEY = 'ssa_safety_banner_dismissed';
