import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";
import { query } from "@/lib/db";
import { decrypt, SESSION_COOKIE, type SessionPayload } from "@/lib/session";
import {
  ALLOWED_LEVELS,
  DASHBOARD_ITEM,
  MENU_CATALOG,
  ROLE,
  type MenuGroup,
  type MenuItem,
} from "@/lib/menu";

/**
 * Pastikan user sudah login. Dipakai di setiap halaman & aksi server.
 * Status akun, nama, level & jabatan dibaca ulang dari tabel admins, sehingga akun yang
 * dinonaktifkan atau dipindah jabatan langsung berlaku tanpa menunggu session habis.
 */
export const verifySession = cache(async (): Promise<SessionPayload> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await decrypt(token);
  if (!session) redirect("/login");
  const [akun] = await query<
    RowDataPacket & { user: string; nama_akun: string; st_akun: number; level_admin: number; ket_akun: string | null }
  >("SELECT user, nama_akun, st_akun, level_admin, ket_akun FROM admins WHERE id = ?", [session.id]);
  if (!akun || Number(akun.st_akun) === 0 || !ALLOWED_LEVELS.includes(Number(akun.level_admin))) redirect("/login");
  return {
    ...session,
    user: akun.user,
    nama: akun.nama_akun,
    level: Number(akun.level_admin),
    jabatan: akun.ket_akun ?? "",
  };
});

/** Boleh mengelola akun & jabatan: level 111, atau Operator (14) berjabatan "Super Admin" — sama dengan PHP. */
export async function canManageUsers() {
  const s = await verifySession();
  return s.level === ROLE.OPERATOR_SUPER_ADMIN || (s.level === ROLE.OPERATOR && s.jabatan === "Super Admin");
}

const m = (key: string) => MENU_CATALOG[key];

/** Menu per peran — mengikuti menu yang aktif di aplikasi PHP. */
export const getMenu = cache(async (): Promise<MenuGroup[]> => {
  const s = await verifySession();
  const home: MenuGroup = { title: null, items: [DASHBOARD_ITEM] };

  if (s.level === ROLE.CS) {
    return [
      { title: null, items: [DASHBOARD_ITEM, m("cs_transaksi")] },
      { title: "Data Customer", items: [m("cs_list_customer"), m("cs_rekap"), m("cs_performa")] },
    ];
  }

  if (s.level === ROLE.SUPER_USER) {
    return [
      { title: null, items: [DASHBOARD_ITEM, m("data_cover_area"), m("performa")] },
      { title: "Transaksi", items: [m("penyesuaian_top"), m("right"), m("jadwal_priode_bayar")] },
      { title: "Update Data", items: [m("google_sheets"), m("google_sheets_tracking")] },
      { title: "Pengaturan", items: [m("tambah_user")] },
    ];
  }

  // Operator (14 / 111): menu diatur per jabatan lewat fitur_akun + table_menu.
  const fitur = await query<RowDataPacket & { fitur_berapa: string | null }>(
    "SELECT fitur_berapa FROM fitur_akun WHERE level = ? LIMIT 1",
    [s.jabatan],
  );
  const ids = (fitur[0]?.fitur_berapa ?? "")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);

  const groups: MenuGroup[] = [home];
  if (ids.length) {
    const rows = await query<RowDataPacket & { id_button: string; nama_menu_induk: string | null }>(
      `SELECT tm.id_button, ti.nama_menu_induk
         FROM table_menu tm
         LEFT JOIN table_induk ti ON tm.induk = ti.id_induk
        WHERE tm.id_menu IN (?)
        ORDER BY ti.id_induk, tm.id_menu`,
      [ids],
    );
    for (const r of rows) {
      const item = MENU_CATALOG[r.id_button];
      if (!item) continue;
      if (!r.nama_menu_induk) {
        home.items.push(item);
        continue;
      }
      let g = groups.find((x) => x.title === r.nama_menu_induk);
      if (!g) groups.push((g = { title: r.nama_menu_induk, items: [] }));
      g.items.push(item);
    }
  }
  groups.push({ title: "Pengaturan", items: [m("tambah_user")] });
  return groups;
});

/** Halaman hanya boleh dibuka bila ada di menu user. */
export async function requireMenu(href: string): Promise<MenuItem> {
  const item = await findMenu(href);
  if (!item) notFound();
  return item;
}

/** Sama seperti requireMenu, tapi mengembalikan null (untuk route handler & server action). */
export async function findMenu(href: string): Promise<MenuItem | null> {
  const groups = await getMenu();
  return groups.flatMap((g) => g.items).find((i) => i.href === href) ?? null;
}

/** Tombol tambahan per jabatan (jabatan.kelengkapan_tombol → table_kelengkapan), mis. "Hapus Transaksi". */
export const KELENGKAPAN = { HAPUS_TRANSAKSI: 1 } as const;

export const getKelengkapan = cache(async (): Promise<Set<number>> => {
  const s = await verifySession();
  const rows = await query<RowDataPacket & { k: string | null }>(
    "SELECT kelengkapan_tombol AS k FROM jabatan WHERE nama_jabatan = ?",
    [s.jabatan],
  );
  const ids = rows
    .flatMap((r) => (r.k ?? "").split(","))
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return new Set(ids);
});

export async function canUse(kelengkapan: number) {
  return (await getKelengkapan()).has(kelengkapan);
}

/** Level 111 (Operator Super Admin / developer) punya fitur khusus, mis. klasifikasi customer. */
export async function isSuperAdmin() {
  return (await verifySession()).level === ROLE.OPERATOR_SUPER_ADMIN;
}
