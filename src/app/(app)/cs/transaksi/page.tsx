import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Download, Search, X } from "lucide-react";
import { requireMenu } from "@/lib/dal";
import { CS_PAGE_SIZE, getBulanTransaksi, getCsTransaksi, type CsTransaksiRow } from "@/lib/queries/cs";
import { formatDate, formatMonth, formatNumber, formatRupiah, formatRupiahCompact } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { MonthPicker } from "@/components/app/month-picker";
import { Pagination } from "@/components/app/pagination";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { parseCsTransaksiFilter } from "./filter";

export const metadata: Metadata = { title: "Transaksi" };

export default function CsTransaksiPage({ searchParams }: PageProps<"/cs/transaksi">) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function barangList(r: CsTransaksiRow) {
  return ([1, 2, 3, 4, 5] as const)
    .map((i) => ({ nama: r[`barang_${i}`]?.trim(), jumlah: r[`jumlah_${i}`], harga: r[`harga_${i}`] }))
    .filter((b) => b.nama);
}

async function Content({ searchParams }: { searchParams: PageProps<"/cs/transaksi">["searchParams"] }) {
  await requireMenu("/cs/transaksi");
  const bulanTersedia = await getBulanTransaksi();
  const f = parseCsTransaksiFilter(await searchParams, bulanTersedia);
  const data = await getCsTransaksi(f);
  const qs = new URLSearchParams({ bulan: f.bulan });
  if (f.q) qs.set("q", f.q);
  const from = data.total === 0 ? 0 : (f.page - 1) * CS_PAGE_SIZE + 1;
  const to = Math.min(f.page * CS_PAGE_SIZE, data.total);

  return (
    <>
      <PageHeader
        title="Transaksi"
        description={
          <>
            Semua transaksi <strong className="font-medium text-foreground">{formatMonth(f.bulan)}</strong> menurut
            tanggal input (timestamp), diurutkan per nomor HP.
          </>
        }
        actions={
          <>
            <MonthPicker months={bulanTersedia} value={f.bulan} />
            <a href={`/cs/transaksi/export?${qs}`} className={cn(buttonVariants({ variant: "outline" }), "h-9")}>
              <Download aria-hidden /> Download Excel
            </a>
          </>
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <form method="get" className="flex w-full max-w-md items-center gap-2">
          <input type="hidden" name="bulan" value={f.bulan} />
          <label className="relative flex-1">
            <span className="sr-only">Cari</span>
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={f.q} placeholder="Kode booking, resi, nama, no. HP, CS" className="h-9 pl-8" />
          </label>
          <Button type="submit" className="h-9">
            Cari
          </Button>
          {f.q && (
            <Link href={`/cs/transaksi?bulan=${f.bulan}`} className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>
              <X aria-hidden /> Reset
            </Link>
          )}
        </form>
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground tabular">{formatNumber(data.total)}</span> transaksi · total harga{" "}
          <span className="font-medium text-foreground tabular" title={formatRupiah(data.totalHarga)}>
            {formatRupiahCompact(data.totalHarga)}
          </span>
        </p>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1200px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tanggal</th>
                <th className="px-4 py-2.5 font-medium">Kode booking / resi</th>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Barang</th>
                <th className="px-4 py-2.5 font-medium">Pengiriman</th>
                <th className="px-4 py-2.5 font-medium">ADV / CS</th>
                <th className="px-4 py-2.5 text-right font-medium">RO</th>
                <th className="px-4 py-2.5 text-right font-medium">Ongkir</th>
                <th className="px-4 py-2.5 text-right font-medium">Total harga</th>
                <th className="px-4 py-2.5 text-right font-medium">Fee</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-16 text-center text-muted-foreground">
                    {f.q ? "Tidak ada transaksi yang cocok." : "Belum ada transaksi di bulan ini."}
                  </td>
                </tr>
              )}
              {data.rows.map((r) => {
                const alamat = [r.alamat, r.kecamatan, r.kota, r.provinsi && `Prov. ${r.provinsi}`]
                  .filter(Boolean)
                  .join(", ");
                const barang = barangList(r);
                return (
                  <tr key={r.kode_booking} className="border-t align-top hover:bg-muted/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDate(r.time_stamp)}
                      <div className="text-xs text-muted-foreground">{r.time_stamp?.slice(11, 16)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs">{r.kode_booking}</div>
                      <div className="mt-0.5 font-mono text-xs text-muted-foreground">{r.resi || "—"}</div>
                    </td>
                    <td className="max-w-64 px-4 py-3">
                      <div className="truncate font-medium">{r.first_name || "—"}</div>
                      <div className="text-xs text-muted-foreground tabular">{r.contack}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground" title={alamat}>
                        {alamat}
                      </div>
                    </td>
                    <td className="max-w-60 px-4 py-3">
                      {barang.length === 0 ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <ul className="space-y-0.5 text-xs">
                          {barang.map((b, i) => (
                            <li key={i}>
                              {b.nama} <span className="text-muted-foreground tabular">× {formatNumber(b.jumlah)}</span>
                              {b.harga > 0 && (
                                <span className="text-muted-foreground tabular"> · {formatRupiah(b.harga)}</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div>{r.ekspedisi || "—"}</div>
                      <div className="text-xs text-muted-foreground">{r.tipe_pembayaran}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{r.adv || "—"}</div>
                      <div className="text-xs text-muted-foreground">{r.cs}</div>
                    </td>
                    <td className="tabular px-4 py-3 text-right">{r.ro || "—"}</td>
                    <td className="tabular px-4 py-3 text-right whitespace-nowrap">{formatRupiah(r.ongkir)}</td>
                    <td className="tabular px-4 py-3 text-right whitespace-nowrap">{formatRupiah(r.total_harga)}</td>
                    <td className="tabular px-4 py-3 text-right whitespace-nowrap">{formatRupiah(r.fee)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {data.total > 0 && (
          <p className="border-t px-4 py-2 text-xs text-muted-foreground tabular">
            {formatNumber(from)}–{formatNumber(to)} dari {formatNumber(data.total)}
          </p>
        )}
        <Pagination page={f.page} pages={data.pages} base={`/cs/transaksi?${qs}`} />
      </div>
    </>
  );
}
