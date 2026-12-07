import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { canManageUsers, requireMenu, verifySession } from "@/lib/dal";
import { ROLE } from "@/lib/menu";
import {
  getChannels,
  getJabatanList,
  getKelengkapanOptions,
  getKelompok,
  getMenuOptions,
  getUsers,
  type Jenis,
} from "@/lib/queries/users";
import { formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  AkunSayaForm,
  HapusChannelButton,
  JabatanSheet,
  KelompokSelect,
  StatusToggle,
  TambahAnggotaForm,
  TambahChannelForm,
  TambahKelompokForm,
  UserSheet,
} from "./forms";

export const metadata: Metadata = { title: "Data User" };

const TABS = [
  { key: "akun", label: "Akun" },
  { key: "jabatan", label: "Jabatan" },
  { key: "cs", label: "Kelompok CS" },
  { key: "adv", label: "Kelompok ADV" },
  { key: "channel", label: "Channel" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default function UsersPage({ searchParams }: PageProps<"/users">) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <UsersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function UsersContent({ searchParams }: { searchParams: PageProps<"/users">["searchParams"] }) {
  await requireMenu("/users");
  const me = await verifySession();

  if (!(await canManageUsers())) {
    return (
      <>
        <PageHeader title="Akun Saya" description="Ganti username atau password akun Anda." />
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>{me.nama}</CardTitle>
            <CardDescription>Jabatan: {me.jabatan || "—"}</CardDescription>
          </CardHeader>
          <CardContent>
            <AkunSayaForm user={me.user} />
          </CardContent>
        </Card>
      </>
    );
  }

  const sp = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === sp.tab) ? (sp.tab as TabKey) : "akun";

  return (
    <>
      <PageHeader title="Data User" description="Kelola akun, jabatan beserta menunya, dan pengelompokan CS/ADV/channel." />
      <nav aria-label="Bagian Data User" className="mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "akun" ? "/users" : `/users?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors",
              tab === t.key
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "akun" && <AkunTab meId={me.id} meLevel={me.level} />}
      {tab === "jabatan" && <JabatanTab />}
      {(tab === "cs" || tab === "adv") && <KelompokTab jenis={tab} />}
      {tab === "channel" && <ChannelTab />}
    </>
  );
}

const LEVEL_LABEL: Record<number, string> = {
  [ROLE.SUPER_USER]: "Super User",
  [ROLE.OPERATOR]: "Operator",
  [ROLE.OPERATOR_SUPER_ADMIN]: "Developer",
  [ROLE.CS]: "CS",
};

