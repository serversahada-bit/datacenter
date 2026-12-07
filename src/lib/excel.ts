import "server-only";
import ExcelJS from "exceljs";

export type ExcelColumn<T> = {
  header: string;
  /** Nilai sel. Angka tetap angka supaya bisa dijumlah di Excel. */
  value: (row: T) => string | number | null | undefined;
  type?: "text" | "number" | "rupiah";
  width?: number;
};

/** Buat file .xlsx sederhana: satu sheet, baris judul tebal & dibekukan, filter otomatis. */
export async function buildXlsx<T>(opts: {
  sheet: string;
  columns: ExcelColumn<T>[];
  rows: T[];
  /** Baris keterangan di atas tabel, mis. periode & filter. */
  notes?: string[];
}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "PT Sahada Laku Utama";
  wb.created = new Date();
  const ws = wb.addWorksheet(opts.sheet.slice(0, 31));

  const notes = opts.notes ?? [];
  for (const n of notes) {
    const r = ws.addRow([n]);
    r.font = { italic: true, color: { argb: "FF555555" } };
  }
  if (notes.length) ws.addRow([]);

  const headerRow = ws.addRow(["No", ...opts.columns.map((c) => c.header)]);
  headerRow.font = { bold: true };
  headerRow.alignment = { vertical: "middle" };
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDEAF9" } };
    cell.border = { bottom: { style: "thin", color: { argb: "FFB8B0E0" } } };
  });
  const headerIndex = headerRow.number;

  opts.rows.forEach((row, i) => {
    ws.addRow([
      i + 1,
      ...opts.columns.map((c) => {
        const v = c.value(row);
        if (v === null || v === undefined || v === "") return null;
        if (c.type === "number" || c.type === "rupiah") {
          const n = typeof v === "number" ? v : Number(v);
          return Number.isFinite(n) ? n : String(v);
        }
        return typeof v === "number" ? v : String(v);
      }),
    ]);
  });

  ws.getColumn(1).width = 6;
  opts.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 2);
    col.width = c.width ?? (c.type === "rupiah" ? 14 : c.type === "number" ? 10 : 18);
    if (c.type === "rupiah") col.numFmt = '"Rp" #,##0';
    if (c.type === "number") col.numFmt = "#,##0";
  });

  ws.views = [{ state: "frozen", ySplit: headerIndex }];
  ws.autoFilter = {
    from: { row: headerIndex, column: 1 },
    to: { row: headerIndex, column: opts.columns.length + 1 },
  };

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
