"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, Database, FileSpreadsheet, Loader2, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatNumber, formatRupiah } from "@/lib/format";
import type { RingkasanImpor } from "@/lib/import/transaksi-sheet";
import type { RingkasanTracking } from "@/lib/import/tracking-sheet";
import {
  sheetTrackingAction,
  sheetTransaksiAction,
  uploadExcelAction,
  type SheetState,
} from "./actions";

const TAB_SARAN = ["Sebulan", ...Array.from({ length: 31 }, (_, i) => String(i + 1))];

export function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>{children}</span>
    </p>
  );
}

export function OkText({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="flex items-start gap-1.5 text-sm text-[#0a6b19] dark:text-[#5fd973]">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>{children}</span>
    </p>
  );
}

function Angka({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-lg border bg-background px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular text-lg font-semibold">{formatNumber(value)}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Rentang({ label, r }: { label: string; r: { dari: string; sampai: string } | null }) {
  if (!r) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {label}: <span className="font-medium text-foreground">{formatDate(r.dari)}</span>
      {r.sampai !== r.dari && (
        <>
          {" "}
          s/d <span className="font-medium text-foreground">{formatDate(r.sampai)}</span>
        </>
      )}
    </p>
  );
}

function Dilewati({ list }: { list: { alasan: string; jumlah: number }[] }) {
  if (!list.length) return null;
  return (
    <ul className="space-y-0.5 text-sm text-muted-foreground">
      {list.map((d) => (
        <li key={d.alasan}>
          • {d.alasan}: <span className="tabular font-medium text-foreground">{formatNumber(d.jumlah)}</span> baris
        </li>
      ))}
    </ul>
  );
}

