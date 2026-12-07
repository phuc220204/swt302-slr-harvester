import { normalizeTitle } from "./normalize";
import { COLUMNS, RecordRow } from "./schema";

export type DupReason = "doi" | "title";

export interface DedupResult<T extends RecordRow = RecordRow> {
  rows: T[];
  before: number;
  after: number;
  byDoi: number;
  /** Trùng theo tiêu đề chuẩn hóa + họ tác giả đầu + năm (hoặc tiêu đề + năm khi thiếu tác giả). */
  byTitle: number;
  removed: { kept: string; dropped: string; reason: DupReason }[];
  /** groups[i] = chỉ số (trong input) của mọi bản ghi gộp vào rows[i]. */
  groups: number[][];
}

function fold(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "");
}

/**
 * Họ của tác giả đầu tiên. Nhận "Ann Lee; Bo Chen", "Lee, Ann; Chen, Bo", "A Lee, B Chen" (Scholar),
 * "Ann Lee, Bo Chen" (file OpenAlex). Rỗng nếu không có tác giả.
 */
export function firstAuthorSurname(authors: string): string {
  const first = (authors ?? "").split(/;|\band\b/)[0].replace(/…|\.\.\./g, "").trim();
  if (!first) return "";
  const parts = first.split(",").map((p) => p.trim()).filter(Boolean);
  let name = parts[0] ?? "";
  // "Lee, Ann" (họ trước dấu phẩy): phần đầu chỉ một từ, phần sau là tên/viết tắt.
  if (parts.length >= 2 && !/\s/.test(parts[0]) && /^[\p{L}.\-\s]+$/u.test(parts[1]) && parts[1].split(/\s+/).length <= 3) {
    return fold(parts[0]);
  }
  name = name.replace(/\s+(jr|sr|ii|iii)\.?$/i, "");
  const words = name.split(/\s+/).filter(Boolean);
  return fold(words[words.length - 1] ?? "");
}

/** Mức đầy đủ của bản ghi: bản nào đầy đủ hơn được giữ khi trùng. Bản đã đăng hơn preprint. */
function completeness(r: RecordRow): number {
  let n = 0;
  for (const c of ["doi", "abstract", "venue", "year", "authors"] as const) if (r[c]) n++;
  if (r.doi && !r.doi.startsWith("10.48550/") && !/arxiv/i.test(r.venue)) n += 0.5;
  return n;
}

/**
 * Bỏ trùng theo hướng dẫn RBL-1 (Bước 4): cùng DOI, hoặc cùng tên + tác giả + năm.
 * - Thứ tự xét: DOI → tiêu đề chuẩn hóa + họ tác giả đầu + năm → (một bên thiếu tác giả) tiêu đề chuẩn hóa + năm.
 * - Giữ bản đầy đủ hơn (record_id của bản được giữ), điền ô trống từ bản bị bỏ.
 * - Bản hội nghị và bản tạp chí mở rộng (khác năm / khác tiêu đề) KHÔNG gộp ở đây: người lọc đánh EC-D ở vòng 1.
 */
export function dedupe<T extends RecordRow>(input: T[], opts: { mergeDatabase?: boolean } = {}): DedupResult<T> {
  const kept: T[] = [];
  const groups: number[][] = [];
  const byDoiMap = new Map<string, number>();
  const tayMap = new Map<string, number>(); // tiêu đề|họ|năm
  const tyMap = new Map<string, number[]>(); // tiêu đề|năm -> các bản giữ
  const removed: DedupResult["removed"] = [];
  let byDoi = 0;
  let byTitle = 0;

  const register = (idx: number) => {
    const r = kept[idx];
    if (r.doi && !byDoiMap.has(r.doi)) byDoiMap.set(r.doi, idx);
    const t = normalizeTitle(r.title);
    if (!t) return;
    const ty = `${t}|${r.year}`;
    const sur = firstAuthorSurname(r.authors);
    if (sur && !tayMap.has(`${ty}|${sur}`)) tayMap.set(`${ty}|${sur}`, idx);
    const list = tyMap.get(ty) ?? [];
    if (!list.includes(idx)) list.push(idx);
    tyMap.set(ty, list);
  };

  input.forEach((raw, inputIdx) => {
    const row = { ...raw };
    const t = normalizeTitle(row.title);
    const sur = firstAuthorSurname(row.authors);
    const ty = `${t}|${row.year}`;
    let hit = -1;
    let reason: DupReason = "doi";
    if (row.doi && byDoiMap.has(row.doi)) hit = byDoiMap.get(row.doi)!;
    else if (t) {
      reason = "title";
      if (sur && tayMap.has(`${ty}|${sur}`)) hit = tayMap.get(`${ty}|${sur}`)!;
      else {
        // Một trong hai bản thiếu tác giả: so tiêu đề + năm.
        const cands = tyMap.get(ty) ?? [];
        const c = cands.find((i) => !sur || !firstAuthorSurname(kept[i].authors));
        if (c !== undefined) hit = c;
      }
    }
    if (hit < 0) {
      kept.push(row);
      groups.push([inputIdx]);
      register(kept.length - 1);
      return;
    }
    const old = kept[hit];
    const [winner, loser] = completeness(row) > completeness(old) ? [row, old] : [old, row];
    const merged = { ...winner };
    for (const c of COLUMNS) {
      if (c === "record_id") continue;
      if (!merged[c] && loser[c]) merged[c] = loser[c];
    }
    if (opts.mergeDatabase) {
      const dbs = [...new Set([...old.database.split("; "), ...row.database.split("; ")].filter(Boolean))];
      merged.database = dbs.join("; ");
    }
    kept[hit] = merged;
    groups[hit].push(inputIdx);
    register(hit);
    removed.push({ kept: merged.title, dropped: loser.title, reason });
    if (reason === "doi") byDoi++;
    else byTitle++;
  });
  return { rows: kept, before: input.length, after: kept.length, byDoi, byTitle, removed, groups };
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
