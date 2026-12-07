import type { Metadata } from "next";
import { Suspense } from "react";
import { verifySession } from "@/lib/dal";
import { roleLabel } from "@/lib/menu";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AkunSayaForm } from "../users/forms";

export const metadata: Metadata = { title: "Akun Saya" };

/** Semua akun bisa mengganti username & password sendiri (PHP: menu "Reset Password"). */
export default function AkunPage() {
  return (
    <>
      <PageHeader title="Akun Saya" description="Ganti username atau password akun Anda." />
      <Suspense fallback={<TableSkeleton rows={3} />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const me = await verifySession();
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>{me.nama}</CardTitle>
        <CardDescription>{roleLabel(me.level, me.jabatan)}</CardDescription>
      </CardHeader>
      <CardContent>
        <AkunSayaForm user={me.user} />
      </CardContent>
    </Card>
  );
}
