import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import { requireMenu } from "@/lib/dal";
import {
  filterToParams,
  getTransaksi,
  hasFilter,
  parseFilter,
  produkList,
  PAGE_SIZE,
  type TransaksiFilter,
} from "@/lib/queries/transaksi";
import { getStatusRingkasMap, getTransaksiOptions, statusRingkas } from "@/lib/queries/lookup";
import { STATUS_GROUP_LABEL, type StatusGroup } from "@/lib/status-paket";
import { TRANSAKSI_COLUMNS } from "@/lib/export-columns";
import { formatDate, formatNumber, formatRupiah, formatRupiahCompact } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { NativeSelect } from "@/components/app/native-select";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { PaymentBadge, StatusBadge } from "@/components/app/status-badge";
import { Pagination } from "@/components/app/pagination";
import { ExportSheet } from "@/components/app/export-sheet";
import { Delta } from "@/components/app/stat-tile";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "List Transaksi" };

function listHref(f: TransaksiFilter) {
  const s = filterToParams(f).toString();
  return s ? `/transaksi?${s}` : "/transaksi";
}

export default function TransaksiPage({ searchParams }: PageProps<"/transaksi">) {
  return (
    <>
      <PageHeader
        title="List Transaksi"
        description="Cari dan saring transaksi berdasarkan customer, tim, channel, produk, tanggal proses, dan status."
      />
      <Suspense fallback={<TableSkeleton />}>
        <TransaksiContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function Options({ values, all }: { values: string[]; all: string }) {
  return (
    <>
      <option value="">{all}</option>
      {values.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </>
  );
}

async function TransaksiContent({ searchParams }: { searchParams: PageProps<"/transaksi">["searchParams"] }) {
  await requireMenu("/transaksi");
  const sp = await searchParams;
  const f = parseFilter(sp);
  const dihapus = typeof sp.dihapus === "string" ? sp.dihapus.slice(0, 30) : null;
  const [data, options, statusMap] = await Promise.all([
    getTransaksi(f),
    getTransaksiOptions(),
    getStatusRingkasMap(),
  ]);
  const filtered = hasFilter(f);
  const advancedOpen = !!(f.cs || f.adv || f.kcs || f.kadv || f.channel || f.produk);
  const from = data.total === 0 ? 0 : (f.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(f.page * PAGE_SIZE, data.total);
  const base = listHref(f);
  const exportParams = Object.fromEntries(filterToParams(f).entries());
  const pb = data.pembanding;
  const pbLabel = pb ? `${formatDate(pb.dari)} – ${formatDate(pb.sampai)}` : "";

  return (
    <>
      {dihapus && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-lg border border-[#0aac23]/30 bg-[#e9f7ec] px-3 py-2 text-sm text-[#0a6b19] dark:bg-[#0aac23]/15 dark:text-[#5fd973]">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          Transaksi <span className="font-mono">{dihapus}</span> sudah dihapus dan tidak dihitung lagi.
        </p>
      )}

      {/* Filter */}
      <form method="get" className="rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
          <label className="relative block">
            <span className="mb-1 block text-xs text-muted-foreground">Cari</span>
            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={f.q} placeholder="Kode booking, resi, nama, no. HP" className="h-9 pl-8" />
          </label>
          <Field label="Dari tanggal proses">
            <Input type="date" name="dari" defaultValue={f.dari} className="h-9" />
          </Field>
          <Field label="Sampai tanggal">
            <Input type="date" name="sampai" defaultValue={f.sampai} className="h-9" />
          </Field>
          <Field label="Status paket">
            <NativeSelect name="status" defaultValue={f.status ?? ""}>
              <option value="">Semua</option>
              {(Object.keys(STATUS_GROUP_LABEL) as StatusGroup[]).map((k) => (
                <option key={k} value={k}>
                  {STATUS_GROUP_LABEL[k]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Pembayaran">
            <NativeSelect name="bayar" defaultValue={f.bayar ?? ""}>
              <option value="">Semua</option>
              <option value="lunas">Sudah terbayar</option>
              <option value="belum">Belum terbayar</option>
            </NativeSelect>
          </Field>
        </div>

        <details open={advancedOpen} className="group mt-3">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium text-primary select-none hover:underline">
            <SlidersHorizontal className="size-4" aria-hidden />
            Filter tim, channel & produk
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden />
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Field label="Kelompok CS">
              <NativeSelect name="kcs" defaultValue={f.kcs ?? ""}>
                <Options values={options.kelompokCs} all="Semua kelompok" />
              </NativeSelect>
            </Field>
            <Field label="CS (nama di sheet)">
              <NativeSelect name="cs" defaultValue={f.cs ?? ""}>
                <Options values={options.cs} all="Semua CS" />
              </NativeSelect>
            </Field>
            <Field label="Kelompok ADV">
              <NativeSelect name="kadv" defaultValue={f.kadv ?? ""}>
                <Options values={options.kelompokAdv} all="Semua kelompok" />
              </NativeSelect>
            </Field>
            <Field label="ADV (nama di sheet)">
              <NativeSelect name="adv" defaultValue={f.adv ?? ""}>
                <Options values={options.adv} all="Semua ADV" />
              </NativeSelect>
            </Field>
            <Field label="Channel">
              <NativeSelect name="channel" defaultValue={f.channel ?? ""}>
                <Options values={options.channel} all="Semua channel" />
              </NativeSelect>
            </Field>
            <Field label="Produk">
              <NativeSelect name="produk" defaultValue={f.produk ?? ""}>
                <Options values={options.produk} all="Semua produk" />
              </NativeSelect>
            </Field>
          </div>
        </details>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          <Button type="submit" className="h-9 px-4">
            Terapkan filter
          </Button>
          {filtered && (
            <Link href="/transaksi" className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>
              <X aria-hidden /> Reset
            </Link>
          )}
          <div className="ml-auto">
            <ExportSheet
              action="/transaksi/export"
              params={exportParams}
              columns={TRANSAKSI_COLUMNS}
              summary={`${formatNumber(data.total)} transaksi`}
            />
          </div>
        </div>
      </form>

      {/* Ringkasan hasil */}
      <section aria-label="Ringkasan hasil" className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Transaksi</p>
          <p className="mt-1 text-xl font-semibold tabular">{formatNumber(data.total)}</p>
          {pb && <Delta current={data.total} previous={pb.n} previousLabel={pbLabel} />}
        </div>
        <div className="rounded-xl border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Omset bersih</p>
          <p className="mt-1 text-xl font-semibold tabular" title={formatRupiah(data.omset)}>
            {formatRupiahCompact(data.omset)}
          </p>
          {pb && <Delta current={data.omset} previous={pb.omset} previousLabel={pbLabel} />}
        </div>
        <div className="rounded-xl border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Barang terjual</p>
          <p className="mt-1 text-xl font-semibold tabular">{formatNumber(data.barang)}</p>
          {pb && <Delta current={data.barang} previous={pb.barang} previousLabel={pbLabel} />}
        </div>
      </section>
      {!pb && (
        <p className="mt-2 px-1 text-xs text-muted-foreground">
          Isi tanggal “dari” dan “sampai” untuk membandingkan dengan periode sebelumnya yang sama panjang.
        </p>
      )}

      <div className="mt-4 flex items-baseline justify-between px-1">
        <p aria-live="polite" className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{formatNumber(data.total)}</span> transaksi ditemukan
        </p>
        {data.total > 0 && (
          <p className="text-xs text-muted-foreground tabular">
            Menampilkan {formatNumber(from)}–{formatNumber(to)}
          </p>
        )}
      </div>

      {/* Tabel */}
      <div className="mt-2 overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1150px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tanggal</th>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Produk</th>
                <th className="px-4 py-2.5 text-right font-medium">Total bersih</th>
                <th className="px-4 py-2.5 font-medium">CS / ADV</th>
                <th className="px-4 py-2.5 font-medium">Pengiriman</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="w-8 px-2 py-2.5">
                  <span className="sr-only">Detail</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center text-muted-foreground">
                    Tidak ada transaksi yang cocok dengan filter.
                  </td>
                </tr>
              )}
              {data.rows.map((r) => {
                const produk = produkList(r);
                const detail = `/transaksi/${encodeURIComponent(r.kode_booking)}`;
                return (
                  <tr key={r.id} className="group relative border-t align-top hover:bg-muted/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div>{formatDate(r.tanggal_proses)}</div>
                      <Link
                        href={detail}
                        className="mt-0.5 block font-mono text-xs text-primary after:absolute after:inset-0 hover:underline"
                      >
                        {r.kode_booking}
                      </Link>
                    </td>
                    <td className="max-w-56 px-4 py-3">
                      <div className="truncate font-medium">{r.first_name || "—"}</div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">
                        {[r.contack, r.kota].filter(Boolean).join(" · ") || "—"}
                      </div>
                    </td>
                    <td className="max-w-52 px-4 py-3">
                      {produk.length === 0 ? (
                        "—"
                      ) : (
                        <>
                          <div className="truncate">
                            {produk[0].barang}
                            {produk[0].jumlah && <span className="text-muted-foreground"> × {produk[0].jumlah}</span>}
                          </div>
                          {produk.length > 1 && (
                            <div className="mt-0.5 text-xs text-muted-foreground">+{produk.length - 1} produk lain</div>
                          )}
                        </>
                      )}
                    </td>
                    <td className="tabular px-4 py-3 text-right whitespace-nowrap">
                      <div>{formatRupiah(r.omset)}</div>
                      {(r.ongkir > 0 || r.fee > 0 || r.diskon > 0) && (
                        <div className="mt-0.5 text-xs text-muted-foreground" title="Harga + ongkir + fee − diskon">
                          harga {formatRupiahCompact(r.total_harga)}
                        </div>
                      )}
                    </td>
                    <td className="max-w-40 px-4 py-3">
                      <div className="truncate" title={r.cs ?? undefined}>{r.kelompok_cs || r.cs || "—"}</div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground" title={r.adv ?? undefined}>
                        {r.kelompok_adv || r.adv || "—"}
                      </div>
                    </td>
                    <td className="max-w-52 px-4 py-3">
                      <div className="truncate">
                        {r.ekspedisi || "—"}
                        {(r.cara_bayar || r.tipe_pembayaran) && (
                          <span className="text-muted-foreground"> · {r.cara_bayar || r.tipe_pembayaran}</span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-xs text-muted-foreground">{r.resi || "—"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={r.status_paket} label={statusRingkas(statusMap, r.status_paket)} />
                        <PaymentBadge lunas={!!Number(r.lunas)} />
                      </div>
                    </td>
                    <td className="px-2 py-3 text-muted-foreground">
                      <ChevronRight className="size-4 opacity-40 group-hover:opacity-100" aria-hidden />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination page={f.page} pages={data.pages} base={base} />
      </div>
    </>
  );
}
