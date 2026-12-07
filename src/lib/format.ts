const nf = new Intl.NumberFormat("id-ID");

export function formatNumber(n: number) {
  return nf.format(n);
}

export function formatRupiah(n: number) {
  return "Rp " + nf.format(Math.round(n));
}

/** Rupiah ringkas: Rp 1,29 M · Rp 245 jt · Rp 12 rb */
export function formatRupiahCompact(n: number) {
  const abs = Math.abs(n);
  const fmt = (v: number, digits: number) =>
    new Intl.NumberFormat("id-ID", { maximumFractionDigits: digits }).format(v);
  if (abs >= 1e12) return `Rp ${fmt(n / 1e12, 2)} T`;
  if (abs >= 1e9) return `Rp ${fmt(n / 1e9, 2)} M`;
  if (abs >= 1e6) return `Rp ${fmt(n / 1e6, 1)} jt`;
  if (abs >= 1e3) return `Rp ${fmt(n / 1e3, 0)} rb`;
  return `Rp ${fmt(n, 0)}`;
}

/** Angka sumbu grafik (tanpa "Rp"): 1,2 M · 45 jt · 800 rb */
export function formatAxisCompact(n: number) {
  const fmt = (v: number) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(v);
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${fmt(n / 1e9)} M`;
  if (abs >= 1e6) return `${fmt(n / 1e6)} jt`;
  if (abs >= 1e3) return `${fmt(n / 1e3)} rb`;
  return fmt(n);
}

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function formatMonth(value: string) {
  const [y, m] = value.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "2026-11-05" → "5 Nov 2026" */
export function formatDate(value: string | null | undefined) {
  if (!value || value.startsWith("0000")) return "—";
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return value;
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}

/** Perubahan persen terhadap pembanding; null bila pembanding 0. */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}
