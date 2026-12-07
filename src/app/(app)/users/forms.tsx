"use client";

import { useActionState, useId, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/app/native-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { JabatanRow, KelengkapanOption, MenuOption, UserRow } from "@/lib/queries/users";
import {
  akunSayaAction,
  aturKelompokAction,
  hapusChannelAction,
  simpanJabatanAction,
  simpanUserAction,
  tambahAnggotaAction,
  tambahChannelAction,
  tambahKelompokAction,
  ubahStatusAction,
  type FormState,
} from "./actions";

// ---------- bagian kecil ----------

function Pesan({ state, className }: { state: FormState; className?: string }) {
  if (!state || (!state.error && !state.ok)) return null;
  return state.error ? (
    <p role="alert" className={cn("flex items-start gap-1.5 text-sm text-destructive", className)}>
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {state.error}
    </p>
  ) : (
    <p role="status" className={cn("flex items-start gap-1.5 text-sm text-[#0a6b19] dark:text-[#5fd973]", className)}>
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {state.ok}
    </p>
  );
}

function Field({
  label,
  error,
  hint,
  children,
  id,
}: {
  label: string;
  error?: string;
  hint?: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-err`} className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

function PasswordInput({ id, name, error, ...props }: React.ComponentProps<"input"> & { error?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        className="pr-9"
        {...props}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
        aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** useActionState yang menutup panel saat berhasil. */
function useSheetAction(action: (p: FormState, fd: FormData) => Promise<FormState>) {
  const [open, setOpen] = useState(false);
  const [state, run, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await action(prev, fd);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  return { open, setOpen, state, run, pending };
}

// ---------- Akun ----------

export function UserSheet({
  user,
  jabatan,
  isSelf,
}: {
  user?: UserRow;
  jabatan: string[];
  isSelf?: boolean;
}) {
  const { open, setOpen, state, run, pending } = useSheetAction(simpanUserAction);
  const f = state?.fields ?? {};
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  const pilihan = user?.ket_akun && !jabatan.includes(user.ket_akun) ? [user.ket_akun, ...jabatan] : jabatan;
  const err = (k: string) => (f[k] ? { "aria-invalid": true, "aria-describedby": `${id(k)}-err` } : {});

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {user ? (
        <SheetTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Ubah akun ${user.user}`} />}>
          <Pencil aria-hidden />
        </SheetTrigger>
      ) : (
        <SheetTrigger render={<Button className="h-9" />}>
          <Plus aria-hidden /> Tambah user
        </SheetTrigger>
      )}
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{user ? `Ubah akun ${user.user}` : "Tambah user"}</SheetTitle>
          <SheetDescription>
            {user ? "Kosongkan password bila tidak ingin menggantinya." : "Menu yang bisa dibuka mengikuti jabatan."}
          </SheetDescription>
        </SheetHeader>
        <form action={run} className="flex min-h-0 flex-1 flex-col">
          {user && <input type="hidden" name="id" value={user.id} />}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
            <Field label="Nama akun" id={id("nama")} error={f.nama_akun}>
              <Input id={id("nama")} name="nama_akun" defaultValue={user?.nama_akun} required maxLength={50} {...err("nama_akun")} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nama panggung / inisial" id={id("png")} error={f.nama_panggung}>
                <Input id={id("png")} name="nama_panggung" defaultValue={user?.nama_panggung ?? ""} maxLength={80} />
              </Field>
              <Field label="Kode akun" id={id("kode")} error={f.kode_akun} hint="NIK atau kode pegawai">
                <Input id={id("kode")} name="kode_akun" defaultValue={user?.kode_akun ?? ""} maxLength={80} />
              </Field>
            </div>
            <Field label="Jabatan" id={id("jab")} error={f.ket_akun}>
              <NativeSelect id={id("jab")} name="ket_akun" defaultValue={user?.ket_akun ?? ""} required {...err("ket_akun")}>
                <option value="">— Pilih jabatan —</option>
                {pilihan.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Username" id={id("user")} error={f.user}>
              <Input
                id={id("user")}
                name="user"
                defaultValue={user?.user}
                required
                maxLength={30}
                autoComplete="off"
                {...err("user")}
              />
            </Field>
            <Field
              label={user ? "Password baru" : "Password"}
              id={id("pass")}
              error={f.password}
              hint="6–30 karakter"
            >
              <PasswordInput
                id={id("pass")}
                name="password"
                required={!user}
                minLength={6}
                maxLength={30}
                autoComplete="new-password"
                error={f.password}
              />
            </Field>
            {!isSelf && (
              <Field label="Status akun" id={id("st")}>
                <NativeSelect id={id("st")} name="st_akun" defaultValue={String(user?.st_akun ?? 1)}>
                  <option value="1">Aktif</option>
                  <option value="0">Nonaktif</option>
                </NativeSelect>
              </Field>
            )}
            <Pesan state={state?.error ? state : undefined} />
          </div>
          <SheetFooter className="border-t">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Simpan
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function StatusToggle({ id, aktif, disabled, nama }: { id: number; aktif: boolean; disabled?: boolean; nama: string }) {
  const [state, run, pending] = useActionState(ubahStatusAction, undefined);
  return (
    <form action={run} className="inline-flex flex-col items-start gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="aktif" value={aktif ? "0" : "1"} />
      <button
        type="submit"
        role="switch"
        aria-checked={aktif}
        aria-label={`Akun ${nama} ${aktif ? "aktif" : "nonaktif"}`}
        disabled={disabled || pending}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
          aktif ? "bg-primary" : "bg-input",
        )}
      >
        <span
          className={cn(
            "inline-block size-4 rounded-full bg-background shadow transition-transform",
            aktif ? "translate-x-4.5" : "translate-x-0.5",
          )}
        />
      </button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}

