import { canManageUsers } from "@/lib/dal";
import { getInfoSync, type JenisSync } from "@/lib/sheet-sync/sync";
import { AutoSyncCard } from "./auto-sync";

/** Kartu "Tarik otomatis": semua user menu ini bisa melihat statusnya, hanya Super Admin yang bisa mengubah. */
export async function AutoSyncSection({ jenis }: { jenis: JenisSync }) {
  const [info, bisaUbah] = await Promise.all([getInfoSync(jenis), canManageUsers()]);
  return <AutoSyncCard jenis={jenis} info={info} bisaUbah={bisaUbah} />;
}
