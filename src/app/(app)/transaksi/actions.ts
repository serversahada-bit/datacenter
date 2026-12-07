"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { canUse, findMenu, KELENGKAPAN, verifySession } from "@/lib/dal";
import { hapusTransaksi } from "@/lib/queries/transaksi";

export type HapusState = { error?: string } | undefined;

export async function hapusTransaksiAction(_prev: HapusState, formData: FormData): Promise<HapusState> {
  await verifySession();
  if (!(await findMenu("/transaksi")) || !(await canUse(KELENGKAPAN.HAPUS_TRANSAKSI))) {
    return { error: "Jabatan Anda tidak memiliki izin menghapus transaksi." };
  }
  const kode = String(formData.get("kode") ?? "").trim();
  if (!kode || kode.length > 30) return { error: "Kode booking tidak valid." };

  const n = await hapusTransaksi(kode);
  if (n === 0) return { error: "Transaksi tidak ditemukan atau sudah dihapus." };

  revalidatePath("/transaksi");
  redirect("/transaksi?dihapus=" + encodeURIComponent(kode));
}
