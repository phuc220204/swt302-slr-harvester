import { parseCsv } from "./csv";
import { finalizeRow, joinAuthors, rebuildAbstract } from "./normalize";
import { COLUMNS, makeRow, RecordRow } from "./schema";

// Tên cột ở các file xuất khác nhau -> cột chuẩn.
const ALIASES: Record<string, string[]> = {
  title: ["title", "document title", "display_name", "article title", "paper title"],
  authors: ["authors", "author", "author full names", "authorships.author.display_name", "author names"],
  year: ["year", "publication year", "publication_year", "pubyear"],
  venue: ["venue", "publication title", "source title", "primary_location.source.display_name", "journal", "conference", "source"],
  doi: ["doi"],
  abstract: ["abstract", "abstract_note"],
  url: ["url", "pdf link", "link", "landing_page_url", "primary_location.landing_page_url", "doi_or_url", "id"]
};

export interface CsvImportResult {
  rows: RecordRow[];
  format: "chuan" | "khac";
  mappedColumns: Record<string, string>;
  missing: string[];
}

/** Nhận diện file là 01_all_records.csv theo cột chuẩn hay file xuất từ IEEE/OpenAlex/Scopus. */
export function importCsv(text: string, base: Partial<RecordRow>): CsvImportResult {
  const { header, rows } = parseCsv(text);
  const lower = header.map((h) => h.toLowerCase());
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
  for (const [target, names] of Object.entries(ALIASES)) {
    const idx = lower.findIndex((h) => names.includes(h));
    if (idx >= 0) mapped[target] = header[idx];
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
    return finalizeRow(
      makeRow({
        ...base,
        title: mapped.title ? r[mapped.title] : "",
        authors: mapped.authors ? joinAuthors(r[mapped.authors]) : "",
        year: mapped.year ? r[mapped.year] : "",
        venue: mapped.venue ? r[mapped.venue] : "",
        doi: mapped.doi ? r[mapped.doi] : "",
        abstract,
        url
      })
    );
  });
  return { rows: out.filter((r) => r.title), format: "khac", mappedColumns: mapped, missing };
}
