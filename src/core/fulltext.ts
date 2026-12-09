// Bước 5 (RBL-1): chọn record cần full-text, đặt tên file PDF, ghi dòng log khi không lấy được.
import { firstAuthorSurname } from "./dedup";
import { normalizeDoi } from "./normalize";

/** Một dòng của 02_after_screening_v1.csv (13 cột chuẩn + v1_decision, v1_reason). */
export type ScreenedRow = Record<string, string>;

/** Chỉ record INCLUDE hoặc Unsure ở vòng 1 mới cần full-text (RBL-1 Bước 5). */
export function needsFulltext(row: ScreenedRow): boolean {
  const d = (row.v1_decision ?? "").trim().toLowerCase();
  return d === "include" || d === "unsure";
}

const STOP = new Set(
  "a an the of on in for to and or with by from at as is are via using use towards toward into how what why when do does can its their our we".split(" ")
);

/** Bỏ dấu, chỉ giữ chữ và số (tên file an toàn trên Windows). */
function ascii(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]/g, "");
}

/** Từ khóa = từ có nghĩa đầu tiên của tiêu đề (bỏ mạo từ, giới từ). */
export function titleKeyword(title: string): string {
  for (const w of (title ?? "").split(/[\s:;,.!?()[\]{}"'/\\-]+/)) {
    const clean = ascii(w);
    if (clean.length > 1 && !STOP.has(clean.toLowerCase())) return clean[0].toUpperCase() + clean.slice(1);
  }
  return "Paper";
}

/** Tên file theo quy ước RBL-1: Author_Year_Keyword.pdf (vd Bhatia_2023_ChatGPT.pdf). */
export function pdfFileName(row: { authors?: string; year?: string; title?: string }): string {
  const surname = ascii(firstAuthorSurname(row.authors ?? "")) || "Unknown";
  const author = surname[0].toUpperCase() + surname.slice(1);
  const y = (row.year ?? "").trim();
  const year = /^\d{4}$/.test(y) ? y : "n.d";
  return `${author}_${year}_${titleKeyword(row.title ?? "")}.pdf`;
}

export interface OaLink {
  via: "OpenAlex" | "Unpaywall" | "arXiv";
  url: string;
  /** true khi link trỏ thẳng tới file PDF; false là trang bài có bản mở. */
  pdf: boolean;
}

/** Bản mở arXiv suy ra từ DOI 10.48550/arxiv.<id>. */
export function arxivPdfFromDoi(doi: string): OaLink | null {
  const m = /^10\.48550\/arxiv\.(.+)$/i.exec(normalizeDoi(doi));
  return m ? { via: "arXiv", url: `https://arxiv.org/pdf/${m[1]}`, pdf: true } : null;
}

/** Các link bản mở trong một work OpenAlex (best_oa_location, open_access.oa_url). */
export function openAlexOaLinks(w: {
  open_access?: { is_oa?: boolean; oa_url?: string | null } | null;
  best_oa_location?: { pdf_url?: string | null; landing_page_url?: string | null } | null;
}): OaLink[] {
  const out: OaLink[] = [];
  const pdf = w.best_oa_location?.pdf_url;
  if (pdf) out.push({ via: "OpenAlex", url: pdf, pdf: true });
  const oa = w.open_access?.is_oa ? w.open_access.oa_url : null;
  if (oa && oa !== pdf) out.push({ via: "OpenAlex", url: oa, pdf: /\.pdf($|\?)/i.test(oa) });
  return out;
}

/** Các link bản mở trong phản hồi Unpaywall /v2/{doi}. */
export function unpaywallLinks(j: {
  is_oa?: boolean;
  best_oa_location?: { url_for_pdf?: string | null; url?: string | null } | null;
}): OaLink[] {
  if (!j.is_oa || !j.best_oa_location) return [];
  const out: OaLink[] = [];
  const { url_for_pdf, url } = j.best_oa_location;
  if (url_for_pdf) out.push({ via: "Unpaywall", url: url_for_pdf, pdf: true });
  if (url && url !== url_for_pdf) out.push({ via: "Unpaywall", url, pdf: false });
  return out;
}

/** Gộp link, bỏ link trùng, đưa link PDF lên trước. */
export function mergeLinks(links: OaLink[]): OaLink[] {
  const seen = new Set<string>();
  const out = links.filter((l) => (seen.has(l.url) ? false : (seen.add(l.url), true)));
  return out.sort((a, b) => Number(b.pdf) - Number(a.pdf));
}

/** Dòng ghi vào search-log.md cho bài chưa lấy được full-text: `DOI | các cách đã thử | ngày`. */
export function fulltextLogLine(doiOrTitle: string, tried: string[], date: string): string {
  return `${doiOrTitle} | ${tried.join("; ")} | ${date}`;
}
