import { COLUMNS, RecordRow } from "./schema";

/** DOI: bỏ tiền tố https://doi.org/ hoặc doi:, chữ thường, bỏ khoảng trắng. */
export function normalizeDoi(raw: string | null | undefined): string {
  if (!raw) return "";
  let d = String(raw).trim();
  d = d.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
  d = d.replace(/\s+/g, "");
  try {
    if (/%[0-9a-f]{2}/i.test(d)) d = decodeURIComponent(d);
  } catch {
    /* giữ nguyên */
  }
  d = d.replace(/[.,;]+$/, "");
  if (!/^10\.\d{4,9}\//.test(d)) return "";
  return d.toLowerCase();
}

/** Tìm DOI trong một chuỗi bất kỳ (URL, văn bản). */
export function findDoi(text: string | null | undefined): string {
  if (!text) return "";
  const m = String(text).match(/10\.\d{4,9}\/[^\s"'<>?#&]+/);
  return m ? normalizeDoi(m[0]) : "";
}

/** Tiêu đề chuẩn hóa để bỏ trùng: chữ thường, bỏ dấu câu, gộp khoảng trắng. */
export function normalizeTitle(raw: string | null | undefined): string {
  if (!raw) return "";
  return String(raw)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Làm sạch văn bản: gộp khoảng trắng, bỏ thẻ HTML/JATS đơn giản. */
export function cleanText(raw: string | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  return String(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Danh sách tác giả -> "A; B; C". Nhận mảng hoặc chuỗi phân cách bởi ; | hoặc " and ". */
export function joinAuthors(input: string[] | string | null | undefined): string {
  if (!input) return "";
  const list = Array.isArray(input) ? input : String(input).split(/\s*;\s*|\s*\|\s*|\s+and\s+/);
  return list
    .map((a) => cleanText(a))
    .filter(Boolean)
    .join("; ");
}

export function normalizeYear(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  const m = String(raw).match(/(19|20)\d{2}/);
  return m ? m[0] : "";
}

export function doiUrl(doi: string): string {
  return doi ? `https://doi.org/${doi}` : "";
}

/** Dựng abstract từ abstract_inverted_index của OpenAlex. */
export function rebuildAbstract(index: Record<string, number[]> | null | undefined): string {
  if (!index) return "";
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const p of positions) words[p] = word;
  }
  return words.filter((w) => w !== undefined).join(" ").trim();
}

/** Chuẩn hóa toàn bộ một dòng: DOI, năm, URL tạo từ DOI nếu thiếu, gộp khoảng trắng. */
export function finalizeRow(row: RecordRow): RecordRow {
  const out = { ...row };
  for (const c of COLUMNS) out[c] = cleanText(out[c]);
  out.doi = normalizeDoi(out.doi) || findDoi(out.url);
  out.year = normalizeYear(out.year);
  if (!out.url && out.doi) out.url = doiUrl(out.doi);
  return out;
}

/** Mã arXiv -> DOI DataCite (10.48550/arxiv.<id>), bỏ hậu tố phiên bản. */
export function arxivIdToDoi(id: string): string {
  const m = id.match(/(\d{4}\.\d{4,5}|[a-z-]+(\.[A-Z]{2})?\/\d{7})(v\d+)?/i);
  return m ? `10.48550/arxiv.${m[1].toLowerCase()}` : "";
}
