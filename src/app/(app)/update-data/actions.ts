"use server";

import { revalidatePath } from "next/cache";
import { canManageUsers, findMenu, verifySession } from "@/lib/dal";
import {
  DEF_SYNC,
  isJenisSync,
  simpanPengaturan,
  SyncError,
  tarikSekarang,
  type HasilTarik,
} from "@/lib/sheet-sync/sync";
import { parseJam } from "@/lib/sheet-sync/jadwal";
import { parseSheetId, readSheet, SheetError } from "@/lib/google-sheets";
import { imporSheetTransaksi, type RingkasanImpor } from "@/lib/import/transaksi-sheet";
import { imporSheetTracking, TRACKING_RANGE, type RingkasanTracking } from "@/lib/import/tracking-sheet";
import {
  FORMAT_EKSPEDISI,
  FormatError,
  imporExcelEkspedisi,
  type Ekspedisi,
  type RingkasanExcel,
} from "@/lib/import/excel-ekspedisi";

const MENU_SHEETS = "/update-data/google-sheets";
const MENU_TRACKING = "/update-data/sheets-tracking";
const MAKS_FILE = 20 * 1024 * 1024;

export type SheetState<T> = { link: string; tab: string; error?: string; hasil?: T } | undefined;
export type ExcelState = { error?: string; hasil?: RingkasanExcel; waktu?: number } | undefined;

function pesanError(e: unknown) {
  if (e instanceof SheetError || e instanceof FormatError || e instanceof SyncError) return e.message;
  console.error("[impor]", e);
  return "Terjadi kesalahan saat memproses data. Tidak ada data yang disimpan.";
}

function bacaForm(formData: FormData) {
  const link = String(formData.get("link") ?? "").trim().slice(0, 500);
  const tab = String(formData.get("tab") ?? "").trim().slice(0, 100);
  const simpan = formData.get("mode") === "simpan";
  return { link, tab, simpan };
}

async function prosesSheet<T>(
  menu: string,
  formData: FormData,
  range: string,
  jalankan: (sheet: Awaited<ReturnType<typeof readSheet>>, opts: { simpan: boolean; operator: string }) => Promise<T>,
): Promise<SheetState<T>> {
  const session = await verifySession();
  const { link, tab, simpan } = bacaForm(formData);
  if (!(await findMenu(menu))) return { link, tab, error: "Anda tidak punya akses ke menu ini." };

  const id = parseSheetId(link);
  if (!id) return { link, tab, error: "Link Google Sheets tidak valid. Salin link dari address bar browser." };
  if (!tab) return { link, tab, error: "Isi nama tab (sheet) yang mau dibaca." };

  try {
    const sheet = await readSheet(id, tab, range);
    const hasil = await jalankan(sheet, { simpan, operator: session.nama || session.user });
    if (simpan) revalidatePath("/", "layout");
    return { link, tab: sheet.tab, hasil };
  } catch (e) {
    return { link, tab, error: pesanError(e) };
  }
}

/** Google Sheets transaksi → data_transaksi + data_customer. mode=pratinjau hanya menghitung. */
export async function sheetTransaksiAction(
  _prev: SheetState<RingkasanImpor>,
  formData: FormData,
): Promise<SheetState<RingkasanImpor>> {
  return prosesSheet(MENU_SHEETS, formData, "A1:BK", imporSheetTransaksi);
}

/** Google Sheets tracking → tabel tracking. */
export async function sheetTrackingAction(
  _prev: SheetState<RingkasanTracking>,
  formData: FormData,
): Promise<SheetState<RingkasanTracking>> {
  return prosesSheet(MENU_TRACKING, formData, TRACKING_RANGE, imporSheetTracking);
}

// ---------- Tarik otomatis (khusus Super Admin) ----------

export type PengaturanSyncState = { error?: string; ok?: boolean; waktu?: number } | undefined;
export type TarikState = { error?: string; hasil?: HasilTarik; waktu?: number } | undefined;

/** Jenis dari form + cek hak: punya menu-nya dan Super Admin. */
async function cekAksesSync(formData: FormData) {
  const jenis = String(formData.get("jenis") ?? "");
  if (!isJenisSync(jenis)) return { error: "Jenis tidak dikenal." } as const;
  const [menu, superAdmin] = await Promise.all([findMenu(DEF_SYNC[jenis].menu), canManageUsers()]);
  if (!menu || !superAdmin) return { error: "Hanya Super Admin yang bisa mengatur tarik otomatis." } as const;
  return { jenis } as const;
}

export async function simpanPengaturanSyncAction(
  _prev: PengaturanSyncState,
  formData: FormData,
): Promise<PengaturanSyncState> {
  const session = await verifySession();
  const akses = await cekAksesSync(formData);
  if ("error" in akses) return { error: akses.error };
  try {
    await simpanPengaturan(
      akses.jenis,
      {
        link: String(formData.get("link") ?? "").slice(0, 500),
        tab: String(formData.get("tab") ?? "").slice(0, 100),
        jam: parseJam(String(formData.get("jam") ?? "")),
        aktif: formData.get("aktif") === "1",
      },
      session.nama || session.user,
    );
    revalidatePath("/", "layout");
    return { ok: true, waktu: Date.now() };
  } catch (e) {
    return { error: pesanError(e) };
  }
}

export async function tarikSekarangAction(_prev: TarikState, formData: FormData): Promise<TarikState> {
  const session = await verifySession();
  const akses = await cekAksesSync(formData);
  if ("error" in akses) return { error: akses.error };
  try {
    const hasil = await tarikSekarang(akses.jenis, session.nama || session.user);
    revalidatePath("/", "layout"); // status baru juga memengaruhi tanda merah di sidebar
    return { hasil, waktu: Date.now() };
  } catch (e) {
    return { error: pesanError(e) };
  }
}

/** Upload Excel pembayaran dari ekspedisi → excel_ninja_express (status lunas transaksi). */
export async function uploadExcelAction(_prev: ExcelState, formData: FormData): Promise<ExcelState> {
  const session = await verifySession();
  if (!(await findMenu(MENU_SHEETS))) return { error: "Anda tidak punya akses ke menu ini." };

  const jenis = String(formData.get("jenis") ?? "") as Ekspedisi;
  if (!(jenis in FORMAT_EKSPEDISI)) return { error: "Ekspedisi tidak dikenal." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Pilih file Excel terlebih dulu." };
  if (file.size > MAKS_FILE) return { error: "File terlalu besar (maksimal 20 MB)." };
  if (!/\.xlsx$/i.test(file.name)) return { error: "File harus berformat .xlsx." };

  try {
    const hasil = await imporExcelEkspedisi(
      jenis,
      { name: file.name, buffer: await file.arrayBuffer() },
      session.nama || session.user,
    );
    revalidatePath("/", "layout");
    return { hasil, waktu: Date.now() };
  } catch (e) {
    return { error: pesanError(e) };
  }
}
