import type { PageReadResult } from "../readers/pageReaders";
import { finalizeRow, joinAuthors } from "./normalize";
import { DATABASES, makeRow, RecordRow } from "./schema";

/** Số kết quả từ dòng "About 1,230 results" / "Khoảng 1.230 kết quả" / "1,234 Results". */
export function parseTotal(text: string): number | null {
  const m = text.match(/(\d[\d.,\s]*)\s*(results?|kết quả|résultats|ergebnisse)/i) ?? text.match(/(\d[\d.,]*)/);
  if (!m) return null;
  const n = Number(m[1].replace(/[.,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function pageToRows(p: PageReadResult, retrievedDate: string): RecordRow[] {
  const database = p.site === "acm" ? DATABASES.acm : DATABASES.scholar;
  return p.items
    .filter((it) => it.title)
    .map((it) =>
      finalizeRow(
        makeRow({
          database,
          source: "search",
          title: it.title,
          authors: joinAuthors(it.authors),
          year: it.year,
          venue: it.venue,
          doi: it.doi,
          abstract: it.abstract,
          url: it.url,
          query: p.query,
          retrieved_date: retrievedDate
        })
      )
    );
}
