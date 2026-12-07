import "server-only";
import type { RowDataPacket } from "mysql2";
import { db } from "@/lib/db";
import { SheetError, type SheetData } from "@/lib/google-sheets";
import { chunk, klasifikasiDariRo, normalizeHp, parseTanggal, toDate, toDateTime } from "./parse";
import { logUpload } from "./upload-log";

// Impor transaksi + customer dari Google Sheets.
// Sama seperti aplikasi PHP (readsheet/read_sheet): cari baris judul yang kolom A-nya
// "Tanggal Proses", lalu setiap baris di bawahnya dibaca berdasarkan NAMA kolom judul
// (spasi diganti "_", mis. "CONTACT*", "Unique_Code", "product_name_1st").

const MAX_KOLOM = 49; // PHP hanya membaca kolom A s/d AW

/** [kolom data_transaksi, nama kolom di sheet] — nilai disalin apa adanya (di-trim). */
const KOLOM_SALIN: [string, string][] = [
  ["resi", "No_Resi"],
  ["total_harga", "Harga_Barang"],
  ["first_name", "FIRST_NAME"],
  ["alamat", "ADDRESS_1*"],
  ["kota", "kota/kabupaten"],
  ["kecamatan", "kecamatan"],
  ["provinsi", "Provinsi"],
  ["isi_paket", "ISI_PAKET"],
  ["cod_value", "COD_VALUE"],
  ["keterangan", "Keterangan"],
  ["ekspedisi", "Ekspedisi"],
  ["tipe_pembayaran", "Tipe_Pembayaran"],
  ["bukti_tf", "Bukti_TF_Paket_Non_COD"],
  ["usia_customer", "Usia_Customer"],
  ["keluhan", "Keluhan_/_Penyakit_Customer"],
  ["ket_ninja", "Keterangan_Ninja"],
  ["cek_harga_barang", "Cek_Harga_Barang"],
  ["gudang", "Gudang"],
  ["cs", "CS"],
  ["adv", "ADV"],
  ["ongkir", "Ongkir"],
  ["promo", "Promo"],
  ...(["1st", "2nd", "3rd", "4rd", "5rd"] as const).flatMap((suf, i): [string, string][] => [
    [`barang_${i + 1}`, `product_name_${suf}`],
    [`jumlah_${i + 1}`, `product_qty_${suf}`],
    [`harga_${i + 1}`, `product_price_${suf}`],
  ]),
  ["cek_cod_val", "Cek_Cod_Value"],
  ["fee", "Fee"],
  ["diskon", "Diskon"],
  ["ro", "RO"],
  ["jumlah", "JUMLAH_BARANG"],
];

/** Kolom yang diolah dulu sebelum disimpan. */
const KOLOM_OLAH: [string, string | null][] = [
  ["contack", "CONTACT*"],
  ["hadiah", "HADIAH_/_BONUS"],
  ["time_stamp", "Timestamp"],
  ["tanggal_proses", "Tanggal_Proses"],
  ["status", null],
  ["nama_file_gd", null],
  ["file_gd", null],
];

const KOLOM_TRANSAKSI = ["kode_booking", ...KOLOM_OLAH.map((k) => k[0]), ...KOLOM_SALIN.map((k) => k[0])];

/** Kolom penting — bila tidak ada di judul sheet, ditampilkan sebagai peringatan. */
const KOLOM_PENTING = [
  "Unique_Code", "CONTACT*", "FIRST_NAME", "ADDRESS_1*", "Timestamp", "No_Resi", "Harga_Barang",
  "CS", "ADV", "Ongkir", "Fee", "Diskon", "RO", "product_name_1st", "product_qty_1st",
];

type Baris = { baris: number; blok: number; rec: Record<string, string> };

function bacaBaris(values: string[][]) {
  const rows: Baris[] = [];
  const blokKolom: Set<string>[] = [];
  let keys: string[] | null = null;
  values.forEach((ds, idx) => {
    let c0 = (ds[0] ?? "").trim();
    if (c0 === "Tangal Proses") c0 = "Tanggal Proses";
    if (c0 === "Tanggal Proses") {
      keys = ds.slice(0, MAX_KOLOM).map((h, i) => (i === 0 ? "Tanggal_Proses" : h.trim().replace(/ /g, "_")));
      blokKolom.push(new Set(keys.filter(Boolean)));
      return;
    }
    if (!keys) return;
    const rec: Record<string, string> = {};
    keys.forEach((k, i) => {
      if (k) rec[k] = (ds[i] ?? "").trim();
    });
    if (!rec["CONTACT*"]) return; // PHP: baris tanpa CONTACT* diabaikan
    rows.push({ baris: idx + 1, blok: blokKolom.length - 1, rec });
  });
  return { rows, blokKolom };
}