export function AkunSayaForm({ user }: { user: string }) {
  const [state, run, pending] = useActionState(akunSayaAction, undefined);
  const f = state?.fields ?? {};
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  return (
    <form action={run} className="max-w-md space-y-4">
      <Field label="Username" id={id("user")} error={f.user}>
        <Input id={id("user")} name="user" defaultValue={user} required maxLength={30} autoComplete="username" />
      </Field>
      <Field label="Password baru" id={id("baru")} error={f.password_baru} hint="Kosongkan bila hanya mengganti username">
        <PasswordInput id={id("baru")} name="password_baru" minLength={6} maxLength={30} autoComplete="new-password" error={f.password_baru} />
      </Field>
      <Field label="Ulangi password baru" id={id("ulang")} error={f.password_ulang}>
        <PasswordInput id={id("ulang")} name="password_ulang" maxLength={30} autoComplete="new-password" error={f.password_ulang} />
      </Field>
      <Field label="Password saat ini" id={id("lama")} error={f.password_lama} hint="Wajib diisi untuk menyimpan perubahan">
        <PasswordInput id={id("lama")} name="password_lama" required autoComplete="current-password" error={f.password_lama} />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          Simpan
        </Button>
        <Pesan state={state} />
      </div>
    </form>
  );
}

// ---------- Jabatan ----------

