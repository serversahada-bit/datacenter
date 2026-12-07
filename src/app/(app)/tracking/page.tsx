import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { findMenu, requireMenu } from "@/lib/dal";
import {
  getLatestTrackingDate,
  getTrackingHarian,
  getTrackingRows,
  parseTrackingFilter,
  TRACKING_PAGE_SIZE,
  type TrackingFilter,
} from "@/lib/queries/tracking";
import { getStatusRingkasMap, statusRingkas } from "@/lib/queries/lookup";
import { STATUS_GROUP_LABEL, type StatusGroup } from "@/lib/status-paket";
import { formatDate, formatNumber, formatRupiah, formatRupiahCompact } from "@/lib/format";
import { todayJakarta } from "@/lib/sql";
import { PageHeader } from "@/components/app/page-header";
import { NativeSelect } from "@/components/app/native-select";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { Pagination } from "@/components/app/pagination";
import { StatusBadge } from "@/components/app/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tracking Transaksi" };

export default function TrackingPage({ searchParams }: PageProps<"/tracking">) {
  return (
    <>
      <PageHeader
        title="Tracking Transaksi"
        description="Status pengiriman per tanggal resi dibuat, beserta omset bersih (harga + ongkir + fee − diskon) dan omset yang sudah selesai."
      />
      <Suspense fallback={<TableSkeleton />}>
        <TrackingContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function params(f: TrackingFilter & { dari: string; sampai: string }, patch: Partial<TrackingFilter> = {}) {
  const m = { ...f, ...patch };
  const p = new URLSearchParams({ dari: m.dari!, sampai: m.sampai! });
  if (m.status) p.set("status", m.status);
  if (m.q) p.set("q", m.q);
  return p;
}

const pct = (a: number, b: number) =>
  b ? `${((a / b) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "—";

async function TrackingContent({ searchParams }: { searchParams: PageProps<"/tracking">["searchParams"] }) {
  await requireMenu("/tracking");
  const raw = parseTrackingFilter(await searchParams);
  let dari = raw.dari;
  let sampai = raw.sampai;
  if (!dari || !sampai) {
    const latest = (await getLatestTrackingDate()) ?? todayJakarta();
    dari ??= sampai ?? latest;
    sampai ??= dari > latest ? dari : latest;
  }
  if (dari > sampai) [dari, sampai] = [sampai, dari];
  const f = { ...raw, dari, sampai };

  const [harian, detail, statusMap, menuTransaksi] = await Promise.all([
    getTrackingHarian(f),
    getTrackingRows(f),
    getStatusRingkasMap(),
    findMenu("/transaksi"),
  ]);
  const total = harian.reduce(
    (s, h) => ({
      resi: s.resi + h.resi,
      omset: s.omset + h.omset,
      selesai: s.selesai + h.selesai,
      omset_selesai: s.omset_selesai + h.omset_selesai,
      retur: s.retur + h.retur,
      tanpa: s.tanpa + h.tanpa_transaksi,
    }),
    { resi: 0, omset: 0, selesai: 0, omset_selesai: 0, retur: 0, tanpa: 0 },
  );
  const from = detail.total === 0 ? 0 : (f.page - 1) * TRACKING_PAGE_SIZE + 1;
  const to = Math.min(f.page * TRACKING_PAGE_SIZE, detail.total);

  return (
    <>
      <form method="get" className="rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_2fr_auto]">
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Tanggal resi dari</span>
            <Input type="date" name="dari" defaultValue={f.dari} className="h-9" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Sampai</span>
            <Input type="date" name="sampai" defaultValue={f.sampai} className="h-9" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Status paket</span>
            <NativeSelect name="status" defaultValue={f.status ?? ""}>
              <option value="">Semua</option>
              {(Object.keys(STATUS_GROUP_LABEL) as StatusGroup[]).map((k) => (
                <option key={k} value={k}>
                  {STATUS_GROUP_LABEL[k]}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="relative block">
            <span className="mb-1 block text-xs text-muted-foreground">Cari</span>
            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={f.q} placeholder="Resi, kode booking, nama" className="h-9 pl-8" />
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" className="h-9 px-4">
              Cek
            </Button>
            {(raw.dari || raw.status || raw.q) && (
              <Link href="/tracking" className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>
                <X aria-hidden /> Reset
              </Link>
            )}
          </div>
        </div>
      </form>

      <section aria-label="Ringkasan" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Resi</p>
          <p className="mt-1 text-xl font-semibold tabular">{formatNumber(total.resi)}</p>
          {total.tanpa > 0 && (
            <p className="text-xs text-muted-foreground">{formatNumber(total.tanpa)} belum ada di data transaksi</p>
          )}
        </div>
        <div className="rounded-xl border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Omset</p>
          <p className="mt-1 text-xl font-semibold tabular" title={formatRupiah(total.omset)}>
            {formatRupiahCompact(total.omset)}
          </p>
        </div>
        <div className="rounded-xl border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Omset completed</p>
          <p className="mt-1 text-xl font-semibold tabular" title={formatRupiah(total.omset_selesai)}>
            {formatRupiahCompact(total.omset_selesai)}
          </p>
          <p className="text-xs text-muted-foreground">{pct(total.omset_selesai, total.omset)} dari omset</p>
        </div>
        <div className="rounded-xl border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Selesai / retur</p>
          <p className="mt-1 text-xl font-semibold tabular">
            {formatNumber(total.selesai)} <span className="text-base font-normal text-muted-foreground">/</span>{" "}
            {formatNumber(total.retur)}
          </p>
          <p className="text-xs text-muted-foreground">
            {pct(total.selesai, total.resi)} selesai · {pct(total.retur, total.resi)} retur
          </p>
        </div>
      </section>

      {/* Per tanggal */}
      {harian.length > 1 && (
        <>
          <h2 className="mt-6 mb-2 px-1 text-base font-semibold">Per tanggal resi</h2>
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Tanggal</th>
                    <th className="px-4 py-2.5 text-right font-medium">Resi</th>
                    <th className="px-4 py-2.5 text-right font-medium">Omset</th>
                    <th className="px-4 py-2.5 text-right font-medium">Omset completed</th>
                    <th className="px-4 py-2.5 text-right font-medium">Selesai</th>
                    <th className="px-4 py-2.5 text-right font-medium">Retur</th>
                    <th className="px-4 py-2.5 text-right font-medium">Rata-rata kirim</th>
                  </tr>
                </thead>
                <tbody>
                  {harian.map((h) => (
                    <tr key={h.tanggal} className="border-t hover:bg-muted/40">
                      <td className="px-4 py-2">
                        <Link
                          href={`/tracking?${params(f, { dari: h.tanggal, sampai: h.tanggal, page: 1 })}`}
                          className="text-primary hover:underline"
                        >
                          {formatDate(h.tanggal)}
                        </Link>
                      </td>
                      <td className="tabular px-4 py-2 text-right">{formatNumber(h.resi)}</td>
                      <td className="tabular px-4 py-2 text-right">{formatRupiah(h.omset)}</td>
                      <td className="tabular px-4 py-2 text-right">{formatRupiah(h.omset_selesai)}</td>
                      <td className="tabular px-4 py-2 text-right">{pct(h.selesai, h.resi)}</td>
                      <td className="tabular px-4 py-2 text-right">{pct(h.retur, h.resi)}</td>
                      <td className="tabular px-4 py-2 text-right">
                        {h.rata_kirim === null
                          ? "—"
                          : `${h.rata_kirim.toLocaleString("id-ID", { maximumFractionDigits: 1 })} hari`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Detail resi */}
      <div className="mt-6 mb-2 flex items-baseline justify-between px-1">
        <h2 className="text-base font-semibold">Detail resi</h2>
        {detail.total > 0 && (
          <p className="text-xs text-muted-foreground tabular">
            {formatNumber(from)}–{formatNumber(to)} dari {formatNumber(detail.total)}
          </p>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Resi</th>
                <th className="px-4 py-2.5 font-medium">Customer & tujuan</th>
                <th className="px-4 py-2.5 font-medium">Cargo</th>
                <th className="px-4 py-2.5 font-medium">Tgl resi</th>
                <th className="px-4 py-2.5 font-medium">Tgl status</th>
                <th className="px-4 py-2.5 text-right font-medium">Lama kirim</th>
                <th className="px-4 py-2.5 text-right font-medium">Omset</th>
                <th className="px-4 py-2.5 font-medium">Status paket</th>
              </tr>
            </thead>
            <tbody>
              {detail.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center text-muted-foreground">
                    Tidak ada resi pada periode ini.
                  </td>
                </tr>
              )}
              {detail.rows.map((r) => (
                <tr key={r.tracking_id} className="border-t align-top hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs">{r.tracking_id}</div>
                    {r.kode_booking ? (
                      menuTransaksi ? (
                        <Link
                          href={`/transaksi/${encodeURIComponent(r.kode_booking)}`}
                          className="mt-0.5 block font-mono text-xs text-primary hover:underline"
                        >
                          {r.kode_booking}
                        </Link>
                      ) : (
                        <div className="mt-0.5 font-mono text-xs text-muted-foreground">{r.kode_booking}</div>
                      )
                    ) : (
                      <div className="mt-0.5 text-xs text-destructive">Tidak ada di data transaksi</div>
                    )}
                  </td>
                  <td className="max-w-60 px-4 py-3">
                    <div className="truncate">{r.first_name || "—"}</div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                      {[r.kecamatan, r.kota, r.provinsi && `Prov. ${r.provinsi}`].filter(Boolean).join(", ") || "—"}
                    </div>
                  </td>
                  <td className="px-4 py-3">{r.cargo || "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatDate(r.order_creation_date)}
                    <div className="text-xs text-muted-foreground">{r.order_creation_date?.slice(11, 16)}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(r.tgl_st_terakhir)}</td>
                  <td className="tabular px-4 py-3 text-right whitespace-nowrap">
                    {r.lama_kirim === null ? "—" : `${r.lama_kirim} hari`}
                  </td>
                  <td className="tabular px-4 py-3 text-right whitespace-nowrap">
                    {r.omset === null ? "—" : formatRupiah(Number(r.omset))}
                  </td>
                  <td className="max-w-48 px-4 py-3">
                    <StatusBadge status={r.status_paket} label={statusRingkas(statusMap, r.status_paket)} />
                    {r.rts_reason && (
                      <div className="mt-1 line-clamp-2 text-xs text-muted-foreground" title={r.rts_reason}>
                        {r.rts_reason}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={f.page} pages={detail.pages} base={`/tracking?${params(f)}`} />
      </div>
    </>
  );
}
