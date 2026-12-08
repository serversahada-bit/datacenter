// Dijalankan sekali saat server Next.js menyala.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startSheetSyncScheduler } = await import("./lib/sheet-sync/scheduler");
    startSheetSyncScheduler();
  }
}
