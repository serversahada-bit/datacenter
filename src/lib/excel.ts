import "server-only";
import ExcelJS from "exceljs";

export type ExcelColumn<T> = {
  header: string;
  /** Nilai sel. Angka tetap angka supaya bisa dijumlah di Excel. */
  value: (row: T) => string | number | null | undefined;
  /** "text" dengan gaya klasik = sel bertipe teks (mis. no. telepon, agar 0/+ di depan tidak hilang). */
  type?: "text" | "number" | "rupiah";
  width?: number;
  /** Khusus gaya klasik: perataan isi (bawaan tengah) dan warna huruf (ARGB, mis. "FFFF0000"). */
  align?: "left" | "center" | "right";
  color?: string;
};

const BORDER_KLASIK = { style: "thin", color: { argb: "FF999999" } } as const;
const FONT_KLASIK = { name: "Arial", size: 9 };

/**
 * Buat file .xlsx sederhana: satu sheet, baris judul tebal & dibekukan, filter otomatis.
 *
 * Gaya "klasik" meniru file Excel aplikasi PHP lama: judul kuning di baris 1, semua sel
 * bergaris, huruf Arial 9, isi rata tengah, angka tanpa format "Rp".
 */
export async function buildXlsx<T>(opts: {
  sheet: string;
  columns: ExcelColumn<T>[];
  rows: T[];
  /** Baris keterangan di atas tabel, mis. periode & filter. */
  notes?: string[];
  /** Keterangan di sheet terpisah, supaya tabel tetap mulai di baris 1. */
  infoSheet?: { name: string; lines: string[] };
  /** Judul kolom nomor urut. Bawaan "No". */
  noHeader?: string;
  style?: "default" | "klasik";
}) {
  const klasik = opts.style === "klasik";
  const wb = new ExcelJS.Workbook();
  wb.creator = "PT Sahada Laku Utama";
  wb.created = new Date();
  const ws = wb.addWorksheet(opts.sheet.slice(0, 31));

  // Gaya kolom dipasang sebelum baris data supaya setiap sel baru mewarisinya.
  ws.getColumn(1).width = klasik ? 5 : 6;
  if (klasik) {
    ws.getColumn(1).font = FONT_KLASIK;
    ws.getColumn(1).alignment = { horizontal: "center", vertical: "top" };
  }
  opts.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 2);
    col.width = c.width ?? (c.type === "rupiah" ? 14 : c.type === "number" ? 10 : 18);
    if (klasik) {
      col.font = c.color ? { ...FONT_KLASIK, color: { argb: c.color } } : FONT_KLASIK;
      col.alignment = { horizontal: c.align ?? "center", vertical: "top", wrapText: true };
      if (c.type === "text") col.numFmt = "@";
    } else {
      if (c.type === "rupiah") col.numFmt = '"Rp" #,##0';
      if (c.type === "number") col.numFmt = "#,##0";
    }
  });
  const totalCols = opts.columns.length + 1;

  const notes = opts.notes ?? [];
  for (const n of notes) {
    const r = ws.addRow([n]);
    r.font = { italic: true, color: { argb: "FF555555" } };
  }
  if (notes.length) ws.addRow([]);

  const headerRow = ws.addRow([opts.noHeader ?? "No", ...opts.columns.map((c) => c.header)]);
  if (klasik) {
    for (let c = 1; c <= totalCols; c++) {
      const cell = headerRow.getCell(c);
      cell.font = { ...FONT_KLASIK, bold: true };
      cell.alignment = { horizontal: "center", vertical: "top", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };
      cell.border = { top: BORDER_KLASIK, left: BORDER_KLASIK, bottom: BORDER_KLASIK, right: BORDER_KLASIK };
      cell.numFmt = "General";
    }
  } else {
    headerRow.font = { bold: true };
    headerRow.alignment = { vertical: "middle" };
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDEAF9" } };
      cell.border = { bottom: { style: "thin", color: { argb: "FFB8B0E0" } } };
    });
  }
  const headerIndex = headerRow.number;

  opts.rows.forEach((row, i) => {
    const r = ws.addRow([
      i + 1,
      ...opts.columns.map((c) => {
        const v = c.value(row);
        if (v === null || v === undefined || v === "") return null;
        if (c.type === "number" || c.type === "rupiah") {
          const n = typeof v === "number" ? v : Number(v);
          return Number.isFinite(n) ? n : String(v);
        }
        if (c.type === "text") return String(v);
        return typeof v === "number" ? v : String(v);
      }),
    ]);
    if (klasik) {
      // Sel kosong pun diberi garis, seperti file lama.
      for (let c = 1; c <= totalCols; c++) {
        r.getCell(c).border = { top: BORDER_KLASIK, left: BORDER_KLASIK, bottom: BORDER_KLASIK, right: BORDER_KLASIK };
      }
    }
  });

  ws.views = [{ state: "frozen", ySplit: headerIndex }];
  ws.autoFilter = {
    from: { row: headerIndex, column: 1 },
    to: { row: headerIndex, column: totalCols },
  };

  if (opts.infoSheet) {
    const info = wb.addWorksheet(opts.infoSheet.name.slice(0, 31));
    info.getColumn(1).width = 100;
    opts.infoSheet.lines.forEach((line, i) => {
      const r = info.addRow([line]);
      if (i === 0) r.font = { bold: true };
    });
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Response unduhan .xlsx dengan nama file yang aman. */
export function xlsxResponse(buffer: Buffer, filename: string) {
  const safe = filename.replace(/[^\w.\- ]+/g, "_");
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${safe}"`,
      "Cache-Control": "no-store",
    },
  });
}
