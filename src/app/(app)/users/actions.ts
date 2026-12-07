"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canManageUsers, findMenu, verifySession } from "@/lib/dal";
import { ROLE } from "@/lib/menu";
import {
  cekPassword,
  createJabatan,
  createUser,
  getJabatanList,
  getUser,
  hapusChannel,
  jabatanDipakai,
  kelompokAda,
  setKelompokAnggota,
  setUserStatus,
  simpanAnggota,
  tambahChannel,
  tambahKelompok,
  updateAkunSendiri,
  updateJabatan,
  updateUser,
  usernameDipakai,
  type Jenis,
} from "@/lib/queries/users";

export type FormState = { ok?: string; error?: string; fields?: Record<string, string> } | undefined;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const TANPA_AKSES = { error: "Hanya Super Admin yang bisa mengelola akun & jabatan." };

async function bolehKelola() {
  return !!(await findMenu("/users")) && (await canManageUsers());
}

function done(ok: string): FormState {
  revalidatePath("/users");
  return { ok };
}

function firstErrors(e: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const i of e.issues) {
    const k = String(i.path[0] ?? "");
    if (k && !fields[k]) fields[k] = i.message;
  }
  return { error: "Periksa kembali isian yang ditandai.", fields };
}

const Username = z
  .string()
  .min(1, "Username wajib diisi")
  .max(30, "Maksimal 30 karakter")
  .regex(/^\S+$/, "Username tidak boleh berisi spasi");
// Kolom pass di database hanya 30 karakter.
const Password = z.string().min(6, "Minimal 6 karakter").max(30, "Maksimal 30 karakter");

const UserSchema = z.object({
  nama_akun: z.string().min(1, "Nama akun wajib diisi").max(50, "Maksimal 50 karakter"),
  nama_panggung: z.string().max(80, "Maksimal 80 karakter"),
  kode_akun: z.string().max(80, "Maksimal 80 karakter"),
  ket_akun: z.string().min(1, "Pilih jabatan"),
  user: Username,
  st_akun: z.enum(["0", "1"]),
});

function readUser(fd: FormData) {
  return {
    nama_akun: str(fd, "nama_akun"),
    nama_panggung: str(fd, "nama_panggung"),
    kode_akun: str(fd, "kode_akun"),
    ket_akun: str(fd, "ket_akun"),
    user: str(fd, "user"),
    st_akun: str(fd, "st_akun") || "1",
  };
}

/** Tambah (tanpa id) atau ubah (dengan id) akun. */
export async function simpanUserAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await bolehKelola())) return TANPA_AKSES;
  const me = await verifySession();
  const id = Number(fd.get("id")) || 0;
  const password = String(fd.get("password") ?? "");

  const parsed = UserSchema.safeParse(readUser(fd));
  if (!parsed.success) return firstErrors(parsed.error);
  const u = parsed.data;
  if (!id || password) {
    const p = Password.safeParse(password);
    if (!p.success) return { error: "Periksa kembali isian yang ditandai.", fields: { password: p.error.issues[0].message } };
  }

  const jabatan = await getJabatanList();
  const target = id ? await getUser(id) : null;
  if (id && !target) return { error: "Akun tidak ditemukan." };
  // Jabatan harus dari daftar; akun lama boleh tetap memakai jabatan lamanya (mis. "develop").
  if (!jabatan.some((j) => j.nama === u.ket_akun) && u.ket_akun !== target?.ket_akun) {
    return { error: "Periksa kembali isian yang ditandai.", fields: { ket_akun: "Jabatan tidak dikenal" } };
  }
  if (await usernameDipakai(u.user, id || undefined)) {
    return { error: "Periksa kembali isian yang ditandai.", fields: { user: "Username sudah dipakai akun lain" } };
  }

  const data = { ...u, st_akun: Number(u.st_akun) };
  if (!target) {
    await createUser(data, password);
    return done(`Akun ${u.user} berhasil ditambahkan.`);
  }

  if (target.level_admin === ROLE.OPERATOR_SUPER_ADMIN && me.level !== ROLE.OPERATOR_SUPER_ADMIN) {
    return { error: "Akun level developer hanya bisa diubah oleh developer." };
  }
  // Akun sendiri tidak bisa dinonaktifkan dari sini.
  if (target.id === me.id) data.st_akun = 1;
  await updateUser(target.id, data, password ? password : null);
  return done(`Akun ${u.user} berhasil disimpan.`);
}

export async function ubahStatusAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await bolehKelola())) return TANPA_AKSES;
  const me = await verifySession();
  const target = await getUser(Number(fd.get("id")) || 0);
  if (!target) return { error: "Akun tidak ditemukan." };
  if (target.id === me.id) return { error: "Anda tidak bisa menonaktifkan akun sendiri." };
  if (target.level_admin === ROLE.OPERATOR_SUPER_ADMIN && me.level !== ROLE.OPERATOR_SUPER_ADMIN) {
    return { error: "Akun level developer hanya bisa diubah oleh developer." };
  }
  const aktif = fd.get("aktif") === "1";
  await setUserStatus(target.id, aktif);
  return done(`${target.user} ${aktif ? "diaktifkan" : "dinonaktifkan"}.`);
}

