"use client";

import { useActionState, useState } from "react";
import { CalendarClock, ExternalLink, Loader2, RefreshCw, Save, Settings2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { JAM_SEMUA, labelJam, PRESET_JAM, ringkasJadwal, tiapJam } from "@/lib/sheet-sync/jadwal";
import type { InfoSync, JenisSync } from "@/lib/sheet-sync/sync";
import { simpanPengaturanSyncAction, tarikSekarangAction } from "./actions";
import { ErrorText, OkText } from "./forms";

/** "2026-12-08 14:05:00" → "8 Des 2026 14:05" */
const waktu = (v: string | null) => (v ? `${formatDate(v)} ${v.slice(11, 16)}` : "—");

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function AutoSyncCard({ jenis, info, bisaUbah }: { jenis: JenisSync; info: InfoSync; bisaUbah: boolean }) {
  const [tarikState, tarikAction, tarikPending] = useActionState(tarikSekarangAction, undefined);
  const [edit, setEdit] = useState(bisaUbah && info.tabelAda && !info.link);
  const terhubung = !!info.link;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="size-4 text-muted-foreground" aria-hidden />
            Tarik otomatis
          </CardTitle>
          <Badge variant={info.aktif ? "default" : "secondary"}>{info.aktif ? "Aktif" : "Nonaktif"}</Badge>
        </div>
        <CardDescription>
          Server menarik sheet yang dikunci di bawah pada jam yang dipilih (WIB), sama seperti menekan tombol Simpan.
          Data tidak dobel karena dicocokkan dengan data yang sudah ada. Riwayat upload hanya dicatat bila isi sheet
          berubah.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!info.tabelAda ? (
          <ErrorText>
            Tabel <code>sheet_auto_sync</code> belum ada di database. Jalankan file <code>sql/sheet_auto_sync.sql</code>{" "}
            sekali, lalu muat ulang halaman ini.
          </ErrorText>
        ) : (
          <dl className="space-y-2 text-sm">
            <Baris label="Sheet">
              {terhubung ? (
                <a
                  href={info.link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex max-w-full items-center gap-1 font-medium underline-offset-4 hover:underline"
                >
                  <span className="truncate">{info.judul || "Spreadsheet"}</span>
                  <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                  <span className="sr-only">(buka di tab baru)</span>
                </a>
              ) : (
                <span className="text-muted-foreground">Belum diatur</span>
              )}
              {info.tab && (
                <span className="text-muted-foreground">
                  {" "}
                  · tab <span className="font-medium text-foreground">{info.tab}</span>
                </span>
              )}
            </Baris>
            <Baris label="Jadwal">{info.jam.length ? `${ringkasJadwal(info.jam)} (WIB)` : "—"}</Baris>
            {info.aktif && <Baris label="Berikutnya">{info.berikutnya ?? "—"}</Baris>}
            <Baris label="Tarikan terakhir">
              {info.terakhirJalan ? (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{waktu(info.terakhirJalan)}</span>
                  {info.pemicu && <span className="text-muted-foreground">oleh {info.pemicu}</span>}
                  {info.status && (
                    <Badge variant={info.status === "gagal" ? "destructive" : "outline"}>
                      {info.status === "gagal" ? "Gagal" : "Berhasil"}
                    </Badge>
                  )}
                </span>
              ) : (
                "Belum pernah"
              )}
              {info.pesan && (
                <p className={cn("mt-1", info.status === "gagal" ? "text-destructive" : "text-muted-foreground")}>
                  {info.pesan}
                </p>
              )}
            </Baris>
            {info.sedangJalan && (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Sedang menarik data…
              </p>
            )}
          </dl>
        )}

        {info.tabelAda && bisaUbah && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            {terhubung && (
              <form action={tarikAction}>
                <input type="hidden" name="jenis" value={jenis} />
                <Button type="submit" variant="secondary" disabled={tarikPending}>
                  {tarikPending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                  Tarik sekarang
                </Button>
              </form>
            )}
            <Button type="button" variant="outline" onClick={() => setEdit((v) => !v)} aria-expanded={edit}>
              {edit ? <X aria-hidden /> : <Settings2 aria-hidden />}
              {edit ? "Tutup pengaturan" : "Ubah pengaturan"}
            </Button>
            {tarikPending && <span className="text-xs text-muted-foreground">Menarik data, mohon tunggu…</span>}
          </div>
        )}
        {info.tabelAda && !bisaUbah && (
          <p className="text-xs text-muted-foreground">Pengaturan tarik otomatis hanya bisa diubah oleh Super Admin.</p>
        )}

        {tarikState?.error && <ErrorText>{tarikState.error}</ErrorText>}
        {tarikState?.hasil &&
          (tarikState.hasil.status === "berhasil" ? (
            <OkText>Tarik sekarang berhasil: {tarikState.hasil.pesan}</OkText>
          ) : tarikState.hasil.status === "gagal" ? (
            <ErrorText>Tarik sekarang gagal: {tarikState.hasil.pesan}</ErrorText>
          ) : (
            <p className="text-sm text-muted-foreground">{tarikState.hasil.pesan}</p>
          ))}

        {info.tabelAda && bisaUbah && edit && <PengaturanForm jenis={jenis} info={info} />}
      </CardContent>
    </Card>
  );
}

