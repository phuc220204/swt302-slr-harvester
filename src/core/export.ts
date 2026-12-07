import { assignRecordIds } from "./csv";
import { dedupe, DedupResult } from "./dedup";
import { doiUrl } from "./normalize";
import { COLUMNS, RecordRow } from "./schema";

/** Cột của 02_after_screening_v1.csv: giữ nguyên 13 cột của 01, thêm 2 cột vòng 1. */
export const V1_COLUMNS = [...COLUMNS, "v1_decision", "v1_reason"] as const;

export interface Export01<T extends RecordRow> {
  /** Mọi bản ghi đã gộp, đã đánh record_id (trước bỏ trùng). */
  numbered: T[];
  dedup: DedupResult<T>;
  /** Dòng của 01_all_records.csv (sau bỏ trùng, giữ record_id gốc, url = https://doi.org/DOI khi có DOI). */
  rows: RecordRow[];
}

/**
 * Theo RBL-1: "record_id tự đánh số ngay khi gộp file, trước khi bỏ trùng" rồi giữ nguyên qua 01 → 02 → 03.
 * Nên đánh R001… cho mọi bản ghi theo thứ tự gộp, rồi mới bỏ trùng; 01 có thể nhảy số (R001, R003…).
 */
export function build01<T extends RecordRow>(records: T[]): Export01<T> {
  const numbered = assignRecordIds(records);
  const d = dedupe(numbered);
  const rows = d.rows.map((r) => {
    const out = {} as RecordRow;
    for (const c of COLUMNS) out[c] = r[c] ?? "";
    if (out.doi) out.url = doiUrl(out.doi);
    return out;
  });
  return { numbered, dedup: d, rows };
}

/** Khung 02: các dòng 01 + v1_decision, v1_reason để trống (điền INCLUDE / EXCLUDE / Unsure và mã IC/EC). */
export function build02Skeleton(rows01: RecordRow[]): Record<string, string>[] {
  return rows01.map((r) => ({ ...r, v1_decision: "", v1_reason: "" }));
}