const keyOf = (s: string) => s.trimEnd().toLowerCase(); // kolasi MySQL tidak membedakan huruf besar/kecil

export type ContohBaris = {
  baris: number;
  kode: string;
  tanggalProses: string | null;
  nama: string;
  hp: string;
  kota: string;
  produk: string;
  cs: string;
  baru: boolean;
};

export type RingkasanImpor = {
  namaFile: string;
  tab: string;
  barisData: number;
  transaksiBaru: number;
  transaksiUpdate: number;
  customerBaru: number;
  customerUpdate: number;
  csBaru: string[];
  advBaru: string[];
  dilewati: { alasan: string; jumlah: number }[];
  kolomHilang: string[];
  tanggalProses: { dari: string; sampai: string } | null;
  contoh: ContohBaris[];
  disimpan: boolean;
};

type CustomerLama = RowDataPacket & {
  id_customer: number;
  hp_customer: string;
  tgl_reg: string | null;
  ro_count: string | null;
  tgl_terakhir: string | null;
};

type CustomerBaru = {
  id: number | null;
  nama: string;
  alamat: string;
  hp: string;
  kec: string;
  kab: string;
  prov: string;
  tgl_reg: string | null;
  adv: string;
  crm: string;
  ro_sheet: string;
  ro_count: number;
  tgl_terakhir: string | null;
};

const minTgl = (a: string | null, b: string | null) => (!a ? b : !b ? a : a <= b ? a : b);

async function selectIn<T extends RowDataPacket>(sql: string, list: string[]) {
  const out: T[] = [];
  for (const part of chunk(list, 1000)) {
    if (!part.length) continue;
    const [rows] = await db.query<T[]>(sql, [part]);
    out.push(...rows);
  }
  return out;
}

/**
 * Baca sheet transaksi lalu (bila `simpan`) tulis ke data_transaksi, data_customer,
 * data_cs, data_adv dan catat di file_upload_sheet. Tanpa `simpan` hanya menghitung pratinjau.
 */
