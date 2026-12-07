import type { Metadata } from "next";
import Image from "next/image";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <main className="grid min-h-svh lg:grid-cols-[1.1fr_1fr]">
      {/* Panel brand */}
      <section className="relative hidden overflow-hidden bg-[#140d33] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(60% 55% at 30% 35%, rgba(106,76,226,.55) 0%, rgba(106,76,226,0) 70%), radial-gradient(45% 40% at 75% 80%, rgba(194,59,208,.35) 0%, rgba(194,59,208,0) 70%)",
          }}
        />
        <div className="relative flex items-center gap-3">
          <Image src="/logo.png" alt="" width={40} height={40} loading="eager" className="rounded-lg bg-white p-1" />
          <span className="text-sm font-medium tracking-wide text-white/80">PT Sahada Laku Utama</span>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-4xl leading-tight font-semibold tracking-tight">
            Data transaksi, customer &amp; pengiriman — dalam satu tempat.
          </h1>
          <p className="mt-4 text-base text-white/70">
            Pantau omset harian, telusuri transaksi, dan perbarui data dari Google Sheets dengan
            lebih cepat.
          </p>
        </div>
        <p className="relative text-xs text-white/50">© PT Sahada Laku Utama</p>
      </section>

      {/* Form */}
      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Image src="/logo.png" alt="" width={40} height={40} loading="eager" />
            <span className="font-medium">PT Sahada Laku Utama</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Masuk</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Gunakan akun yang sama dengan aplikasi data.ptslu.id.
          </p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
