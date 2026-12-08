import { revalidatePath } from "next/cache";
import { jalankanTerjadwal } from "@/lib/sheet-sync/sync";
import { cekSheetSyncToken } from "@/lib/sheet-sync/token";

// Dipanggil pemicu internal (src/instrumentation.ts) setiap 5 menit. Dilindungi kunci rahasia;
// tidak memakai login. Bisa juga dipanggil cron dari luar dengan header Authorization yang sama.
export async function POST(request: Request) {
  if (!cekSheetSyncToken(request.headers.get("authorization"))) {
    return Response.json({ error: "Tidak diizinkan." }, { status: 401 });
  }
  const hasil = await jalankanTerjadwal();
  if (hasil.some((h) => h.adaPerubahan)) revalidatePath("/", "layout");
  for (const h of hasil) console.log(`[sheet-sync] ${h.jenis}: ${h.status} — ${h.pesan}`);
  return Response.json({ hasil });
}
