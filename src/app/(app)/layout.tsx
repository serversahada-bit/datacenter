import { Suspense } from "react";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar, AppSidebarSkeleton } from "@/components/app/app-sidebar";
import { getMenu, verifySession } from "@/lib/dal";
import { roleLabel } from "@/lib/menu";
import { getMenuSyncGagal } from "@/lib/sheet-sync/sync";

// Sidebar butuh data login → dimuat di dalam <Suspense>, kerangka halaman tampil lebih dulu.
async function SidebarLoader() {
  const session = await verifySession();
  const [menu, syncGagal] = await Promise.all([getMenu(), getMenuSyncGagal()]);
  return (
    <AppSidebar
      menu={menu}
      alerts={syncGagal}
      user={{ nama: session.nama, role: roleLabel(session.level, session.jabatan) }}
    />
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <Suspense fallback={<AppSidebarSkeleton />}>
        <SidebarLoader />
      </Suspense>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 h-4 self-center" />
          <span className="text-sm text-muted-foreground">PT Sahada Laku Utama</span>
        </header>
        <div className="flex-1 p-4 md:p-6 lg:p-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
