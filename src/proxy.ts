import { NextResponse, type NextRequest } from "next/server";

// Pemeriksaan cepat (optimistic): tanpa cookie session → ke /login.
// Pemeriksaan sebenarnya (validasi token & level akun) ada di src/lib/dal.ts.
const SESSION_COOKIE = "ptslu_session";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);

  // /api/sheet-sync dilindungi kunci rahasianya sendiri (dipanggil pemicu tarik otomatis, tanpa login).
  if (pathname === "/login" || pathname === "/api/sheet-sync") return NextResponse.next();
  if (!hasSession) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
