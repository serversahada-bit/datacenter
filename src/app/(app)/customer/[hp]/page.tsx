import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { findMenu, isSuperAdmin, requireMenu } from "@/lib/dal";
import { getCustomerByHp, getRiwayatOrder, type RiwayatOrder } from "@/lib/queries/customer";
import { getStatusRingkasMap, statusRingkas } from "@/lib/queries/lookup";
import { statusGroup } from "@/lib/status-paket";
import { formatDate, formatNumber, formatRupiah, formatRupiahCompact } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { KlasifikasiBadge } from "@/components/app/klasifikasi-badge";
import { StatTile } from "@/components/app/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { UbahKlasifikasiForm } from "../klasifikasi-forms";

export const metadata: Metadata = { title: "Detail Customer" };

export default function CustomerDetailPage({ params }: PageProps<"/customer/[hp]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Detail params={params} />
    </Suspense>
  );
}

function produkText(o: RiwayatOrder) {
  return ([1, 2, 3, 4, 5] as const)
    .map((i) => {
      const b = o[`barang_${i}`]?.trim();
      const j = o[`jumlah_${i}`];
      return b ? (j ? `${b} × ${j}` : b) : null;
    })
    .filter(Boolean)
    .join(", ");
}

async function Detail({ params }: { params: PageProps<"/customer/[hp]">["params"] }) {
  await requireMenu("/customer");
  const { hp } = await params;
  if (!/^\d{5,20}$/.test(hp)) notFound();

  const [c, orders, statusMap, superAdmin, menuTransaksi] = await Promise.all([
    getCustomerByHp(hp),
    getRiwayatOrder(hp),
    getStatusRingkasMap(),
    isSuperAdmin(),
    findMenu("/transaksi"),
  ]);
  if (!c && orders.length === 0) notFound();

  const nama = c?.nama_customer || orders[0]?.first_name || hp;
  const total = orders.reduce((s, o) => s + Number(o.omset), 0);
  const selesai = orders.filter((o) => statusGroup(o.status_paket) === "selesai").length;
  const retur = orders.filter((o) => statusGroup(o.status_paket) === "retur").length;
  const pertama = orders.at(-1)?.tanggal_proses;

  return (
    <>
      <Link href="/customer" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Data Customer
      </Link>
      <PageHeader
        title={nama}
        description={
          <>
            {c?.hp_customer ?? hp}
            {c?.tgl_reg && <> · terdaftar {formatDate(c.tgl_reg)} {c.tgl_reg.slice(11, 16)}</>}
          </>
        }
        actions={
          orders.length > 0 && (
            <a href={`/customer/${hp}/export`} className={cn(buttonVariants({ variant: "outline" }), "h-9")}>
              <Download aria-hidden /> Download riwayat
            </a>
          )
        }
      />

      <section aria-label="Ringkasan customer" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Jumlah order" value={formatNumber(orders.length)}>
          <p className="text-xs text-muted-foreground">
            {pertama ? `Sejak ${formatDate(pertama)}` : "Belum ada order"}
          </p>
        </StatTile>
        <StatTile label="Total belanja" value={formatRupiahCompact(total)}>
          <p className="text-xs text-muted-foreground">{formatRupiah(total)}</p>
        </StatTile>
        <StatTile label="Paket selesai" value={formatNumber(selesai)}>
          <p className="text-xs text-muted-foreground">{formatNumber(retur)} retur / batal</p>
        </StatTile>
        <div className="rounded-xl border bg-card p-4 sm:p-5">
          <p className="text-sm text-muted-foreground">Klasifikasi</p>
          <div className="mt-2">
            {superAdmin && c ? (
              <UbahKlasifikasiForm id={c.id_customer} value={c.klasifikasi} />
            ) : (
              <KlasifikasiBadge value={c?.klasifikasi ?? null} />
            )}
          </div>
        </div>
      </section>

      {c && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Informasi customer</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
              {[
                ["Alamat", [c.alamat_customer, c.desa].filter(Boolean).join(", ")],
                ["Wilayah", [c.kecamatan, c.kabupaten, c.provinsi && `Prov. ${c.provinsi}`].filter(Boolean).join(", ")],
                ["Order terakhir", c.tgl_terakhir ? `${formatDate(c.tgl_terakhir)} ${c.tgl_terakhir.slice(11, 16)}` : ""],
                ["ADV / CRM", [c.adv, c.crm].filter(Boolean).join(" · ")],
                ["RO di sheet", c.ro_sheet ? `${c.ro_sheet} (hitungan sheet: ${c.ro_count ?? "—"})` : ""],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[8rem_1fr] gap-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="break-words">{v || "—"}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}

      <h2 className="mt-8 mb-2 px-1 text-base font-semibold">Riwayat order</h2>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tanggal</th>
                <th className="px-4 py-2.5 font-medium">Produk</th>
                <th className="px-4 py-2.5 text-right font-medium">Total bersih</th>
                <th className="px-4 py-2.5 font-medium">CS / ADV</th>
                <th className="px-4 py-2.5 font-medium">Tujuan</th>
                <th className="px-4 py-2.5 font-medium">Status paket</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                    Belum ada order dengan nomor ini.
                  </td>
                </tr>
              )}
              {orders.map((o) => (
                <tr key={o.kode_booking} className="border-t align-top hover:bg-muted/40">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div>{formatDate(o.tanggal_proses)}</div>
                    {menuTransaksi ? (
                      <Link
                        href={`/transaksi/${encodeURIComponent(o.kode_booking)}`}
                        className="mt-0.5 block font-mono text-xs text-primary hover:underline"
                      >
                        {o.kode_booking}
                      </Link>
                    ) : (
                      <div className="mt-0.5 font-mono text-xs text-muted-foreground">{o.kode_booking}</div>
                    )}
                  </td>
                  <td className="max-w-72 px-4 py-3">{produkText(o) || "—"}</td>
                  <td className="tabular px-4 py-3 text-right whitespace-nowrap">{formatRupiah(o.omset)}</td>
                  <td className="max-w-40 px-4 py-3">
                    <div className="truncate">{o.cs || "—"}</div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">{o.adv || "—"}</div>
                  </td>
                  <td className="max-w-60 px-4 py-3">
                    <div className="truncate">{o.kota || "—"}</div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">{o.alamat}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={o.status_paket} label={statusRingkas(statusMap, o.status_paket)} />
                    <div className="mt-1 text-xs text-muted-foreground">{o.ekspedisi}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