/** Form link + nama tab, dipakai bersama oleh impor transaksi & tracking. */
function SheetForm<T extends { disimpan: boolean }>({
  state,
  action,
  pending,
  renderHasil,
  simpanLabel,
}: {
  state: SheetState<T>;
  action: (fd: FormData) => void;
  pending: boolean;
  renderHasil: (h: T) => React.ReactNode;
  simpanLabel: string;
}) {
  const [link, setLink] = useState(state?.link ?? "");
  const [tab, setTab] = useState(state?.tab ?? "");
  const hasil = state?.hasil;
  // Pratinjau hanya berlaku untuk link & tab yang sama dengan yang sedang diisi.
  const cocok = !!state && state.link === link.trim() && state.tab.toLowerCase() === tab.trim().toLowerCase();

  return (
    <div className="space-y-4">
      <form action={action} className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Link Google Sheets</span>
          <Input
            name="link"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/…"
            required
            autoComplete="off"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Nama tab</span>
          <Input
            name="tab"
            value={tab}
            onChange={(e) => setTab(e.target.value)}
            placeholder="mis. Sebulan atau 5"
            list="tab-saran"
            required
            autoComplete="off"
          />
          <datalist id="tab-saran">
            {TAB_SARAN.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </label>
        <Button type="submit" name="mode" value="pratinjau" variant="secondary" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />}
          Cek data
        </Button>
      </form>

      {state?.error && cocok && <ErrorText>{state.error}</ErrorText>}

      {hasil && cocok && (
        <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
          {hasil.disimpan ? (
            <OkText>Data berhasil disimpan ke database dan dicatat di File Upload.</OkText>
          ) : (
            <p className="text-sm font-medium">Pratinjau — belum ada data yang disimpan.</p>
          )}
          {renderHasil(hasil)}
          {!hasil.disimpan && (
            <form action={action} className="flex flex-wrap items-center gap-3 border-t pt-3">
              <input type="hidden" name="link" value={state.link} />
              <input type="hidden" name="tab" value={state.tab} />
              <Button type="submit" name="mode" value="simpan" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Database aria-hidden />}
                {simpanLabel}
              </Button>
              <span className="text-xs text-muted-foreground">
                Sheet dibaca ulang saat menyimpan, jadi perubahan terbaru ikut masuk.
              </span>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export function TransaksiSheetForm() {
  const [state, action, pending] = useActionState(sheetTransaksiAction, undefined);
  return (
    <SheetForm
      state={state}
      action={action}
      pending={pending}
      simpanLabel="Simpan transaksi & customer"
      renderHasil={(h: RingkasanImpor) => (
        <>
          <p className="text-sm">
            <span className="font-medium">{h.namaFile}</span> · tab <span className="font-medium">{h.tab}</span> ·{" "}
            {formatNumber(h.barisData)} baris berisi kontak
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Angka label="Transaksi baru" value={h.transaksiBaru} />
            <Angka label="Transaksi diperbarui" value={h.transaksiUpdate} />
            <Angka label="Customer baru" value={h.customerBaru} />
            <Angka label="Customer diperbarui" value={h.customerUpdate} />
          </div>
          <Rentang label="Tanggal proses" r={h.tanggalProses} />
          {(h.csBaru.length > 0 || h.advBaru.length > 0) && (
            <p className="text-sm text-muted-foreground">
              {h.csBaru.length > 0 && <>CS baru: {h.csBaru.join(", ")}. </>}
              {h.advBaru.length > 0 && <>ADV baru: {h.advBaru.join(", ")}.</>}
            </p>
          )}
          <Dilewati list={h.dilewati} />
          {h.kolomHilang.length > 0 && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Kolom tidak ditemukan di judul sheet: {h.kolomHilang.join(", ")}. Data lama di kolom itu tidak diubah.
            </p>
          )}
          {h.contoh.length > 0 && (
            <div className="overflow-x-auto rounded-lg border bg-background">
              <table className="w-full min-w-[720px] text-sm">
                <caption className="sr-only">Contoh baris dari sheet</caption>
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-right font-medium">Baris</th>
                    <th className="px-3 py-2 font-medium">Kode booking</th>
                    <th className="px-3 py-2 font-medium">Tgl proses</th>
                    <th className="px-3 py-2 font-medium">Customer</th>
                    <th className="px-3 py-2 font-medium">Kota</th>
                    <th className="px-3 py-2 font-medium">Produk</th>
                    <th className="px-3 py-2 font-medium">CS</th>
                    <th className="px-3 py-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {h.contoh.map((c) => (
                    <tr key={c.baris} className="border-t">
                      <td className="tabular px-3 py-2 text-right text-muted-foreground">{c.baris}</td>
                      <td className="px-3 py-2 font-mono text-xs">{c.kode}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(c.tanggalProses)}</td>
                      <td className="px-3 py-2">
                        {c.nama}
                        <span className="block text-xs text-muted-foreground">{c.hp}</span>
                      </td>
                      <td className="px-3 py-2">{c.kota}</td>
                      <td className="px-3 py-2">{c.produk}</td>
                      <td className="px-3 py-2">{c.cs}</td>
                      <td className="px-3 py-2">
                        <Badge variant={c.baru ? "default" : "secondary"}>{c.baru ? "Baru" : "Update"}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    />
  );
}

export function TrackingSheetForm() {
  const [state, action, pending] = useActionState(sheetTrackingAction, undefined);
  return (
    <SheetForm
      state={state}
      action={action}
      pending={pending}
      simpanLabel="Simpan data tracking"
      renderHasil={(h: RingkasanTracking) => (
        <>
          <p className="text-sm">
            <span className="font-medium">{h.namaFile}</span> · tab <span className="font-medium">{h.tab}</span> ·{" "}
            {formatNumber(h.barisData)} resi
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Angka label="Resi baru" value={h.baru} />
            <Angka label="Resi diperbarui" value={h.update} />
            <Angka label="Total resi" value={h.barisData} />
          </div>
          <Rentang label="Tanggal order" r={h.tanggalOrder} />
          {h.status.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {h.status.map((s) => (
                <Badge key={s.status} variant="outline">
                  {s.status} · {formatNumber(s.jumlah)}
                </Badge>
              ))}
            </div>
          )}
          <Dilewati list={h.dilewati} />
          {h.contoh.length > 0 && (
            <div className="overflow-x-auto rounded-lg border bg-background">
              <table className="w-full min-w-[640px] text-sm">
                <caption className="sr-only">Contoh baris dari sheet</caption>
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-right font-medium">Baris</th>
                    <th className="px-3 py-2 font-medium">Resi</th>
                    <th className="px-3 py-2 font-medium">Order</th>
                    <th className="px-3 py-2 font-medium">Status terakhir</th>
                    <th className="px-3 py-2 font-medium">Status paket</th>
                    <th className="px-3 py-2 font-medium">Ekspedisi</th>
                    <th className="px-3 py-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {h.contoh.map((c) => (
                    <tr key={c.baris} className="border-t">
                      <td className="tabular px-3 py-2 text-right text-muted-foreground">{c.baris}</td>
                      <td className="px-3 py-2 font-mono text-xs">{c.resi}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(c.order)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(c.statusTerakhir)}</td>
                      <td className="px-3 py-2">{c.status || "—"}</td>
                      <td className="px-3 py-2">{c.ekspedisi || "—"}</td>
                      <td className="px-3 py-2">
                        <Badge variant={c.baru ? "default" : "secondary"}>{c.baru ? "Baru" : "Update"}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    />
  );
}

/** Satu kartu upload Excel untuk satu ekspedisi. */
export function ExcelUploadCard({ jenis, label, petunjuk }: { jenis: string; label: string; petunjuk: string }) {
  const [state, action, pending] = useActionState(uploadExcelAction, undefined);
  const h = state?.hasil;
  const inputId = `file-${jenis}`;
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2">
        <FileSpreadsheet className="size-4 text-muted-foreground" aria-hidden />
        <h3 className="font-medium">{label}</h3>
      </div>
      <p className="text-xs text-muted-foreground">{petunjuk}</p>
      <form action={action} className="flex flex-col gap-2">
        <input type="hidden" name="jenis" value={jenis} />
        <label htmlFor={inputId} className="sr-only">
          File Excel {label}
        </label>
        <Input
          id={inputId}
          type="file"
          name="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          required
          className="h-9 text-sm file:mr-2"
        />
        <Button type="submit" variant="secondary" disabled={pending} className="self-start">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />}
          Upload
        </Button>
      </form>
      {state?.error && <ErrorText>{state.error}</ErrorText>}
      {h && (
        <div className="space-y-1">
          <OkText>
            {h.namaFile}: {formatNumber(h.baru)} resi baru, {formatNumber(h.update)} diperbarui.
          </OkText>
          <p className="text-xs text-muted-foreground">
            Total nominal {formatRupiah(h.totalNominal)}
            {h.tanggal && (
              <>
                {" "}
                · {formatDate(h.tanggal.dari)}
                {h.tanggal.sampai !== h.tanggal.dari && <> s/d {formatDate(h.tanggal.sampai)}</>}
              </>
            )}
          </p>
          <Dilewati list={h.dilewati} />
        </div>
      )}
    </div>
  );
}
