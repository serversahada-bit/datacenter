import { Info } from "lucide-react";

/** Petunjuk: sheet harus dibagikan ke email service account. */
export function ShareHint({ email }: { email: string | null }) {
  if (!email) {
    return (
      <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        Kredensial Google belum diatur di server (GOOGLE_APPLICATION_CREDENTIALS), jadi sheet belum bisa dibaca.
      </p>
    );
  }
  return (
    <p className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        Bagikan spreadsheet (akses <em>Viewer</em> cukup) ke{" "}
        <span className="font-mono text-xs break-all text-foreground select-all">{email}</span>, lalu tempel link-nya di
        bawah. Klik <strong>Cek data</strong> untuk melihat ringkasan sebelum disimpan.
      </span>
    </p>
  );
}
