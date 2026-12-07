"use server";

import { revalidatePath } from "next/cache";
import { findMenu, verifySession } from "@/lib/dal";
import { simpanFu } from "@/lib/queries/cs";

export type FuState = { ok?: string; error?: string } | undefined;

/** Catat hasil follow up customer (Positif / Negatif + catatan). */
export async function simpanFuAction(_prev: FuState, fd: FormData): Promise<FuState> {
  const me = await verifySession();
  if (!(await findMenu("/cs/customer"))) return { error: "Anda tidak punya akses ke menu ini." };

  const hp = String(fd.get("hp") ?? "").trim();
  const hasil = fd.get("hasil");
  const keterangan = String(fd.get("keterangan") ?? "").trim().slice(0, 1000) || null;
  if (!hp) return { error: "Customer tidak valid." };
  if (hasil !== "1" && hasil !== "0") return { error: "Pilih respon customer: Positif atau Negatif." };

  const r = await simpanFu(hp, hasil, keterangan, me.user);
  if (!r) return { error: "Customer tidak ditemukan." };
  revalidatePath("/cs", "layout");
  revalidatePath("/");
  return { ok: `${r.nama}: ${hasil === "1" ? "Positif" : "Negatif"}${r.diganti ? " (hasil hari ini diganti)" : ""}.` };
}
