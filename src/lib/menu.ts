// Definisi menu aplikasi. Dipakai di server (hak akses) dan di sidebar (tampilan).
// Kunci `id_button` sama dengan kolom table_menu.id_button di aplikasi PHP lama,
// supaya pengaturan fitur per jabatan (tabel fitur_akun) tetap berlaku.

export type IconKey =
  | "dashboard"
  | "users"
  | "activity"
  | "receipt"
  | "truck"
  | "files"
  | "sheet"
  | "map-pin"
  | "user-cog"
  | "list"
  | "clipboard";

export type MenuItem = {
  key: string;
  title: string;
  href: string;
  icon: IconKey;
  /** Tahap migrasi di mana halaman ini dibangun */
  tahap: number;
};

export type MenuGroup = {
  /** null = menu tanpa induk (tampil langsung) */
  title: string | null;
  items: MenuItem[];
};

export const MENU_CATALOG: Record<string, MenuItem> = {
  data_cover_area: { key: "data_cover_area", title: "Customer", href: "/customer", icon: "users", tahap: 2 },
  performa: { key: "performa", title: "Performa", href: "/performa", icon: "activity", tahap: 2 },
  penyesuaian_top: { key: "penyesuaian_top", title: "List Transaksi", href: "/transaksi", icon: "receipt", tahap: 3 },
  right: { key: "right", title: "Tracking Transaksi", href: "/tracking", icon: "truck", tahap: 3 },
  jadwal_priode_bayar: { key: "jadwal_priode_bayar", title: "File Upload", href: "/file-upload", icon: "files", tahap: 4 },
  google_sheets: { key: "google_sheets", title: "Google Sheets", href: "/update-data/google-sheets", icon: "sheet", tahap: 4 },
  google_sheets_tracking: { key: "google_sheets_tracking", title: "Sheets Tracking", href: "/update-data/sheets-tracking", icon: "map-pin", tahap: 4 },
  tambah_user: { key: "tambah_user", title: "Data User", href: "/users", icon: "user-cog", tahap: 5 },

  // Menu khusus CS (level 117)
  cs_transaksi: { key: "cs_transaksi", title: "Transaksi", href: "/cs/transaksi", icon: "receipt", tahap: 5 },
  cs_list_customer: { key: "cs_list_customer", title: "List Customer", href: "/cs/customer", icon: "list", tahap: 5 },
  cs_rekap: { key: "cs_rekap", title: "Rekap Aktivitas", href: "/cs/rekap", icon: "clipboard", tahap: 5 },
  cs_performa: { key: "cs_performa", title: "Performa Harian", href: "/cs/performa", icon: "activity", tahap: 5 },
};

export const DASHBOARD_ITEM: MenuItem = {
  key: "dashboard",
  title: "Dashboard",
  href: "/",
  icon: "dashboard",
  tahap: 0,
};

/** Level akun yang boleh masuk aplikasi baru. */
export const ROLE = {
  SUPER_USER: 11,
  OPERATOR: 14,
  OPERATOR_SUPER_ADMIN: 111,
  CS: 117,
} as const;

export const ALLOWED_LEVELS: number[] = Object.values(ROLE);

export function roleLabel(level: number, jabatan: string) {
  if (level === ROLE.SUPER_USER) return "Super User";
  if (level === ROLE.CS) return "Customer Service";
  return jabatan || "Operator";
}