export function JabatanSheet({
  jabatan,
  menu,
  kelengkapan,
}: {
  jabatan?: JabatanRow;
  menu: MenuOption[];
  kelengkapan: KelengkapanOption[];
}) {
  const { open, setOpen, state, run, pending } = useSheetAction(simpanJabatanAction);
  const uid = useId();
  const grup = [...new Set(menu.map((m) => m.induk ?? "Menu utama"))];
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {jabatan ? (
        <SheetTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Ubah jabatan ${jabatan.nama}`} />}>
          <Pencil aria-hidden />
        </SheetTrigger>
      ) : (
        <SheetTrigger render={<Button className="h-9" />}>
          <Plus aria-hidden /> Tambah jabatan
        </SheetTrigger>
      )}
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{jabatan ? `Ubah jabatan ${jabatan.nama}` : "Tambah jabatan"}</SheetTitle>
          <SheetDescription>
            Centang menu yang boleh dibuka akun Operator dengan jabatan ini.
            {jabatan && jabatan.jumlahUser > 0 && <> Dipakai {jabatan.jumlahUser} akun.</>}
          </SheetDescription>
        </SheetHeader>
        <form action={run} className="flex min-h-0 flex-1 flex-col">
          {jabatan && <input type="hidden" name="id" value={jabatan.id} />}
          <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
            <Field label="Nama jabatan" id={`${uid}-nama`} error={state?.fields?.nama}>
              <Input id={`${uid}-nama`} name="nama" defaultValue={jabatan?.nama} required maxLength={50} />
            </Field>
            {grup.map((g) => (
              <fieldset key={g} className="space-y-2">
                <legend className="text-xs font-medium text-muted-foreground uppercase">{g}</legend>
                {menu
                  .filter((m) => (m.induk ?? "Menu utama") === g)
                  .map((m) => (
                    <label key={m.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="menu"
                        value={m.id}
                        defaultChecked={jabatan?.menu.includes(m.id)}
                        className="size-4 accent-primary"
                      />
                      {m.nama}
                    </label>
                  ))}
              </fieldset>
            ))}
            {kelengkapan.length > 0 && (
              <fieldset className="space-y-2">
                <legend className="text-xs font-medium text-muted-foreground uppercase">Tombol tambahan</legend>
                {kelengkapan.map((k) => (
                  <label key={k.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="kelengkapan"
                      value={k.id}
                      defaultChecked={jabatan?.kelengkapan.includes(k.id)}
                      className="size-4 accent-primary"
                    />
                    {k.nama}
                  </label>
                ))}
              </fieldset>
            )}
            <Pesan state={state?.error ? state : undefined} />
          </div>
          <SheetFooter className="border-t">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Simpan
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

// ---------- Kelompok CS / ADV ----------

export function TambahKelompokForm({ jenis }: { jenis: "cs" | "adv" }) {
  const [state, run, pending] = useActionState(tambahKelompokAction, undefined);
  const uid = useId();
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="jenis" value={jenis} />
      <label htmlFor={uid} className="text-sm font-medium">
        Nama kelompok baru
      </label>
      <textarea
        id={uid}
        name="nama"
        rows={3}
        required
        placeholder={"Satu nama per baris, mis.\nINDRI\nAFIA"}
        className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
          Tambah kelompok
        </Button>
        <Pesan state={state} />
      </div>
    </form>
  );
}

/** Pilihan kelompok per nama CS/ADV — langsung tersimpan saat dipilih. */
export function KelompokSelect({
  jenis,
  id,
  nama,
  value,
  options,
}: {
  jenis: "cs" | "adv";
  id: number;
  nama: string;
  value: string | null;
  options: string[];
}) {
  const [state, run, pending] = useActionState(aturKelompokAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const pilihan = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <form ref={ref} action={run} className="flex items-center gap-2">
      <input type="hidden" name="jenis" value={jenis} />
      <input type="hidden" name="id" value={id} />
      <NativeSelect
        key={value ?? ""}
        name="kelompok"
        defaultValue={value ?? ""}
        aria-label={`Kelompok ${nama}`}
        disabled={pending}
        onChange={() => ref.current?.requestSubmit()}
        className={cn("h-8 w-44", !value && "text-muted-foreground")}
      >
        <option value="">— Belum ada —</option>
        {pilihan.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </NativeSelect>
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Menyimpan" />}
      {!pending && state?.ok && <CheckCircle2 className="size-4 text-[#0a6b19] dark:text-[#5fd973]" aria-label="Tersimpan" />}
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}

export function TambahAnggotaForm({ jenis, options }: { jenis: "cs" | "adv"; options: string[] }) {
  const [state, run, pending] = useActionState(tambahAnggotaAction, undefined);
  const uid = useId();
  const label = jenis === "cs" ? "CS" : "ADV";
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="jenis" value={jenis} />
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <Field label={`Nama ${label}`} id={`${uid}-n`} error={state?.fields?.nama}>
          <Input id={`${uid}-n`} name="nama" required maxLength={100} placeholder={`Nama seperti di sheet (kolom ${label})`} />
        </Field>
        <Field label="Kelompok" id={`${uid}-k`} error={state?.fields?.kelompok}>
          <NativeSelect id={`${uid}-k`} name="kelompok" required defaultValue="">
            <option value="">— Pilih —</option>
            {options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
          Simpan
        </Button>
      </div>
      <Pesan state={state} />
    </form>
  );
}

// ---------- Channel ----------

export function TambahChannelForm({ channels, advOptions }: { channels: string[]; advOptions: string[] }) {
  const [state, run, pending] = useActionState(tambahChannelAction, undefined);
  const uid = useId();
  return (
    <form action={run} className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <Field label="Channel" id={`${uid}-c`} error={state?.fields?.channel}>
          <Input id={`${uid}-c`} name="channel" list={`${uid}-cl`} required maxLength={200} placeholder="mis. CSO" />
          <datalist id={`${uid}-cl`}>
            {channels.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Kelompok ADV" id={`${uid}-a`} error={state?.fields?.adv}>
          <NativeSelect id={`${uid}-a`} name="adv" required defaultValue="">
            <option value="">— Pilih —</option>
            {advOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
          Tambah
        </Button>
      </div>
      <Pesan state={state} />
    </form>
  );
}

export function HapusChannelButton({ id, label }: { id: number; label: string }) {
  const [state, run, pending] = useActionState(hapusChannelAction, undefined);
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (!confirm(`Hapus ${label}?`)) e.preventDefault();
      }}
      className="inline-flex"
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="icon-xs" disabled={pending} aria-label={`Hapus ${label}`}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
      </Button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}
