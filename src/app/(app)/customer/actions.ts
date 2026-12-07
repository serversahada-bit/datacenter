"use server";

import { revalidatePath } from "next/cache";
import { findMenu, isSuperAdmin, verifySession } from "@/lib/dal";
import { countBelumKlasifikasi, klasifikasiOtomatis, setKlasifikasi } from "@/lib/queries/customer";

export type KlasState = { ok?: string; error?: string } | undefined;

async function izin() {
  await verifySession();
  return !!(await findMenu("/customer")) && (await isSuperAdmin());
}

export async function ubahKlasifikasiAction(_prev: KlasState, formData: FormData): Promise<KlasState> {
  if (!(await izin())) return { error: "Hanya Operator Super Admin yang bisa mengubah klasifikasi." };
  const id = Number(formData.get("id"));
  const klas = String(formData.get("klasifikasi") ?? "");
  if (!Number.isInteger(id) || id <= 0) return { error: "Customer tidak valid." };
  if (!["", "1", "2", "3"].includes(klas)) return { error: "Klasifikasi tidak valid." };

  await setKlasifikasi(id, klas || null);
  revalidatePath("/customer", "layout");
  return { ok: "Klasifikasi tersimpan." };
}

export async function klasifikasiOtomatisAction(): Promise<KlasState> {
  if (!(await izin())) return { error: "Hanya Operator Super Admin yang bisa menjalankan klasifikasi." };
  const n = await klasifikasiOtomatis();
  const sisa = await countBelumKlasifikasi();
  revalidatePath("/customer", "layout");
  const catatan = sisa
    ? ` ${sisa.toLocaleString("id-ID")} customer belum bisa diklasifikasi karena repeat order (RO)-nya kosong — atur manual.`
    : "";
  return {
    ok:
      (n === 0 && !sisa
        ? "Semua customer sudah punya klasifikasi."
        : `${n.toLocaleString("id-ID")} customer berhasil diklasifikasi.`) + catatan,
  };
}