async function AkunTab({ meId, meLevel }: { meId: number; meLevel: number }) {
  const [users, jabatan] = await Promise.all([getUsers(), getJabatanList()]);
  const namaJabatan = jabatan.map((j) => j.nama);
  const aktif = users.filter((u) => u.st_akun === 1).length;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {formatNumber(users.length)} akun · {formatNumber(aktif)} aktif
        </p>
        <UserSheet jabatan={namaJabatan} />
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Nama akun</th>
                <th className="px-4 py-2.5 font-medium">Username</th>
                <th className="px-4 py-2.5 font-medium">Jabatan</th>
                <th className="px-4 py-2.5 font-medium">Nama panggung</th>
                <th className="px-4 py-2.5 font-medium">Kode</th>
                <th className="px-4 py-2.5 font-medium">Aktif</th>
                <th className="w-12 px-2 py-2.5">
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const self = u.id === meId;
                const terkunci = u.level_admin === ROLE.OPERATOR_SUPER_ADMIN && meLevel !== ROLE.OPERATOR_SUPER_ADMIN;
                const bisaLogin = Object.keys(LEVEL_LABEL).map(Number).includes(u.level_admin);
                return (
                  <tr key={u.id} className={cn("border-t", u.st_akun === 0 && "text-muted-foreground")}>
                    <td className="px-4 py-2.5">
                      <span className="font-medium text-foreground">{u.nama_akun}</span>
                      {self && (
                        <Badge variant="secondary" className="ml-2">
                          Anda
                        </Badge>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        {LEVEL_LABEL[u.level_admin] ?? `Level ${u.level_admin}`}
                        {!bisaLogin && " · tidak bisa masuk aplikasi ini"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs break-all">{u.user}</td>
                    <td className="px-4 py-2.5">{u.ket_akun || "—"}</td>
                    <td className="px-4 py-2.5">{u.nama_panggung || "—"}</td>
                    <td className="px-4 py-2.5 break-all">{u.kode_akun || "—"}</td>
                    <td className="px-4 py-2.5">
                      <StatusToggle id={u.id} aktif={u.st_akun === 1} disabled={self || terkunci} nama={u.user} />
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      {!terkunci && <UserSheet user={u} jabatan={namaJabatan} isSelf={self} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

async function JabatanTab() {
  const [jabatan, menu, kelengkapan] = await Promise.all([getJabatanList(), getMenuOptions(), getKelengkapanOptions()]);
  const namaMenu = new Map(menu.map((m) => [m.id, m.nama]));
  const namaKel = new Map(kelengkapan.map((k) => [k.id, k.nama]));

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Jabatan menentukan menu akun Operator. Menu Data User selalu tersedia untuk semua akun.
        </p>
        <JabatanSheet menu={menu} kelengkapan={kelengkapan} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {jabatan.map((j) => (
          <Card key={j.id} size="sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <span>{j.nama}</span>
                <JabatanSheet jabatan={j} menu={menu} kelengkapan={kelengkapan} />
              </CardTitle>
              <CardDescription>{formatNumber(j.jumlahUser)} akun</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {j.menu.length === 0 && <span className="text-sm text-muted-foreground">Belum ada menu</span>}
                {j.menu.map((id) => (
                  <Badge key={id} variant="outline">
                    {namaMenu.get(id) ?? `Menu #${id}`}
                  </Badge>
                ))}
              </div>
              {j.kelengkapan.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {j.kelengkapan.map((id) => (
                    <Badge key={id} variant="secondary">
                      {namaKel.get(id) ?? `Tombol #${id}`}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}

async function KelompokTab({ jenis }: { jenis: Jenis }) {
  const { kelompok, anggota } = await getKelompok(jenis);
  const label = jenis === "cs" ? "CS" : "ADV";
  const belum = anggota.filter((a) => !a.kelompok).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <section aria-labelledby="anggota-title" className="min-w-0">
        <h2 id="anggota-title" className="text-base font-semibold">
          Nama {label} per kelompok
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Kelompok dipakai di filter List Transaksi. Nama {label} baru dari impor Google Sheets otomatis masuk ke sini
          tanpa kelompok{belum > 0 && <> — <strong className="text-foreground">{formatNumber(belum)} belum dikelompokkan</strong></>}.
          Pilihan langsung tersimpan.
        </p>
        <div className="mt-3 overflow-hidden rounded-xl border bg-card">
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Nama {label}</th>
                  <th className="px-4 py-2.5 font-medium">Kelompok</th>
                </tr>
              </thead>
              <tbody>
                {anggota.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="px-4 py-1.5 break-all">{a.nama}</td>
                    <td className="px-4 py-1.5">
                      <KelompokSelect jenis={jenis} id={a.id} nama={a.nama} value={a.kelompok} options={kelompok} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <aside className="space-y-6">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Tambah nama {label}</CardTitle>
            <CardDescription>Bila nama sudah ada, kelompoknya diganti.</CardDescription>
          </CardHeader>
          <CardContent>
            <TambahAnggotaForm jenis={jenis} options={kelompok} />
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Kelompok {label}</CardTitle>
            <CardDescription>{formatNumber(kelompok.length)} kelompok</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
              {kelompok.map((k) => (
                <Badge key={k} variant="outline">
                  {k}
                </Badge>
              ))}
            </div>
            <TambahKelompokForm jenis={jenis} />
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

async function ChannelTab() {
  const [channels, adv] = await Promise.all([getChannels(), getKelompok("adv")]);
  const grup = Map.groupBy(channels, (c) => c.channel);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <section aria-labelledby="channel-title" className="min-w-0">
        <h2 id="channel-title" className="text-base font-semibold">
          Channel → kelompok ADV
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Filter <q>Channel</q> di List Transaksi menampilkan transaksi dari kelompok ADV berikut.
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {[...grup].map(([channel, list]) => (
            <Card key={channel} size="sm">
              <CardHeader>
                <CardTitle>{channel}</CardTitle>
                <CardDescription>{list.length} kelompok ADV</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {list.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 py-1">
                      {c.adv}
                      <HapusChannelButton id={c.id} label={`${c.adv} dari channel ${channel}`} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      <aside>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Tambah ke channel</CardTitle>
            <CardDescription>Ketik channel baru atau pilih yang sudah ada.</CardDescription>
          </CardHeader>
          <CardContent>
            <TambahChannelForm channels={[...grup.keys()]} advOptions={adv.kelompok} />
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
