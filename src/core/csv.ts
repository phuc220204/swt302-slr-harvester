import { COLUMNS, RecordRow } from "./schema";

const BOM = "﻿";

export function escapeCsv(value: string): string {
  const v = value ?? "";
  return /[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** CSV UTF-8 có BOM, CRLF (Excel trên Windows đọc đúng tiếng Việt). */
export function toCsv(rows: Record<string, string>[], columns: readonly string[] = COLUMNS): string {
  const lines = [columns.join(",")];
  for (const r of rows) lines.push(columns.map((c) => escapeCsv(r[c] ?? "")).join(","));
  return BOM + lines.join("\r\n") + "\r\n";
}

/** Đọc CSV (RFC 4180): hỗ trợ ngoặc kép, xuống dòng trong ô, BOM, dấu phân cách , hoặc ; hoặc tab. */
export function parseCsv(text: string): { header: string[]; rows: Record<string, string>[] } {
  let s = text.startsWith(BOM) ? text.slice(1) : text;
  s = s.replace(/\r\n?/g, "\n");
  const firstLine = s.split("\n", 1)[0] ?? "";
  const delim = pickDelimiter(firstLine);
  const table: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      table.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    table.push(row);
  }
  const nonEmpty = table.filter((r) => r.some((c) => c.trim() !== ""));
  const header = (nonEmpty.shift() ?? []).map((h) => h.trim());
  const rows = nonEmpty.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { header, rows };
}

function pickDelimiter(line: string): string {
  const counts = [",", ";", "\t"].map((d) => [d, line.split(d).length] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 1 ? counts[0][0] : ",";
}

/** Gán record_id R001, R002... (đủ chữ số nếu > 999). */
export function assignRecordIds<T extends RecordRow>(rows: T[], prefix = "R"): T[] {
  const width = Math.max(3, String(rows.length).length);
  return rows.map((r, i) => ({ ...r, record_id: `${prefix}${String(i + 1).padStart(width, "0")}` }));
}
