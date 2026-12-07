import type { Metadata } from "next";
import { Suspense } from "react";
import { requireMenu } from "@/lib/dal";
import { getAvailableMonths, resolveMonth, shiftMonth, toMonth } from "@/lib/queries/dashboard";
import { getPerforma } from "@/lib/queries/performa";
import { formatMonth, formatNumber, formatRupiah, formatRupiahCompact } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { MonthPicker } from "@/components/app/month-picker";
import { DailyBarChart } from "@/components/app/daily-bar-chart";
import { DashboardSkeleton } from "@/components/app/page-skeleton";
import { Delta, StatTile } from "@/components/app/stat-tile";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Performa" };

export default function PerformaPage({ searchParams }: PageProps<"/performa">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <PerformaContent searchParams={searchParams} />
    </Suspense>
  );
}

function ChartCard({
  title,
  description,
  total,
  children,
}: {
  title: string;
  description: string;
  total: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-baseline justify-between gap-2">
          <span>{title}</span>
          <span className="text-sm font-normal text-muted-foreground tabular">{total}</span>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

async function PerformaContent({ searchParams }: { searchParams: PageProps<"/performa">["searchParams"] }) {
  await requireMenu("/performa");
  const sp = await searchParams;
  const months = await getAvailableMonths(36);
  const month = await resolveMonth(typeof sp.bulan === "string" ? sp.bulan : undefined, months);
  const prevMonth = toMonth(shiftMonth(month.value, -1));
  const [cur, prev] = await Promise.all([getPerforma(month), getPerforma(prevMonth)]);
  const prevLabel = formatMonth(prevMonth.value);
  const t = cur.total;
  const p = prev.total;

  return (
    <>
      <PageHeader
        title="Report Performa"
        description={
          <>
            Perkembangan harian <strong className="font-medium text-foreground">{formatMonth(month.value)}</strong>{" "}
            berdasarkan tanggal proses transaksi dan tanggal daftar customer.
          </>
        }
        actions={<MonthPicker months={months} value={month.value} />}
      />

      <section aria-label="Total bulan ini" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Total customer baru" value={formatNumber(t.customerBaru)}>
          <Delta current={t.customerBaru} previous={p.customerBaru} previousLabel={prevLabel} />
        </StatTile>
        <StatTile label="Total transaksi" value={formatNumber(t.transaksi)}>
          <Delta current={t.transaksi} previous={p.transaksi} previousLabel={prevLabel} />
        </StatTile>
        <div className="rounded-xl border bg-card p-4 sm:p-5">
          <p className="text-sm text-muted-foreground">Total omset</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight" title={formatRupiah(t.omset)}>
            {formatRupiahCompact(t.omset)}
          </p>
          <div className="mt-1.5">
            <Delta current={t.omset} previous={p.omset} previousLabel={prevLabel} />
          </div>
        </div>
        <StatTile label="Total seluruh barang" value={formatNumber(t.barang)}>
          <Delta current={t.barang} previous={p.barang} previousLabel={prevLabel} />
        </StatTile>
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Customer baru" description="Customer terdaftar per tanggal" total={formatNumber(t.customerBaru)}>
          <DailyBarChart data={cur.points} dataKey="customerBaru" label="Customer baru" format="number" />
        </ChartCard>
        <ChartCard title="Transaksi" description="Jumlah transaksi per tanggal proses" total={formatNumber(t.transaksi)}>
          <DailyBarChart data={cur.points} dataKey="transaksi" label="Transaksi" format="number" />
        </ChartCard>
        <ChartCard
          title="Omset"
          description="Harga + ongkir + fee − diskon per tanggal proses"
          total={formatRupiahCompact(t.omset)}
        >
          <DailyBarChart data={cur.points} dataKey="omset" label="Omset" format="rupiah" />
        </ChartCard>
        <ChartCard
          title="Barang 1"
          description="Jumlah produk pertama di setiap transaksi"
          total={formatNumber(cur.points.reduce((s, x) => s + x.barang1, 0))}
        >
          <DailyBarChart data={cur.points} dataKey="barang1" label="Barang 1" format="number" />
        </ChartCard>
        <ChartCard
          title="Barang 2"
          description="Jumlah produk kedua di setiap transaksi"
          total={formatNumber(cur.points.reduce((s, x) => s + x.barang2, 0))}
        >
          <DailyBarChart data={cur.points} dataKey="barang2" label="Barang 2" format="number" />
        </ChartCard>
        <ChartCard
          title="Barang 3"
          description="Jumlah produk ketiga di setiap transaksi"
          total={formatNumber(cur.points.reduce((s, x) => s + x.barang3, 0))}
        >
          <DailyBarChart data={cur.points} dataKey="barang3" label="Barang 3" format="number" />
        </ChartCard>
      </div>
    </>
  );
}
