import { parseCsv } from "./csv";
import { describeBlocks } from "./query";
import { cleanText, finalizeRow, joinAuthors, rebuildAbstract } from "./normalize";
import { COLUMNS, DATABASES, makeRow, RecordRow } from "./schema";
import { readXlsx, sheetToTable } from "./xlsx";

// Tên cột ở các file xuất khác nhau -> cột chuẩn. Thứ tự trong mỗi danh sách = thứ tự ưu tiên.
const ALIASES: Record<string, string[]> = {
  title: ["title", "document title", "display_name", "article title", "paper title"],
  authors: ["authors", "author", "author full names", "authorships.author.display_name", "author names"],
  year: ["year", "publication year", "publication_year", "pubyear"],
  venue: ["venue", "publication title", "source title", "primary_location.source.display_name", "journal", "conference", "booktitle"],
  doi: ["doi"],
  abstract: ["abstract", "abstract_note"],
  url: ["url", "link", "landing_page_url", "primary_location.landing_page_url", "doi_or_url", "pdf link", "id"]
};
// Cột phụ: có thì lấy, không có thì dùng giá trị mặc định của lượt nhập.
const EXTRA_ALIASES: Record<string, string[]> = {
  query: ["query", "search query", "search string", "search_query"],
  retrieved_date: ["retrieved_date", "retrieved at", "retrieved", "date retrieved", "retrieved_at", "access date"],
  database: ["database", "source", "data source"]
};

export interface CsvImportResult {
  rows: RecordRow[];
  format: "chuan" | "khac";
  mappedColumns: Record<string, string>;
  missing: string[];
  /** Tên sheet (với .xlsx) và số dòng mỗi sheet. */
  sheets?: { name: string; rows: number }[];
}

/** Tên nguồn trong file (cột Source / Database) -> tên chuẩn; rỗng nếu không phải tên nguồn (vd là tên hội nghị). */
export function canonicalDatabase(v: string): string {
  const s = v.toLowerCase();
  if (/ieee\s*xplore|^ieee$/.test(s)) return DATABASES.ieee;
  if (/acm\s*(dl|digital)|^acm$/.test(s)) return DATABASES.acm;
  if (/openalex/.test(s)) return DATABASES.openalex;
  if (/semantic\s*scholar/.test(s)) return DATABASES.s2;
  if (/google\s*scholar/.test(s)) return DATABASES.scholar;
  if (/^arxiv$|arxiv api/.test(s)) return DATABASES.arxiv;
  if (/scopus/.test(s)) return "Scopus";
  return "";
}

/**
 * Tác giả ngăn bằng dấu phẩy: "Ann Lee, Bo Chen" -> "Ann Lee; Bo Chen".
 * Giữ nguyên kiểu "Lee, Ann" (một người, họ trước) hoặc chuỗi đã có dấu chấm phẩy.
 */
export function splitCommaAuthors(s: string): string {
  if (!s || /;|\|/.test(s) || !s.includes(",")) return joinAuthors(s);
  const parts = s.split(",").map((p) => p.trim()).filter(Boolean);
  const multiWord = parts.filter((p) => /\s/.test(p)).length;
  if (parts.length >= 2 && multiWord >= Math.ceil(parts.length * 0.6)) return joinAuthors(parts);
  return joinAuthors(s);
}

