import "server-only";
import { spPage, spStr, todayJakarta } from "@/lib/sql";
import type { CsTransaksiFilter } from "@/lib/queries/cs";

type SP = Record<string, string | string[] | undefined>;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Bulan dari URL bila valid; kalau tidak, bulan berjalan; kalau belum ada datanya, bulan terakhir yang ada. */
export function parseCsTransaksiFilter(sp: SP, bulanTersedia: string[]): CsTransaksiFilter {
  const b = spStr(sp, "bulan", 7);
  const now = todayJakarta().slice(0, 7);
  const bulan =
    b && MONTH_RE.test(b) ? b : bulanTersedia.includes(now) || !bulanTersedia.length ? now : bulanTersedia[0];
  return { bulan, q: spStr(sp, "q"), page: spPage(sp) };
}
