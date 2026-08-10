import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { ParsedFile } from "./types";

function rowsFromAoA(aoa: unknown[][]): { headers: string[]; rows: string[][] } {
  // Find the first row that looks like a real header: has at least 2
  // non-empty cells. Bank exports sometimes prepend title/blank rows.
  let headerIdx = 0;
  for (let i = 0; i < Math.min(aoa.length, 10); i++) {
    const nonEmpty = (aoa[i] ?? []).filter((c) => String(c ?? "").trim() !== "").length;
    if (nonEmpty >= 2) {
      headerIdx = i;
      break;
    }
  }

  const headers = (aoa[headerIdx] ?? []).map((c, i) => {
    const v = String(c ?? "").trim();
    return v || `Column ${i + 1}`;
  });

  const rows = aoa
    .slice(headerIdx + 1)
    .filter((r) => (r ?? []).some((c) => String(c ?? "").trim() !== ""))
    .map((r) => headers.map((_, i) => String(r[i] ?? "").trim()));

  return { headers, rows };
}

export function parseCsv(buffer: Buffer): ParsedFile {
  const text = buffer.toString("utf-8");
  const result = Papa.parse<string[]>(text, {
    skipEmptyLines: true,
    dynamicTyping: false,
  });
  const aoa = result.data as unknown[][];
  const { headers, rows } = rowsFromAoA(aoa);
  return { headers, rows };
}

export function parseExcel(buffer: Buffer): ParsedFile {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheetNames = workbook.SheetNames;
  const activeSheet = sheetNames[0];
  const sheet = workbook.Sheets[activeSheet];
  const aoa = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: false,
    dateNF: "yyyy-mm-dd",
    defval: "",
  }) as unknown[][];
  const { headers, rows } = rowsFromAoA(aoa);
  return { headers, rows, sheetNames, activeSheet };
}

export function parseImportFile(filename: string, buffer: Buffer): ParsedFile {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return parseCsv(buffer);
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return parseExcel(buffer);
  // Fall back to sniffing: XLSX files are zip archives starting with "PK".
  if (buffer.length > 2 && buffer[0] === 0x50 && buffer[1] === 0x4b) return parseExcel(buffer);
  return parseCsv(buffer);
}

export function headerSignature(headers: string[]): string {
  return headers
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join("|");
}
