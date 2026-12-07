// Pengelompokan status paket dari tabel tracking (nilainya beragam antar ekspedisi).

export type StatusGroup = "selesai" | "retur" | "proses" | "kosong";

const SELESAI = ["completed", "selesai", "sampai tujuan", "delivered", "finish"];
const RETUR = [
  "returned to sender",
  "dibatalkan",
  "retur",
  "cancelled",
  "cancellation",
  "delivered (return delivery)",
  "gagal",
  "shipped_back_success",
  "in cancel",
];

export function statusGroup(status: string | null | undefined): StatusGroup {
  const s = (status ?? "").trim().toLowerCase();
  if (!s) return "kosong";
  if (SELESAI.includes(s)) return "selesai";
  if (RETUR.includes(s)) return "retur";
  return "proses";
}

/** Potongan SQL untuk filter kelompok status (kolom: t.status_paket). Nilai dikirim sebagai parameter. */
export function statusGroupSql(group: StatusGroup): { sql: string; params: unknown[] } {
  const col = "LOWER(TRIM(COALESCE(t.status_paket, '')))";
  switch (group) {
    case "selesai":
      return { sql: `${col} IN (?)`, params: [SELESAI] };
    case "retur":
      return { sql: `${col} IN (?)`, params: [RETUR] };
    case "kosong":
      return { sql: `${col} = ''`, params: [] };
    case "proses":
      return { sql: `${col} <> '' AND ${col} NOT IN (?) AND ${col} NOT IN (?)`, params: [SELESAI, RETUR] };
  }
}

export const STATUS_GROUP_LABEL: Record<StatusGroup, string> = {
  selesai: "Selesai",
  proses: "Dalam proses",
  retur: "Retur / batal",
  kosong: "Belum ada tracking",
};
