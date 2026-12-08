import { createHmac, timingSafeEqual } from "node:crypto";

// Kunci untuk memanggil POST /api/sheet-sync. Diturunkan dari SESSION_SECRET, jadi tidak perlu
// variabel lingkungan baru. Dipakai oleh pemicu internal (instrumentation) dan route-nya.

export function sheetSyncToken(secret = process.env.SESSION_SECRET): string | null {
  if (!secret) return null;
  return createHmac("sha256", secret).update("sheet-sync-tick").digest("hex");
}

export function cekSheetSyncToken(authorization: string | null): boolean {
  const expected = sheetSyncToken();
  const got = authorization?.replace(/^Bearer\s+/i, "") ?? "";
  if (!expected || got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}
