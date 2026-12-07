import "server-only";
import { cache } from "react";
import type { RowDataPacket } from "mysql2";
import { query } from "@/lib/db";

type V = RowDataPacket & { v: string };

const distinct = (sql: string) => query<V>(sql).then((r) => r.map((x) => x.v));

/** Pilihan filter di halaman transaksi. Data kecil, cukup dimuat sekali per request. */
export const getTransaksiOptions = cache(async () => {
  const [cs, adv, kelompokCs, kelompokAdv, channel, produk] = await Promise.all([
    distinct(
      "SELECT DISTINCT TRIM(nama_cs) AS v FROM data_cs WHERE TRIM(COALESCE(nama_cs,'')) <> '' AND nama_cs NOT LIKE '#%' ORDER BY v",
    ),
    distinct(
      "SELECT DISTINCT TRIM(nama_adv) AS v FROM data_adv WHERE TRIM(COALESCE(nama_adv,'')) <> '' AND nama_adv NOT LIKE '#%' ORDER BY v",
    ),
    distinct(
      "SELECT DISTINCT TRIM(jenis_kelompok_cs) AS v FROM data_cs WHERE TRIM(COALESCE(jenis_kelompok_cs,'')) <> '' ORDER BY v",
    ),
    distinct(
      "SELECT DISTINCT TRIM(jenis_kelompok_adv) AS v FROM data_adv WHERE TRIM(COALESCE(jenis_kelompok_adv,'')) <> '' ORDER BY v",
    ),
    distinct(
      "SELECT DISTINCT TRIM(kelompok_channel) AS v FROM data_channel WHERE TRIM(COALESCE(kelompok_channel,'')) <> '' ORDER BY v",
    ),
    distinct(
      "SELECT DISTINCT TRIM(nama_produk) AS v FROM data_produk WHERE TRIM(COALESCE(nama_produk,'')) NOT IN ('', '-', '1') ORDER BY v",
    ),
  ]);
  return { cs, adv, kelompokCs, kelompokAdv, channel, produk };
});

export type TransaksiOptions = Awaited<ReturnType<typeof getTransaksiOptions>>;

/** Nama status paket asli → ringkas (tabel data_st_paket), kunci huruf besar. */
export const getStatusRingkasMap = cache(async () => {
  const rows = await query<RowDataPacket & { asli: string; ringkas: string }>(
    "SELECT nama_asli_st_paket AS asli, nama_ringkas_st_paket AS ringkas FROM data_st_paket",
  );
  return new Map(rows.map((r) => [String(r.asli).trim().toUpperCase(), String(r.ringkas).trim()]));
});

export function statusRingkas(map: Map<string, string>, status: string | null | undefined) {
  const s = (status ?? "").trim();
  if (!s) return null;
  return map.get(s.toUpperCase()) ?? s;
}
