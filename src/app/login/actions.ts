"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { query } from "@/lib/db";
import { createSession, deleteSession } from "@/lib/session";
import { ALLOWED_LEVELS } from "@/lib/menu";

export type LoginState = { error?: string; username?: string } | undefined;

const LoginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi").max(30),
  password: z.string().min(1, "Password wajib diisi").max(100),
});

type AdminRow = RowDataPacket & {
  id: number;
  user: string;
  nama_akun: string;
  st_akun: number;
  level_admin: number;
  ket_akun: string;
};

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  const username = String(formData.get("username") ?? "");
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid", username };
  }

  // Sama dengan aplikasi PHP: dicocokkan ke tabel admins.
  // (Tahap 1: password akan disimpan terenkripsi di kolom terpisah.)
  const rows = await query<AdminRow>(
    "SELECT id, user, nama_akun, st_akun, level_admin, ket_akun FROM admins WHERE user = ? AND pass = ? LIMIT 2",
    [parsed.data.username, parsed.data.password],
  );

  if (rows.length !== 1) return { error: "Username atau password salah.", username };
  const a = rows[0];
  if (Number(a.st_akun) === 0) {
    return { error: "Akun Anda telah dinonaktifkan. Silakan hubungi admin.", username };
  }
  if (!ALLOWED_LEVELS.includes(Number(a.level_admin))) {
    return { error: "Akun ini belum memiliki akses ke aplikasi ini.", username };
  }

  await createSession({
    id: a.id,
    user: a.user,
    nama: a.nama_akun,
    level: Number(a.level_admin),
    jabatan: a.ket_akun ?? "",
  });
  redirect("/");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
