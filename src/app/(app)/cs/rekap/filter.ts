import "server-only";
import { spDate, spPage, spStr, todayJakarta } from "@/lib/sql";
import { geserTanggal, getFuTerakhir, type RekapFilter } from "@/lib/queries/cs";

type SP = Record<string, string | string[] | undefined>;

/** Rentang bawaan: 30 hari sampai tanggal follow up terakhir yang tercatat (atau hari ini). */
export async function parseRekapFilter(sp: SP): Promise<RekapFilter & { bawaan: boolean }> {
  let dari = spDate(sp, "dari");
  let sampai = spDate(sp, "sampai");
  const bawaan = !dari && !sampai;
  if (!dari || !sampai) {
    const akhir = sampai ?? (await getFuTerakhir()) ?? todayJakarta();
    sampai = akhir;
    dari ??= geserTanggal(akhir, -29);
  }
  if (dari > sampai) [dari, sampai] = [sampai, dari];
  const h = spStr(sp, "hasil", 1);
  return {
    dari,
    sampai,
    hasil: h === "1" || h === "0" ? h : undefined,
    q: spStr(sp, "q"),
    page: spPage(sp),
    bawaan,
  };
}

export function rekapQuery(f: RekapFilter) {
  const p = new URLSearchParams({ dari: f.dari, sampai: f.sampai });
  if (f.hasil) p.set("hasil", f.hasil);
  if (f.q) p.set("q", f.q);
  return p;
}
