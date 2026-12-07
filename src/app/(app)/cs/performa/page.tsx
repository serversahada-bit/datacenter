import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { findMenu, requireMenu } from "@/lib/dal";
import { geserTanggal, getFuHarian, getFuPerCs, getJadwalFu } from "@/lib/queries/cs";
import { formatDate, formatNumber } from "@/lib/format";
import { todayJakarta } from "@/lib/sql";
import { PageHeader } from "@/components/app/page-header";
import { DashboardSkeleton } from "@/components/app/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FuHarianChart } from "./fu-chart";

export const metadata: Metadata = { title: "Performa Harian" };

const HARI_TREN = 14;

export default function PerformaHarianPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireMenu("/cs/performa");
  const hariIni = todayJakarta();
  const dari = geserTanggal(hariIni, -(HARI_TREN - 1));
  const [jadwal, tren, perCs, menuList] = await Promise.all([
    getJadwalFu(hariIni),
    getFuHarian(dari, hariIni),
    getFuPerCs(dari, hariIni),
    findMenu("/cs/customer"),
  ]);
  const hari = tren[tren.length - 1] ?? { positif: 0, negatif: 0 };
  const sudahJadwal = jadwal.filter((r) => r.hasil_hari_ini !== null).length;
  const belum = jadwal.length - sudahJadwal;
  const totalHari = hari.positif + hari.negatif;
  const maxCs = Math.max(1, ...perCs.map((c) => c.positif + c.negatif));

  const seg = [
    { label: "Positif", n: hari.positif, cls: "bg-chart-3" },
    { label: "Negatif", n: hari.negatif, cls: "bg-chart-2" },
    { label: "Belum di-follow up", n: belum, cls: "bg-muted" },
  ];
  const segTotal = Math.max(1, seg.reduce((s, x) => s + x.n, 0));

  return (
    <>
      <PageHeader
        title="Performa Harian"
        description={
          <>
            Follow up customer hari ini, <strong className="font-medium text-foreground">{formatDate(hariIni)}</strong>.
          </>
        }
      />

      <section aria-label="Hari ini" className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Jadwal follow up hari ini</CardTitle>
            <CardDescription>
              {formatNumber(sudahJadwal)} dari {formatNumber(jadwal.length)} customer di jadwal sudah dihubungi
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
              {seg.map((s) =>
                s.n > 0 && s.cls !== "bg-muted" ? (
                  <div key={s.label} className={s.cls} style={{ width: `${(s.n / segTotal) * 100}%` }} />
                ) : null,
              )}
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-3">
              {seg.map((s) => (
                <div key={s.label}>
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className={`size-2.5 rounded-[2px] ${s.cls} ${s.cls === "bg-muted" ? "border" : ""}`} aria-hidden />
                    {s.label}
                  </dt>
                  <dd className="mt-1 text-2xl font-semibold tabular">{formatNumber(s.n)}</dd>
                </div>
              ))}
            </dl>
            {totalHari !== sudahJadwal && (
              <p className="mt-3 text-xs text-muted-foreground">
                Total follow up hari ini {formatNumber(totalHari)} customer, termasuk yang di luar jadwal.
              </p>
            )}
            {menuList && (
              <Link
                href={belum ? "/cs/customer?status=belum" : "/cs/customer"}
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                {belum ? `Follow up ${formatNumber(belum)} customer lagi` : "Lihat list customer"}{" "}
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Per CS</CardTitle>
            <CardDescription>
              {HARI_TREN} hari terakhir ({formatDate(dari)} – {formatDate(hariIni)})
            </CardDescription>
          </CardHeader>
          <CardContent>
            {perCs.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Belum ada follow up.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-2 font-normal">CS</th>
                    <th className="pb-2 text-right font-normal">Positif</th>
                    <th className="pb-2 text-right font-normal">Negatif</th>
                    <th className="pb-2 pl-4 font-normal">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {perCs.map((c) => (
                    <tr key={c.cs} className="border-t">
                      <td className="max-w-32 truncate py-2 pr-2 font-medium">{c.cs}</td>
                      <td className="tabular py-2 text-right">{formatNumber(c.positif)}</td>
                      <td className="tabular py-2 text-right">{formatNumber(c.negatif)}</td>
                      <td className="py-2 pl-4">
                        <div className="flex items-center gap-2">
                          <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-muted">
                            <div className="bg-chart-3" style={{ width: `${(c.positif / maxCs) * 100}%` }} />
                            <div className="bg-chart-2" style={{ width: `${(c.negatif / maxCs) * 100}%` }} />
                          </div>
                          <span className="tabular w-10 text-right text-xs text-muted-foreground">
                            {formatNumber(c.positif + c.negatif)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </section>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Follow up per hari</CardTitle>
          <CardDescription>
            Customer yang dihubungi per hari, {HARI_TREN} hari terakhir. Bila satu customer dihubungi dua kali di hari
            yang sama, yang dihitung hasil terakhirnya.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FuHarianChart data={tren} />
        </CardContent>
      </Card>
    </>
  );
}
