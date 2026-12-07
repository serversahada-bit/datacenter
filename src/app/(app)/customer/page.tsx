import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight, Repeat, Search, X } from "lucide-react";
import { isSuperAdmin, requireMenu } from "@/lib/dal";
import {
  countBelumKlasifikasi,
  CUSTOMER_PAGE_SIZE,
  customerFilterParams,
  getCustomers,
  parseCustomerFilter,
} from "@/lib/queries/customer";
import { CUSTOMER_COLUMNS } from "@/lib/export-columns";
import { formatDate, formatNumber, formatRupiah, formatRupiahCompact } from "@/lib/format";
import { todayJakarta } from "@/lib/sql";
import { PageHeader } from "@/components/app/page-header";
import { NativeSelect } from "@/components/app/native-select";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { Pagination } from "@/components/app/pagination";
import { ExportSheet } from "@/components/app/export-sheet";
import { KlasifikasiBadge } from "@/components/app/klasifikasi-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { KlasifikasiOtomatisButton } from "./klasifikasi-forms";

export const metadata: Metadata = { title: "Customer" };

export default function CustomerPage({ searchParams }: PageProps<"/customer">) {
  return (
    <>
      <PageHeader
        title="Data Customer"
        description="Customer diurutkan dari tanggal order terakhir. Klik baris untuk melihat riwayat order."
      />
      <Suspense fallback={<TableSkeleton />}>
        <CustomerContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function shiftDays(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function CustomerContent({ searchParams }: { searchParams: PageProps<"/customer">["searchParams"] }) {
  await requireMenu("/customer");
  const f = parseCustomerFilter(await searchParams);
  const superAdmin = await isSuperAdmin();
  const [data, belum] = await Promise.all([
    getCustomers(f),
    superAdmin ? countBelumKlasifikasi() : Promise.resolve(0),
  ]);

  const params = customerFilterParams(f);
  const base = params.toString() ? `/customer?${params}` : "/customer";
  const filtered = params.toString() !== "";
  const from = data.total === 0 ? 0 : (f.page - 1) * CUSTOMER_PAGE_SIZE + 1;
  const to = Math.min(f.page * CUSTOMER_PAGE_SIZE, data.total);

  const today = todayJakarta();
  const monthStart = today.slice(0, 8) + "01";
  const preset = (dari: string, sampai: string, label: string) => {
    const p = customerFilterParams({ ...f, dari, sampai, page: 1 });
    const active = f.dari === dari && f.sampai === sampai;
    return (
      <Link
        key={label}
        href={`/customer?${p}`}
        className={cn(
          "rounded-md border px-2 py-1 text-xs hover:bg-muted",
          active && "border-primary/40 bg-accent font-medium text-accent-foreground",
        )}
      >
        {label}
      </Link>
    );
  };

  return (
    <>
      <form method="get" className="rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
          <label className="relative block">
            <span className="mb-1 block text-xs text-muted-foreground">Nama atau no. HP</span>
            <Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={f.q} placeholder="mis. Siti atau 0812…" className="h-9 pl-8" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Order terakhir dari</span>
            <Input type="date" name="dari" defaultValue={f.dari} className="h-9" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Sampai</span>
            <Input type="date" name="sampai" defaultValue={f.sampai} className="h-9" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">Klasifikasi</span>
            <NativeSelect name="klas" defaultValue={f.klas ?? ""}>
              <option value="">Semua</option>
              <option value="1">Silver</option>
              <option value="2">Gold</option>
              <option value="3">Platinum</option>
              <option value="belum">Belum diklasifikasi</option>
            </NativeSelect>
          </label>
          <label className="flex items-end">
            <span className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-sm has-checked:border-primary/40 has-checked:bg-accent">
              <input type="checkbox" name="ro" value="1" defaultChecked={f.ro} className="size-4 accent-[var(--primary)]" />
              <Repeat className="size-4 text-muted-foreground" aria-hidden />
              Hanya repeat order
            </span>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">Cepat:</span>
          {preset(today, today, "Hari ini")}
          {preset(shiftDays(today, -6), today, "7 hari")}
          {preset(shiftDays(today, -29), today, "30 hari")}
          {preset(monthStart, today, "Bulan ini")}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          <Button type="submit" className="h-9 px-4">
            Cari
          </Button>
          {filtered && (
            <Link href="/customer" className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>
              <X aria-hidden /> Reset
            </Link>
          )}
          <div className="ml-auto flex flex-wrap items-start gap-2">
            {superAdmin && <KlasifikasiOtomatisButton belum={belum} />}
            <ExportSheet
              action="/customer/export"
              params={Object.fromEntries(params.entries())}
              columns={CUSTOMER_COLUMNS}
              summary={`${formatNumber(data.total)} customer`}
            />
          </div>
        </div>
      </form>

      {f.ro && (
        <p className="mt-3 px-1 text-xs text-muted-foreground">
          Repeat order = tanggal order terakhir berbeda dari tanggal daftar, tidak termasuk customer Shopee, TikTok,
          Lazada, dan Tokopedia.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 px-1">
        <p aria-live="polite" className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{formatNumber(data.total)}</span> customer
          {data.periode && (
            <>
              {" "}· {formatNumber(data.periode.orders)} order di periode ini · {formatNumber(data.periode.barang)} qty
              produk ·{" "}
              <span className="font-medium text-foreground" title={formatRupiah(data.periode.omset)}>
                {formatRupiahCompact(data.periode.omset)}
              </span>
            </>
          )}
        </p>
        {data.total > 0 && (
          <p className="text-xs text-muted-foreground tabular">
            Menampilkan {formatNumber(from)}–{formatNumber(to)}
          </p>
        )}
      </div>

      <div className="mt-2 overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Alamat</th>
                <th className="px-4 py-2.5 font-medium">Terdaftar</th>
                <th className="px-4 py-2.5 font-medium">Order terakhir</th>
                <th className="px-4 py-2.5 text-right font-medium">Order</th>
                <th className="px-4 py-2.5 text-right font-medium">Total belanja</th>
                <th className="px-4 py-2.5 font-medium">Klasifikasi</th>
                <th className="w-8 px-2 py-2.5">
                  <span className="sr-only">Detail</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center text-muted-foreground">
                    Tidak ada customer yang cocok dengan pencarian.
                  </td>
                </tr>
              )}
              {data.rows.map((c) => {
                const ro = c.tgl_reg !== c.tgl_terakhir;
                return (
                  <tr key={c.id_customer} className="group relative border-t align-top hover:bg-muted/40">
                    <td className="max-w-56 px-4 py-3">
                      <Link
                        href={`/customer/${c.hp}`}
                        className="block truncate font-medium after:absolute after:inset-0 hover:underline"
                      >
                        {c.nama_customer || "—"}
                      </Link>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">{c.hp_customer}</div>
                    </td>
                    <td className="max-w-64 px-4 py-3">
                      <div className="line-clamp-2 text-xs">
                        {[c.alamat_customer, c.kecamatan, c.kabupaten, c.provinsi && `Prov. ${c.provinsi}`]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(c.tgl_reg)}</td>
                    <td className="max-w-52 px-4 py-3">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        {formatDate(c.tgl_terakhir)}
                        {ro && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded bg-accent px-1 text-[11px] font-medium text-accent-foreground"
                            title="Repeat order: tanggal order terakhir berbeda dari tanggal daftar"
                          >
                            <Repeat className="size-3" aria-hidden /> RO
                          </span>
                        )}
                      </div>
                      {c.terakhir && (
                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                          {c.terakhir.barang_1 || "—"}
                          {c.terakhir.jumlah_1 && ` × ${c.terakhir.jumlah_1}`} · {formatRupiahCompact(c.terakhir.omset)}
                        </div>
                      )}
                    </td>
                    <td className="tabular px-4 py-3 text-right">
                      {formatNumber(c.jumlah_order)}
                      {c.ro_sheet && (
                        <div className="mt-0.5 text-xs text-muted-foreground" title="RO di Google Sheets">
                          sheet {c.ro_sheet}
                        </div>
                      )}
                    </td>
                    <td className="tabular px-4 py-3 text-right whitespace-nowrap">{formatRupiah(c.total_belanja)}</td>
                    <td className="px-4 py-3">
                      <KlasifikasiBadge value={c.klasifikasi} />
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
