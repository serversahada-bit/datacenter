import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { verifySession } from "@/lib/dal";
import { ROLE } from "@/lib/menu";
import { getJadwalFu } from "@/lib/queries/cs";
import { todayJakarta } from "@/lib/sql";
import {
  getAvailableMonths,
  getDaily,
  getSummary,
  getTopCs,
  resolveMonth,
} from "@/lib/queries/dashboard";
import {
  formatMonth,
  formatNumber,
  formatRupiah,
  formatRupiahCompact,
} from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { Delta, StatTile } from "@/components/app/stat-tile";
import { DailyBarChart } from "@/components/app/daily-bar-chart";
import { MonthPicker } from "@/components/app/month-picker";
import { DashboardSkeleton } from "@/components/app/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardContent({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const session = await verifySession();
  const sp = await searchParams;
  const bulanParam = typeof sp.bulan === "string" ? sp.bulan : undefined;

  const months = await getAvailableMonths();
  const month = await resolveMonth(bulanParam, months);
  const [summary, daily, topCs] = await Promise.all([
    getSummary(month),
    getDaily(month),
    getTopCs(month),
  ]);
  const { current: cur, previous: prev } = summary;
  const prevLabel = formatMonth(summary.previousMonth);
  const maxCsOmset = Math.max(1, ...topCs.map((c) => c.omset));
  const firstName = session.nama.split(/\s+/)[0];

  return (
    <>
      <PageHeader
        title={`Halo, ${firstName}`}
        description={
          <>
            Ringkasan transaksi <strong className="font-medium text-foreground">{formatMonth(month.value)}</strong>{" "}
            berdasarkan tanggal proses.
          </>
        }
        actions={<MonthPicker months={months} value={month.value} />}
      />

      {session.level === ROLE.CS && (
        <Suspense fallback={null}>
          <FollowUpHariIni />
        </Suspense>
      )}

      {/* Angka utama */}
      <section aria-label="Ringkasan bulan ini" className="grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="rounded-xl border bg-card p-5 sm:col-span-2 lg:col-span-1">
          <p className="text-sm text-muted-foreground">Omset</p>
          <p className="mt-2 text-5xl font-semibold tracking-tight">{formatRupiahCompact(cur.omset)}</p>
          <p className="mt-1 text-sm text-muted-foreground">{formatRupiah(cur.omset)}</p>
          <div className="mt-2">
            <Delta current={cur.omset} previous={prev.omset} previousLabel={prevLabel} />
          </div>
        </div>
        <StatTile label="Transaksi" value={formatNumber(cur.transaksi)}>
          <Delta current={cur.transaksi} previous={prev.transaksi} previousLabel={prevLabel} />
        </StatTile>
        <StatTile label="Barang terjual" value={formatNumber(cur.barang)}>
          <Delta current={cur.barang} previous={prev.barang} previousLabel={prevLabel} />
        </StatTile>
        <StatTile label="Customer baru" value={formatNumber(cur.customerBaru)}>
          <Delta current={cur.customerBaru} previous={prev.customerBaru} previousLabel={prevLabel} />
        </StatTile>
      </section>

      {/* Grafik harian */}
      <section aria-label="Grafik harian" className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Omset per hari</CardTitle>
            <CardDescription>Harga + ongkir + fee − diskon per tanggal proses</CardDescription>
          </CardHeader>
          <CardContent>
            <DailyBarChart data={daily} dataKey="omset" label="Omset" format="rupiah" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Transaksi per hari</CardTitle>
            <CardDescription>Jumlah transaksi per tanggal proses</CardDescription>
          </CardHeader>
          <CardContent>
            <DailyBarChart data={daily} dataKey="transaksi" label="Transaksi" format="number" />
          </CardContent>
        </Card>
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-[1fr_1.1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Customer baru per hari</CardTitle>
            <CardDescription>Berdasarkan tanggal registrasi customer</CardDescription>
          </CardHeader>
          <CardContent>
            <DailyBarChart data={daily} dataKey="customerBaru" label="Customer baru" format="number" height={220} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>CS teratas</CardTitle>
            <CardDescription>Berdasarkan omset {formatMonth(month.value)}</CardDescription>
          </CardHeader>
          <CardContent>
            {topCs.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Belum ada transaksi bulan ini.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-2 font-normal">CS</th>
                    <th className="pb-2 text-right font-normal">Transaksi</th>
                    <th className="pb-2 pl-4 font-normal">Omset</th>
                  </tr>
                </thead>
                <tbody>
                  {topCs.map((c) => (
                    <tr key={c.cs} className="border-t">
                      <td className="max-w-40 truncate py-2 pr-2 font-medium">{c.cs}</td>
                      <td className="tabular py-2 text-right">{formatNumber(c.transaksi)}</td>
                      <td className="py-2 pl-4">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded-full bg-muted">
                            <div
                              className="h-2 rounded-full bg-chart-1"
                              style={{ width: `${(c.omset / maxCsOmset) * 100}%` }}
                            />
                          </div>
                          <span className="tabular w-24 text-right text-xs text-muted-foreground">
                            {formatRupiahCompact(c.omset)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {session.level !== ROLE.CS && (
              <Link
                href={`/transaksi?dari=${month.start}&sampai=${month.end}`}
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Lihat semua transaksi bulan ini <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            )}
          </CardContent>
        </Card>
      </section>
    </>
  );
}

/** Ringkasan follow up hari ini untuk akun CS (pengganti grafik follow-up di dashboard CS PHP). */
async function FollowUpHariIni() {
  const jadwal = await getJadwalFu(todayJakarta());
  const positif = jadwal.filter((r) => r.hasil_hari_ini === "1").length;
  const negatif = jadwal.filter((r) => r.hasil_hari_ini === "0").length;
  const belum = jadwal.length - positif - negatif;
  return (
    <section
      aria-label="Follow up hari ini"
      className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card px-5 py-4"
    >
      <div>
        <p className="text-sm font-medium">Follow up hari ini</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          <span className="font-medium text-foreground tabular">{formatNumber(positif + negatif)}</span> dari{" "}
          {formatNumber(jadwal.length)} customer di jadwal sudah dihubungi · {formatNumber(positif)} positif ·{" "}
          {formatNumber(negatif)} negatif
        </p>
      </div>
      <Link
        href={belum ? "/cs/customer?status=belum" : "/cs/performa"}
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        {belum ? `${formatNumber(belum)} belum di-follow up` : "Lihat performa harian"}{" "}
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </section>
  );
}
