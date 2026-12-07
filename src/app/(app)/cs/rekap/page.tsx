import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Download, Search, X } from "lucide-react";
import { requireMenu } from "@/lib/dal";
import { CS_PAGE_SIZE, getRekapFu, selisihHari } from "@/lib/queries/cs";
import { formatDate, formatNumber } from "@/lib/format";
import { todayJakarta } from "@/lib/sql";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { NativeSelect } from "@/components/app/native-select";
import { Pagination } from "@/components/app/pagination";
import { KlasifikasiBadge } from "@/components/app/klasifikasi-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { HasilBadge } from "../hasil-badge";
import { parseRekapFilter, rekapQuery } from "./filter";

export const metadata: Metadata = { title: "Rekap Aktivitas Follow Up" };

export default function RekapPage({ searchParams }: PageProps<"/cs/rekap">) {
  return (
    <>
      <PageHeader
        title="Rekap Aktivitas Follow Up"
        description="Setiap follow up yang dicatat CS, beserta respon customer."
      />
      <Suspense fallback={<TableSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

async function Content({ searchParams }: { searchParams: PageProps<"/cs/rekap">["searchParams"] }) {
  await requireMenu("/cs/rekap");
  const f = await parseRekapFilter(await searchParams);
  const data = await getRekapFu(f);
  const qs = rekapQuery(f);
  const hariIni = todayJakarta();
  const from = data.total === 0 ? 0 : (f.page - 1) * CS_PAGE_SIZE + 1;
  const to = Math.min(f.page * CS_PAGE_SIZE, data.total);

  return (
    <>
      <form method="get" className="rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_2fr_auto]">
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Tanggal follow up dari</span>
            <Input type="date" name="dari" defaultValue={f.dari} className="h-9" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Sampai</span>
            <Input type="date" name="sampai" defaultValue={f.sampai} className="h-9" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Respon</span>
            <NativeSelect name="hasil" defaultValue={f.hasil ?? ""}>
              <option value="">Semua</option>
              <option value="1">Positif</option>
              <option value="0">Negatif</option>
            </NativeSelect>
          </label>
          <label className="relative block">
            <span className="mb-1 block text-xs text-muted-foreground">Cari</span>
            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={f.q} placeholder="Nama customer, no. HP, CS" className="h-9 pl-8" />
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" className="h-9 px-4">
              Cari
            </Button>
            {!f.bawaan || f.hasil || f.q ? (
              <Link href="/cs/rekap" className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>
                <X aria-hidden /> Reset
              </Link>
            ) : null}
          </div>
        </div>
      </form>

      <section aria-label="Ringkasan" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Follow up" value={formatNumber(data.total)} note={`${formatDate(f.dari)} – ${formatDate(f.sampai)}`} />
        <Tile label="Customer" value={formatNumber(data.customer)} note="customer berbeda" />
        <Tile label="Positif" value={formatNumber(data.positif)} note={`${pct(data.positif, data.total)} dari follow up`} />
        <Tile label="Negatif" value={formatNumber(data.negatif)} note={`${pct(data.negatif, data.total)} dari follow up`} />
      </section>

      <div className="mt-6 mb-2 flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-base font-semibold">Detail follow up</h2>
        <div className="flex items-center gap-3">
          {data.total > 0 && (
            <p className="text-xs text-muted-foreground tabular">
              {formatNumber(from)}–{formatNumber(to)} dari {formatNumber(data.total)}
            </p>
          )}
          <a href={`/cs/rekap/export?${qs}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <Download aria-hidden /> Download Excel
          </a>
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tanggal follow up</th>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Alamat</th>
                <th className="px-4 py-2.5 text-right font-medium">RO</th>
                <th className="px-4 py-2.5 font-medium">Transaksi terakhir</th>
                <th className="px-4 py-2.5 font-medium">Klasifikasi</th>
                <th className="px-4 py-2.5 font-medium">Respon</th>
                <th className="px-4 py-2.5 font-medium">CS</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center text-muted-foreground">
                    Tidak ada follow up pada periode ini.
                  </td>
                </tr>
              )}
              {data.rows.map((r) => {
                const alamat = [r.alamat_customer, r.kecamatan, r.kabupaten, r.provinsi && `Prov. ${r.provinsi}`]
                  .filter(Boolean)
                  .join(", ");
                const rentang = selisihHari(r.tgl_terakhir, hariIni);
                return (
                  <tr key={r.id_cs} className="border-t align-top hover:bg-muted/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDate(r.tgl_fu)}
                      <div className="text-xs text-muted-foreground">{r.tgl_fu.slice(11, 16)}</div>
                    </td>
                    <td className="max-w-52 px-4 py-3">
                      <div className="truncate font-medium">{r.nama_cust || "—"}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground tabular">{r.hp_cust}</div>
                    </td>
                    <td className="max-w-72 px-4 py-3">
                      <div className="line-clamp-2 text-xs text-muted-foreground" title={alamat}>
                        {alamat || "—"}
                      </div>
                    </td>
                    <td className="tabular px-4 py-3 text-right">{r.ro_count || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDate(r.tgl_terakhir)}
                      {rentang !== null && (
                        <div className="text-xs text-muted-foreground tabular">{formatNumber(rentang)} hari lalu</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <KlasifikasiBadge value={r.klasifikasi} />
                    </td>
                    <td className="max-w-56 px-4 py-3">
                      <HasilBadge hasil={r.hasil_fu} />
                      {r.keterangan && (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground" title={r.keterangan}>
                          {r.keterangan}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">{r.nama_cs || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination page={f.page} pages={data.pages} base={`/cs/rekap?${qs}`} />
      </div>
    </>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular">{value}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