/** Setiap user yang login boleh mengganti username & password-nya sendiri (wajib isi password lama). */
export async function akunSayaAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await verifySession();
  const user = str(fd, "user");
  const lama = String(fd.get("password_lama") ?? "");
  const baru = String(fd.get("password_baru") ?? "");
  const ulang = String(fd.get("password_ulang") ?? "");

  const fields: Record<string, string> = {};
  const u = Username.safeParse(user);
  if (!u.success) fields.user = u.error.issues[0].message;
  if (baru) {
    const p = Password.safeParse(baru);
    if (!p.success) fields.password_baru = p.error.issues[0].message;
    else if (baru !== ulang) fields.password_ulang = "Tidak sama dengan password baru";
  }
  if (!lama) fields.password_lama = "Isi password saat ini";
  if (Object.keys(fields).length) return { error: "Periksa kembali isian yang ditandai.", fields };

  if (!(await cekPassword(me.id, lama))) {
    return { error: "Periksa kembali isian yang ditandai.", fields: { password_lama: "Password saat ini salah" } };
  }
  if (await usernameDipakai(user, me.id)) {
    return { error: "Periksa kembali isian yang ditandai.", fields: { user: "Username sudah dipakai akun lain" } };
  }
  await updateAkunSendiri(me.id, user, baru || null);
  revalidatePath("/akun");
  return done(baru ? "Username & password berhasil diganti." : "Username berhasil disimpan.");
}

// ---------------- Jabatan ----------------

const idList = (fd: FormData, k: string) =>
  [...new Set(fd.getAll(k).map(Number))].filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);

export async function simpanJabatanAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await bolehKelola())) return TANPA_AKSES;
  const id = Number(fd.get("id")) || 0;
  const nama = str(fd, "nama").replace(/\s+/g, " ");
  if (!nama) return { error: "Periksa kembali isian yang ditandai.", fields: { nama: "Nama jabatan wajib diisi" } };
  if (nama.length > 50) return { error: "Periksa kembali isian yang ditandai.", fields: { nama: "Maksimal 50 karakter" } };
  if (await jabatanDipakai(nama, id || undefined)) {
    return { error: "Periksa kembali isian yang ditandai.", fields: { nama: "Nama jabatan sudah ada" } };
  }
  const menu = idList(fd, "menu");
  const kelengkapan = idList(fd, "kelengkapan");
  if (id) {
    await updateJabatan(id, nama, menu, kelengkapan);
    return done(`Jabatan ${nama} berhasil disimpan.`);
  }
  await createJabatan(nama, menu, kelengkapan);
  return done(`Jabatan ${nama} berhasil ditambahkan.`);
}

// ---------------- Kelompok CS / ADV / Channel ----------------

const jenisOf = (fd: FormData): Jenis | null => {
  const j = fd.get("jenis");
  return j === "cs" || j === "adv" ? j : null;
};

/** Tambah nama kelompok — satu nama per baris (seperti form PHP). */
export async function tambahKelompokAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await bolehKelola())) return TANPA_AKSES;
  const jenis = jenisOf(fd);
  if (!jenis) return { error: "Jenis kelompok tidak dikenal." };
  const nama = [
    ...new Set(
      str(fd, "nama")
        .split(/\r?\n/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
  if (!nama.length) return { error: "Isi minimal satu nama kelompok." };
  if (nama.some((n) => n.length > 100)) return { error: "Nama kelompok maksimal 100 karakter." };
  const n = await tambahKelompok(jenis, nama);
  return done(n ? `${n} kelompok ditambahkan.` : "Semua nama kelompok sudah ada.");
}

export async function aturKelompokAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await bolehKelola())) return TANPA_AKSES;
  const jenis = jenisOf(fd);
  const id = Number(fd.get("id")) || 0;
  const kelompok = str(fd, "kelompok");
  if (!jenis || !id) return { error: "Data tidak valid." };
  if (kelompok && !(await kelompokAda(jenis, kelompok))) return { error: "Kelompok tidak dikenal." };
  await setKelompokAnggota(jenis, id, kelompok || null);
  return done("Tersimpan.");
}

export async function tambahAnggotaAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await bolehKelola())) return TANPA_AKSES;
  const jenis = jenisOf(fd);
  if (!jenis) return { error: "Jenis tidak dikenal." };
  const nama = str(fd, "nama").toUpperCase();
  const kelompok = str(fd, "kelompok");
  if (!nama || nama.length > 100) return { error: "Isi nama (maksimal 100 karakter).", fields: { nama: "Wajib diisi" } };
  if (!kelompok || !(await kelompokAda(jenis, kelompok))) return { error: "Pilih kelompok.", fields: { kelompok: "Pilih kelompok" } };
  const hasil = await simpanAnggota(jenis, nama, kelompok);
  return done(hasil === "baru" ? `${nama} ditambahkan ke ${kelompok}.` : `${nama} sudah ada — kelompoknya diubah ke ${kelompok}.`);
}

export async function tambahChannelAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await bolehKelola())) return TANPA_AKSES;
  const channel = str(fd, "channel").toUpperCase();
  const adv = str(fd, "adv");
  if (!channel || channel.length > 200) return { error: "Isi nama channel.", fields: { channel: "Wajib diisi" } };
  if (!adv || !(await kelompokAda("adv", adv))) return { error: "Pilih kelompok ADV.", fields: { adv: "Pilih kelompok ADV" } };
  const ok = await tambahChannel(channel, adv);
  return ok ? done(`${adv} ditambahkan ke channel ${channel}.`) : { error: `${adv} sudah ada di channel ${channel}.` };
}

export async function hapusChannelAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await bolehKelola())) return TANPA_AKSES;
  const id = Number(fd.get("id")) || 0;
  if (!id) return { error: "Data tidak valid." };
  await hapusChannel(id);
  return done("Dihapus dari channel.");
}
