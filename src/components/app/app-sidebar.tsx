"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ClipboardList,
  FileSpreadsheet,
  Files,
  LayoutDashboard,
  List,
  KeyRound,
  LogOut,
  MapPin,
  Receipt,
  Truck,
  UserCog,
  Users,
  ChevronsUpDown,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import type { IconKey, MenuGroup } from "@/lib/menu";
import { logout } from "@/app/login/actions";

const ICONS: Record<IconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  users: Users,
  activity: Activity,
  receipt: Receipt,
  truck: Truck,
  files: Files,
  sheet: FileSpreadsheet,
  "map-pin": MapPin,
  "user-cog": UserCog,
  list: List,
  clipboard: ClipboardList,
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function Brand() {
  return (
    <SidebarHeader>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" render={<Link href="/" />}>
            <Image src="/logo.png" alt="" width={32} height={32} className="size-8 shrink-0 rounded-md" />
            <span className="flex flex-col leading-tight">
              <span className="font-semibold">Sahada</span>
              <span className="text-xs text-muted-foreground">PT Sahada Laku Utama</span>
            </span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>
  );
}

/** Tampilan sementara saat menu sedang dimuat. */
export function AppSidebarSkeleton() {
  return (
    <Sidebar collapsible="icon">
      <Brand />
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {["70%", "55%", "80%", "60%", "75%", "50%"].map((w, i) => (
              <SidebarMenuItem key={i}>
                <div className="flex h-8 items-center gap-2 rounded-md px-2" aria-hidden>
                  <Skeleton className="size-4 rounded-md" />
                  <Skeleton className="h-4 flex-1" style={{ maxWidth: w }} />
                </div>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

export function AppSidebar({
  menu,
  user,
  alerts = [],
}: {
  menu: MenuGroup[];
  user: { nama: string; role: string };
  /** href menu yang perlu perhatian (mis. tarik otomatis terakhir gagal) → titik merah */
  alerts?: string[];
}) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

  return (
    <Sidebar collapsible="icon">
      <Brand />

      <SidebarContent>
        {menu.map((group, gi) => (
          <SidebarGroup key={group.title ?? `g${gi}`}>
            {group.title && <SidebarGroupLabel>{group.title}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const alert = alerts.includes(item.href);
                  return (
                    <SidebarMenuItem key={item.key}>
                      <SidebarMenuButton
                        isActive={isActive(item.href)}
                        tooltip={alert ? `${item.title} — tarik otomatis gagal` : item.title}
                        render={<Link href={item.href} />}
                        className="relative"
                      >
                        <Icon aria-hidden />
                        <span>{item.title}</span>
                        {alert && (
                          <>
                            <span
                              aria-hidden
                              className="absolute top-1.5 left-5 size-2 rounded-full bg-destructive ring-2 ring-sidebar"
                            />
                            <span className="sr-only">(tarik otomatis terakhir gagal)</span>
                          </>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
                  {initials(user.nama) || "?"}
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="truncate font-medium">{user.nama}</span>
                  <span className="truncate text-xs text-muted-foreground">{user.role}</span>
                </span>
                <ChevronsUpDown className="ml-auto" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{user.nama}</DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link href="/akun" />}>
                  <KeyRound aria-hidden />
                  Akun saya
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => logout()}>
                  <LogOut aria-hidden />
                  Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
