import "server-only";
import { readFile } from "node:fs/promises";
import { importPKCS8, SignJWT } from "jose";

// Membaca Google Sheets lewat REST API dengan service account (sama dengan credentials.json
// yang dipakai aplikasi PHP). Hanya butuh izin baca, jadi scope-nya readonly.
const SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";
const API = "https://sheets.googleapis.com/v4/spreadsheets";

type ServiceAccount = { client_email: string; private_key: string; private_key_id?: string; token_uri?: string };

export class SheetError extends Error {}

let cachedAccount: ServiceAccount | null = null;
let cachedToken: { token: string; exp: number } | null = null;

async function getAccount(): Promise<ServiceAccount> {
  if (cachedAccount) return cachedAccount;
  let raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    const file = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!file) {
      throw new SheetError(
        "Kredensial Google belum diatur. Isi GOOGLE_APPLICATION_CREDENTIALS di .env.local dengan lokasi credentials.json.",
      );
    }
    try {
      raw = await readFile(file, "utf8");
    } catch {
      throw new SheetError("File kredensial Google tidak bisa dibaca. Periksa GOOGLE_APPLICATION_CREDENTIALS.");
    }
  }
  const acc = JSON.parse(raw) as ServiceAccount;
  if (!acc.client_email || !acc.private_key) throw new SheetError("Isi kredensial Google tidak lengkap.");
  cachedAccount = acc;
  return acc;
}

/** Email service account — sheet harus dibagikan ke email ini supaya bisa dibaca. */
export async function getServiceAccountEmail() {
  try {
    return (await getAccount()).client_email;
  } catch {
    return null;
  }
}

async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;

  const acc = await getAccount();
  const tokenUri = acc.token_uri ?? "https://oauth2.googleapis.com/token";
  const key = await importPKCS8(acc.private_key, "RS256");
  const assertion = await new SignJWT({ scope: SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT", ...(acc.private_key_id ? { kid: acc.private_key_id } : {}) })
    .setIssuer(acc.client_email)
    .setAudience(tokenUri)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    cache: "no-store",
  });
  if (!res.ok) throw new SheetError("Gagal login ke Google dengan service account. Periksa file kredensial.");
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: json.access_token, exp: now + json.expires_in };
  return json.access_token;
}

async function api<T>(path: string): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`${API}/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (res.ok) return (await res.json()) as T;

  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  const msg = body?.error?.message ?? "";
  if (res.status === 403) {
    const email = await getServiceAccountEmail();
    throw new SheetError(`Sheet belum dibagikan ke ${email ?? "service account"}. Bagikan (Viewer) lalu coba lagi.`);
  }
  if (res.status === 404) throw new SheetError("Spreadsheet tidak ditemukan. Periksa link-nya.");
  throw new SheetError(msg ? `Google Sheets: ${msg}` : `Google Sheets error ${res.status}.`);
}

/**
 * Ambil ID spreadsheet dari link (…/spreadsheets/d/<ID>/edit…).
 * Boleh juga langsung berisi ID-nya saja.
 */
export function parseSheetId(link: string) {
  const s = link.trim();
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (m) return m[1];
  return /^[a-zA-Z0-9_-]{20,}$/.test(s) ? s : null;
}

export type SheetData = {
  title: string;
  /** Nama tab persis seperti di spreadsheet */
  tab: string;
  tabs: string[];
  values: string[][];
};

/** Baca satu tab. `range` tanpa nama tab, mis. "A1:BK". */
export async function readSheet(id: string, tab: string, range: string): Promise<SheetData> {
  const meta = await api<{ properties: { title: string }; sheets: { properties: { title: string } }[] }>(
    `${encodeURIComponent(id)}?fields=properties.title,sheets.properties.title`,
  );
  const tabs = meta.sheets.map((s) => s.properties.title);
  const found = tabs.find((t) => t === tab) ?? tabs.find((t) => t.trim().toLowerCase() === tab.trim().toLowerCase());
  if (!found) {
    throw new SheetError(`Tab "${tab}" tidak ada. Tab yang tersedia: ${tabs.slice(0, 40).join(", ")}.`);
  }
  const a1 = `'${found.replace(/'/g, "''")}'!${range}`;
  const data = await api<{ values?: unknown[][] }>(
    `${encodeURIComponent(id)}/values/${encodeURIComponent(a1)}?majorDimension=ROWS`,
  );
  return {
    title: meta.properties.title,
    tab: found,
    tabs,
    values: (data.values ?? []).map((r) => r.map((c) => (c == null ? "" : String(c)))),
  };
}
