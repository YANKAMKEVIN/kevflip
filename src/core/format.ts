/** Score avec espaces fines comme séparateur de milliers (style français). */
export function fmtScore(n: number): string {
  return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Durée en « 1 h 05 min » / « 12 min » / « 40 s ». */
export function fmtDuration(sec: number): string {
  const s = Math.floor(sec);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${String(m % 60).padStart(2, '0')} min`;
}