export async function imporSheetTransaksi(
  sheet: SheetData,
  opts: { simpan: boolean; operator: string },
): Promise<RingkasanImpor> {
  const { rows, blokKolom } = bacaBaris(sheet.values);
  if (!blokKolom.length) {
    throw new SheetError(`Baris judul "Tanggal Proses" tidak ditemukan di tab "${sheet.tab}". Pastikan formatnya sama seperti biasa.`);
  }

  const namaFile = sheet.title;
  const fileGd = (namaFile.split(" ")[0] ?? "").slice(1, 21); // sama dengan PHP: substr(kata pertama, 1)
  const dilewati = new Map<string, number>();
  const lewati = (alasan: string) => dilewati.set(alasan, (dilewati.get(alasan) ?? 0) + 1);

  // ---------- Transaksi ----------
  const valid = rows.filter((r) => {
    if (!r.rec.Unique_Code) return lewati("Unique Code kosong"), false;
    return true;
  });

  const kodeLama = new Set(
    (
      await selectIn<RowDataPacket & { kode_booking: string }>(
        "SELECT kode_booking FROM data_transaksi WHERE kode_booking IN (?)",
        [...new Set(valid.map((r) => r.rec.Unique_Code))],
      )
    ).map((r) => keyOf(r.kode_booking)),
  );

  let transaksiBaru = 0;
  const kodeBaru = new Set<string>();
  const tanggal: string[] = [];
  const transaksi = valid.map((r) => {
    const v = r.rec;
    const k = keyOf(v.Unique_Code);
    const baru = !kodeLama.has(k) && !kodeBaru.has(k);
    if (baru) {
      transaksiBaru++;
      kodeBaru.add(k);
    }
    const tglProses = toDate(parseTanggal(v.Tanggal_Proses));
    if (tglProses) tanggal.push(tglProses);
    const val: Record<string, string | null> = {
      kode_booking: v.Unique_Code,
      // contack disimpan tanpa "+" (format 62…) supaya cocok dengan data customer
      contack: normalizeHp(v["CONTACT*"]).replace(/^\+/, ""),
      hadiah: (v["HADIAH_/_BONUS"] ?? "").replace(/[;'"]/g, ""),
      time_stamp: toDateTime(parseTanggal(v.Timestamp)),
      tanggal_proses: tglProses,
      status: "1",
      nama_file_gd: namaFile,
      file_gd: fileGd,
    };
    for (const [col, key] of KOLOM_SALIN) val[col] = v[key] ?? "";
    return { r, baru, val };
  });

  // ---------- Customer ----------
  const bolehCustomer = valid.filter((r) => {
    if (r.rec["CONTACT*"].includes("*") || (r.rec["ADDRESS_1*"] ?? "").includes("*")) {
      return lewati("Customer tidak disimpan (nomor/alamat disamarkan *)"), false;
    }
    return true;
  });
  const hpCari = [...new Set(bolehCustomer.flatMap((r) => [r.rec["CONTACT*"], normalizeHp(r.rec["CONTACT*"])]))];
  const lama = new Map<string, CustomerLama>();
  for (const c of await selectIn<CustomerLama>(
    "SELECT id_customer, hp_customer, tgl_reg, ro_count, tgl_terakhir FROM data_customer WHERE hp_customer IN (?) ORDER BY id_customer",
    hpCari,
  )) {
    lama.set(keyOf(c.hp_customer), c);
  }

  const customer = new Map<string, CustomerBaru>();
  for (const r of bolehCustomer) {
    const v = r.rec;
    const hpA = v["CONTACT*"];
    const hpC = normalizeHp(hpA);
    const tgl = toDateTime(parseTanggal(v.Timestamp));
    const roSheet = (v.RO ?? "").replace(/\D/g, "") || "1";
    const data = {
      nama: v.FIRST_NAME ?? "",
      alamat: (v["ADDRESS_1*"] ?? "").replace(/'/g, " "),
      hp: hpC,
      kec: v.kecamatan ?? "",
      kab: v["kota/kabupaten"] ?? "",
      prov: v.Provinsi ?? "",
      adv: v.ADV ?? "",
      crm: v.CS ?? "",
      ro_sheet: roSheet,
    };

    let c = customer.get(keyOf(hpC));
    if (!c) {
      const ex = lama.get(keyOf(hpC)) ?? lama.get(keyOf(hpA));
      if (ex) {
        c = {
          ...data,
          id: ex.id_customer,
          tgl_reg: ex.tgl_reg,
          ro_count: Number.parseInt(ex.ro_count ?? "", 10) || 0,
          tgl_terakhir: ex.tgl_terakhir,
        };
      }
    }

    if (c) {
      // Customer lama: order baru (timestamp lebih baru dari order terakhir) menambah ro_count.
      const order = !!tgl && (!c.tgl_terakhir || tgl > c.tgl_terakhir);
      customer.set(keyOf(hpC), {
        ...c,
        ...data,
        tgl_reg: minTgl(c.tgl_reg, tgl),
        ro_count: c.ro_count + (order ? 1 : 0),
        tgl_terakhir: order ? tgl : c.tgl_terakhir,
      });
    } else if ((v.No_Resi ?? "").length <= 30) {
      customer.set(keyOf(hpC), { ...data, id: null, tgl_reg: tgl, ro_count: Number(roSheet), tgl_terakhir: tgl });
    } else {
      lewati("Customer baru tidak disimpan (No Resi > 30 karakter)");
    }
  }
  const semuaCustomer = [...customer.values()];
  const customerBaru = semuaCustomer.filter((c) => c.id === null);
  const customerUpdate = semuaCustomer.filter((c) => c.id !== null);

  // ---------- CS & ADV baru ----------
  const namaUnik = (key: "CS" | "ADV") => [
    ...new Map(valid.map((r) => (r.rec[key] ?? "").toUpperCase()).filter(Boolean).map((n) => [keyOf(n), n])).values(),
  ];
  const cariBaru = async (list: string[], table: "data_cs" | "data_adv", col: "nama_cs" | "nama_adv") => {
    const ada = new Set(
      (await selectIn<RowDataPacket & { n: string }>(`SELECT ${col} AS n FROM ${table} WHERE ${col} IN (?)`, list)).map((r) =>
        keyOf(r.n),
      ),
    );
    return list.filter((n) => !ada.has(keyOf(n)));
  };
  const [csBaru, advBaru] = await Promise.all([
    cariBaru(namaUnik("CS"), "data_cs", "nama_cs"),
    cariBaru(namaUnik("ADV"), "data_adv", "nama_adv"),
  ]);

  // ---------- Simpan ----------
  if (opts.simpan && (transaksi.length || semuaCustomer.length)) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await logUpload(conn, namaFile, sheet.tab, opts.operator);

      // Kolom yang tidak ada di judul sheet tidak menimpa data lama (hanya diisi kosong untuk transaksi baru).
      for (let b = 0; b < blokKolom.length; b++) {
        const ada = blokKolom[b];
        const updateCols = KOLOM_TRANSAKSI.filter((col) => {
          if (col === "kode_booking") return false;
          const src = KOLOM_SALIN.find((k) => k[0] === col)?.[1] ?? KOLOM_OLAH.find((k) => k[0] === col)?.[1];
          return src === null || src === undefined || ada.has(src);
        });
        const list = transaksi.filter((t) => t.r.blok === b);
        for (const part of chunk(list, 400)) {
          await conn.query(
            `INSERT INTO data_transaksi (${KOLOM_TRANSAKSI.join(", ")}, bonus) VALUES ?
             ON DUPLICATE KEY UPDATE ${updateCols.map((c) => `${c} = VALUES(${c})`).join(", ")}`,
            [part.map((t) => [...KOLOM_TRANSAKSI.map((c) => t.val[c]), ""])],
          );
        }
      }

      const custCols = [
        "nama_customer", "alamat_customer", "hp_customer", "kecamatan", "kabupaten", "provinsi", "kode_customer",
        "tgl_reg", "adv", "crm", "ro_sheet", "ro_count", "tgl_terakhir", "klasifikasi",
      ];
      const custRow = (c: CustomerBaru) => [
        c.nama, c.alamat, c.hp, c.kec, c.kab, c.prov, c.hp, c.tgl_reg, c.adv, c.crm, c.ro_sheet, String(c.ro_count),
        c.tgl_terakhir, klasifikasiDariRo(c.ro_count),
      ];
      const upd = custCols.map((c) => `${c} = VALUES(${c})`).join(", ");
      for (const part of chunk(customerBaru, 400)) {
        await conn.query(`INSERT INTO data_customer (${custCols.join(", ")}) VALUES ? ON DUPLICATE KEY UPDATE ${upd}`, [
          part.map(custRow),
        ]);
      }
      for (const part of chunk(customerUpdate, 400)) {
        await conn.query(
          `INSERT INTO data_customer (id_customer, ${custCols.join(", ")}) VALUES ? ON DUPLICATE KEY UPDATE ${upd}`,
          [part.map((c) => [c.id, ...custRow(c)])],
        );
      }

      if (csBaru.length) await conn.query("INSERT INTO data_cs (nama_cs) VALUES ?", [csBaru.map((n) => [n])]);
      if (advBaru.length) await conn.query("INSERT INTO data_adv (nama_adv) VALUES ?", [advBaru.map((n) => [n])]);

      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  }

  tanggal.sort();
  return {
    namaFile,
    tab: sheet.tab,
    barisData: rows.length,
    transaksiBaru,
    transaksiUpdate: transaksi.length - transaksiBaru,
    customerBaru: customerBaru.length,
    customerUpdate: customerUpdate.length,
    csBaru,
    advBaru,
    dilewati: [...dilewati].map(([alasan, jumlah]) => ({ alasan, jumlah })),
    kolomHilang: KOLOM_PENTING.filter((k) => !blokKolom[0].has(k)),
    tanggalProses: tanggal.length ? { dari: tanggal[0], sampai: tanggal[tanggal.length - 1] } : null,
    contoh: transaksi.slice(0, 8).map(({ r, baru, val }) => ({
      baris: r.baris,
      kode: r.rec.Unique_Code,
      tanggalProses: val.tanggal_proses,
      nama: r.rec.FIRST_NAME ?? "",
      hp: r.rec["CONTACT*"],
      kota: r.rec["kota/kabupaten"] ?? "",
      produk: [r.rec.product_name_1st, r.rec.product_qty_1st && `× ${r.rec.product_qty_1st}`].filter(Boolean).join(" "),
      cs: r.rec.CS ?? "",
      baru,
    })),
    disimpan: opts.simpan,
  };
}