function PengaturanForm({ jenis, info }: { jenis: JenisSync; info: InfoSync }) {
  const [state, action, pending] = useActionState(simpanPengaturanSyncAction, undefined);
  const [link, setLink] = useState(info.link);
  const [tab, setTab] = useState(info.tab);
  const [aktif, setAktif] = useState(info.aktif || !info.link);
  const [jam, setJam] = useState<number[]>(info.jam.length ? info.jam : tiapJam(3));
  const toggle = (j: number) =>
    setJam((prev) => (prev.includes(j) ? prev.filter((x) => x !== j) : [...prev, j].sort((a, b) => a - b)));
  const samaDengan = (list: number[]) => list.length === jam.length && list.every((j, i) => j === jam[i]);

  return (
    <form action={action} className="space-y-4 rounded-xl border bg-muted/30 p-4">
      <input type="hidden" name="jenis" value={jenis} />
      <input type="hidden" name="jam" value={jam.join(",")} />

      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Link Google Sheets</span>
          <Input
            name="link"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/…"
            autoComplete="off"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Nama tab</span>
          <Input name="tab" value={tab} onChange={(e) => setTab(e.target.value)} placeholder="mis. Sebulan" autoComplete="off" />
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Jam tarik (WIB)</legend>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_JAM.map((n) => (
            <Button
              key={n}
              type="button"
              size="sm"
              variant={samaDengan(tiapJam(n)) ? "default" : "outline"}
              onClick={() => setJam(tiapJam(n))}
            >
              {n === 1 ? "Tiap jam" : `Tiap ${n} jam`}
            </Button>
          ))}
          <Button type="button" size="sm" variant="ghost" onClick={() => setJam([])}>
            Kosongkan
          </Button>
        </div>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-12">
          {JAM_SEMUA.map((j) => {
            const on = jam.includes(j);
            return (
              <button
                key={j}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(j)}
                className={cn(
                  "tabular h-8 rounded-md border text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {labelJam(j)}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Dipilih: {jam.length ? ringkasJadwal(jam) : "belum ada"}. Tarikan dimulai paling lambat ±5 menit setelah jamnya.
        </p>
      </fieldset>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="aktif"
          value="1"
          checked={aktif}
          onChange={(e) => setAktif(e.target.checked)}
          className="size-4 accent-primary"
        />
        Aktifkan tarik otomatis
      </label>

      <div className="flex flex-wrap items-center gap-3 border-t pt-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
          Simpan pengaturan
        </Button>
        <span className="text-xs text-muted-foreground">Sheet dicoba dibaca dulu saat menyimpan.</span>
      </div>
      {state?.error && <ErrorText>{state.error}</ErrorText>}
      {state?.ok && <OkText>Pengaturan tersimpan.</OkText>}
      {info.diubahOleh && (
        <p className="text-xs text-muted-foreground">
          Terakhir diubah oleh {info.diubahOleh} · {waktu(info.diubahPada)}
        </p>
      )}
    </form>
  );
}
