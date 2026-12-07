// Cột chuẩn của 01_all_records.csv theo hướng dẫn RBL-1 (đúng thứ tự).
export const COLUMNS = [
  "record_id",
  "database",
  "source",
  "title",
  "authors",
  "year",
  "venue",
  "doi",
  "abstract",
  "url",
  "query",
  "retrieved_date",
  "seed"
] as const;

export type Column = (typeof COLUMNS)[number];
export type RecordRow = Record<Column, string>;

/** Bản ghi lưu trong phiên: thêm runId (nội bộ, không xuất CSV) để xóa được theo lượt. */
export type StoredRow = RecordRow & { runId?: string };

export type SourceKind = "search" | "snowball-back" | "snowball-fwd";

export const DATABASES = {
  ieee: "IEEE Xplore",
  acm: "ACM DL",
  openalex: "OpenAlex",
  s2: "Semantic Scholar",
  scholar: "Google Scholar",
  arxiv: "arXiv"
} as const;

export type DatabaseKey = keyof typeof DATABASES;

export function emptyRow(): RecordRow {
  return Object.fromEntries(COLUMNS.map((c) => [c, ""])) as RecordRow;
}

export function makeRow(partial: Partial<RecordRow>): RecordRow {
  const row = emptyRow();
  for (const c of COLUMNS) {
    const v = partial[c];
    if (v !== undefined && v !== null) row[c] = String(v);
  }
  return row;
}

/** Một lượt tìm (để ghi search-log): chuỗi đã gửi nguyên văn, số nguồn báo, số lấy được. */
export interface SearchRun {
  id: string;
  database: string;
  method: string; // "API" | "Nhập file" | "Đọc trang đang xem" | ...
  queryOriginal: string;
  querySent: string;
  date: string; // YYYY-MM-DD
  reportedTotal: number | null; // số kết quả nguồn báo (null nếu không biết)
  fetched: number; // số bản ghi lấy về trong lượt này
  added: number; // số dòng thêm vào bảng sau khi lượt kết thúc
  note: string;
  error?: string;
  /** Mô tả số khối của chuỗi đã gửi so với thẻ RQ, vd "3 khối (P·I·O)", "2 khối (bỏ khối O)". */
  blocks?: string;
  /** Trường tìm + bộ lọc đã dùng, vd "tiêu đề + abstract; năm ≥ 2023". */
  filters?: string;
  /** Lý do chỉnh chuỗi / ghi chú của người chạy (sửa được trên bảng lượt). */
  reason?: string;
}

export interface SnowballEntry {
  seedDoi: string;
  round: number;
  direction: "Lùi" | "Tiến";
  screened: number; // số đã lướt
  added: number; // số thêm vào 01
  finalIncluded: string; // để trống, điền sau screening
  via: string; // Semantic Scholar / OpenAlex
}

export function todayIso(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
