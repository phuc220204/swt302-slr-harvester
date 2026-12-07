import { normalizeTitle } from "./normalize";
import { COLUMNS, RecordRow } from "./schema";

export interface DedupResult {
  rows: RecordRow[];
  before: number;
  after: number;
  byDoi: number;
  byTitle: number;
  removed: { kept: string; dropped: string; reason: "doi" | "title" }[];
}

/**
 * Bỏ trùng theo hướng dẫn: trước theo DOI, sau theo tiêu đề chuẩn hóa.
 * Giữ bản ghi xuất hiện trước; ô trống của bản giữ lại được điền từ bản bị bỏ (abstract, venue...).
 * Cùng tiêu đề chuẩn hóa nhưng khác DOI (preprint arXiv và bản đã đăng) vẫn tính là trùng.
 */
function isPreprint(r: RecordRow): boolean {
  return !r.doi || r.doi.startsWith("10.48550/") || /arxiv/i.test(r.venue);
}

export function dedupe(input: RecordRow[], opts: { mergeDatabase?: boolean } = {}): DedupResult {
  const kept: RecordRow[] = [];
  const byDoiMap = new Map<string, number>();
  const byTitleMap = new Map<string, number>();
  const removed: DedupResult["removed"] = [];
  let byDoi = 0;
  let byTitle = 0;
  for (const raw of input) {
    const row = { ...raw };
    const t = normalizeTitle(row.title);
    let hit = -1;
    let reason: "doi" | "title" = "doi";
    if (row.doi && byDoiMap.has(row.doi)) hit = byDoiMap.get(row.doi)!;
    else if (t && byTitleMap.has(t)) {
      hit = byTitleMap.get(t)!;
      reason = "title";
    }
    if (hit >= 0) {
      const target = kept[hit];
      // Cùng bài: bản preprint arXiv và bản đã đăng -> giữ DOI/venue của bản đã đăng.
      if (reason === "title" && isPreprint(target) && row.doi && !isPreprint(row)) {
        if (target.doi) byDoiMap.set(target.doi, hit);
        target.doi = row.doi;
        target.venue = row.venue || target.venue;
        target.url = row.url || target.url;
      }
      for (const c of COLUMNS) {
        if (c === "record_id") continue;
        if (!target[c] && row[c]) target[c] = row[c];
      }
      if (opts.mergeDatabase && row.database && !target.database.split("; ").includes(row.database)) {
        target.database = `${target.database}; ${row.database}`;
      }
      if (target.doi && !byDoiMap.has(target.doi)) byDoiMap.set(target.doi, hit);
      removed.push({ kept: target.title, dropped: row.title, reason });
      if (reason === "doi") byDoi++;
      else byTitle++;
      continue;
    }
    kept.push(row);
    const idx = kept.length - 1;
    if (row.doi) byDoiMap.set(row.doi, idx);
    if (t && !byTitleMap.has(t)) byTitleMap.set(t, idx);
  }
  return { rows: kept, before: input.length, after: kept.length, byDoi, byTitle, removed };
}

export interface EmptyStats {
  total: number;
  doi: number;
  abstract: number;
  year: number;
}

/** "Kiểm 1 phút": đếm ô trống ở doi, abstract, year. */
export function emptyStats(rows: RecordRow[]): EmptyStats {
  return {
    total: rows.length,
    doi: rows.filter((r) => !r.doi).length,
    abstract: rows.filter((r) => !r.abstract).length,
    year: rows.filter((r) => !r.year).length
  };
}

/** Chọn ngẫu nhiên n bản ghi để mở đối chiếu (bước kiểm chứng của cô). */
export function sampleRows<T>(rows: T[], n: number, rand: () => number = Math.random): T[] {
  const copy = [...rows];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}