/** Ô ngày trong Excel có thể là số seri (45600) -> YYYY-MM-DD; chuỗi ngày giờ -> lấy phần ngày. */
export function normalizeDate(v: string): string {
  const t = (v ?? "").trim();
  if (/^\d{5}(\.\d+)?$/.test(t)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const m = t.match(/(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const dmy = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  return t;
}

function findCol(lower: string[], header: string[], names: string[]): string | undefined {
  for (const n of names) {
    const i = lower.indexOf(n);
    if (i >= 0) return header[i];
  }
  return undefined;
}

/** Bảng đã đọc (CSV hoặc một sheet Excel) -> dòng chuẩn. */
export function importTable(header: string[], rows: Record<string, string>[], base: Partial<RecordRow>): CsvImportResult {
  const lower = header.map((h) => h.toLowerCase().trim());
  const isStandard = COLUMNS.every((c) => lower.includes(c));
  if (isStandard) {
    return {
      rows: rows.map((r) => finalizeRow(makeRow(Object.fromEntries(COLUMNS.map((c) => [c, r[header[lower.indexOf(c)]] ?? ""]))))),
      format: "chuan",
      mappedColumns: Object.fromEntries(COLUMNS.map((c) => [c, c])),
      missing: []
    };
  }
  const mapped: Record<string, string> = {};
  for (const [target, names] of Object.entries({ ...ALIASES, ...EXTRA_ALIASES })) {
    const col = findCol(lower, header, names);
    if (col) mapped[target] = col;
  }
  const invIdx = lower.indexOf("abstract_inverted_index");
  const missing = Object.keys(ALIASES).filter((k) => !mapped[k] && !(k === "abstract" && invIdx >= 0));
  const out = rows.map((r) => {
    let abstract = mapped.abstract ? r[mapped.abstract] : "";
    if (!abstract && invIdx >= 0) {
      try {
        abstract = rebuildAbstract(JSON.parse(r[header[invIdx]] || "null"));
      } catch {
        abstract = "";
      }
    }
    let url = mapped.url ? r[mapped.url] : "";
    if (url && !/^https?:/i.test(url)) url = "";
    const fileDb = mapped.database ? canonicalDatabase(r[mapped.database] ?? "") : "";
    const fileQuery = mapped.query ? cleanText(r[mapped.query] ?? "") : "";
    const fileDate = mapped.retrieved_date ? normalizeDate(r[mapped.retrieved_date] ?? "") : "";
    return finalizeRow(
      makeRow({
        ...base,
        database: fileDb || base.database || "",
        title: mapped.title ? r[mapped.title] : "",
        authors: mapped.authors ? splitCommaAuthors(r[mapped.authors] ?? "") : "",
        year: mapped.year ? r[mapped.year] : "",
        venue: mapped.venue ? r[mapped.venue] : "",
        doi: mapped.doi ? r[mapped.doi] : "",
        abstract,
        url,
        query: fileQuery || (mapped.query ? "" : base.query || ""),
        retrieved_date: fileDate || base.retrieved_date || ""
      })
    );
  });
  return { rows: out.filter((r) => r.title), format: "khac", mappedColumns: mapped, missing };
}

/** Nhận diện file là 01_all_records.csv theo cột chuẩn hay file xuất từ IEEE/OpenAlex/Scopus. */
export function importCsv(text: string, base: Partial<RecordRow>): CsvImportResult {
  const { header, rows } = parseCsv(text);
  return importTable(header, rows, base);
}

/** Excel: đọc mọi sheet có cột tiêu đề, gộp lại theo thứ tự sheet. */
export function importXlsx(data: Uint8Array, base: Partial<RecordRow>): CsvImportResult {
  const sheets = readXlsx(data);
  const all: RecordRow[] = [];
  const info: { name: string; rows: number }[] = [];
  let mapped: Record<string, string> = {};
  let missing: string[] = Object.keys(ALIASES);
  let format: CsvImportResult["format"] = "khac";
  for (const s of sheets) {
    const t = sheetToTable(s.rows);
    if (!t.header.some((h) => ALIASES.title.includes(h.toLowerCase().trim()))) continue;
    const r = importTable(t.header, t.rows, base);
    all.push(...r.rows);
    info.push({ name: s.name, rows: r.rows.length });
    if (!Object.keys(mapped).length) {
      mapped = r.mappedColumns;
      missing = r.missing;
      format = r.format;
    }
  }
  if (!info.length) throw new Error("Không thấy sheet nào có cột Title / Document Title.");
  return { rows: all, format, mappedColumns: mapped, missing, sheets: info };
}

export interface ImportCheck {
  /** Mỗi chuỗi tìm trong file và số dòng dùng chuỗi đó. */
  queries: { query: string; rows: number; blocks: string; matchesRq: boolean }[];
  /** Số bài có năm < IC-Y (vòng 1 sẽ loại bằng IC-Y; không tự xóa). */
  beforeYear: number;
}

/** Kiểm file nhập: chuỗi tìm có khớp thẻ RQ không, bao nhiêu bài trước năm IC-Y. */
export function checkImport(rows: RecordRow[], originalString: string, fromYear: number, fallbackQuery: string): ImportCheck {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const q = r.query || fallbackQuery;
    counts.set(q, (counts.get(q) ?? 0) + 1);
  }
  return {
    queries: [...counts.entries()].map(([query, n]) => {
      const d = query ? describeBlocks(query, originalString) : { label: "(file không ghi chuỗi tìm)", matchesRq: false };
      return { query, rows: n, blocks: d.label, matchesRq: d.matchesRq };
    }),
    beforeYear: fromYear ? rows.filter((r) => r.year && Number(r.year) < fromYear).length : 0
  };
}
