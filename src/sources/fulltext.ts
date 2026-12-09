// Tìm bản mở (open access) cho từng record cần full-text: OpenAlex, Unpaywall, arXiv.
// Chỉ dùng nguồn hợp pháp; bài không có bản mở thì người làm tự thử bước 3–4 của RBL-1 (bản mở khác, xin tác giả).
import { arxivPdfFromDoi, mergeLinks, OaLink, openAlexOaLinks, pdfFileName, ScreenedRow, unpaywallLinks } from "../core/fulltext";
import { normalizeDoi } from "../core/normalize";
import { fetchJson, HttpError, Progress, sleep } from "./http";

export interface FulltextResult {
  row: ScreenedRow;
  doi: string;
  fileName: string;
  links: OaLink[];
  /** Các cách công cụ đã thử (ghi vào search-log khi không tìm được). */
  tried: string[];
  errors: string[];
}

interface OAOpenAccess {
  doi: string | null;
  open_access?: { is_oa?: boolean; oa_url?: string | null } | null;
  best_oa_location?: { pdf_url?: string | null; landing_page_url?: string | null } | null;
}

async function openAlexOa(dois: string[], apiKey: string, signal?: AbortSignal): Promise<Map<string, OAOpenAccess>> {
  const out = new Map<string, OAOpenAccess>();
  for (let i = 0; i < dois.length; i += 50) {
    const chunk = dois.slice(i, i + 50);
    const params = new URLSearchParams({ filter: `doi:${chunk.join("|")}`, "per-page": "50", select: "doi,open_access,best_oa_location" });
    if (apiKey) params.set("api_key", apiKey);
    const page = await fetchJson<{ results: OAOpenAccess[] }>(`https://api.openalex.org/works?${params}`, { signal });
    for (const w of page.results) {
      const d = normalizeDoi(w.doi);
      if (d) out.set(d, w);
    }
    await sleep(150, signal);
  }
  return out;
}

export async function findOpenAccess(
  rows: ScreenedRow[],
  opts: { openalexKey: string; unpaywallEmail: string },
  signal?: AbortSignal,
  progress?: Progress
): Promise<FulltextResult[]> {
  const dois = [...new Set(rows.map((r) => normalizeDoi(r.doi)).filter(Boolean))];
  progress?.(`OpenAlex: tra bản mở cho ${dois.length} DOI…`);
  let oa = new Map<string, OAOpenAccess>();
  let oaError = "";
  try {
    oa = await openAlexOa(dois, opts.openalexKey, signal);
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    oaError = `OpenAlex lỗi: ${(e as Error).message}`;
  }
  const results: FulltextResult[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const doi = normalizeDoi(row.doi);
    const links: OaLink[] = [];
    const tried: string[] = [];
    const errors: string[] = [];
    if (doi) {
      tried.push("OpenAlex OA");
      if (oaError) errors.push(oaError);
      const w = oa.get(doi);
      if (w) links.push(...openAlexOaLinks(w));
      const ax = arxivPdfFromDoi(doi);
      if (ax) {
        tried.push("arXiv");
        links.push(ax);
      }
      if (opts.unpaywallEmail) {
        tried.push("Unpaywall");
        progress?.(`Unpaywall ${i + 1}/${rows.length}: ${doi}`);
        try {
          const j = await fetchJson<Parameters<typeof unpaywallLinks>[0]>(
            `https://api.unpaywall.org/v2/${encodeURIComponent(doi)}?email=${encodeURIComponent(opts.unpaywallEmail)}`,
            { signal, maxRetries: 3 }
          );
          links.push(...unpaywallLinks(j));
        } catch (e) {
          if ((e as Error).name === "AbortError") throw e;
          // 404 = Unpaywall không có DOI này: không phải lỗi, chỉ là không có bản mở.
          if (!(e instanceof HttpError && e.status === 404)) errors.push(`Unpaywall: ${(e as Error).message}`);
        }
        await sleep(100, signal);
      }
    } else {
      errors.push("Không có DOI: tìm bản mở thủ công theo tiêu đề (Google Scholar → All versions, arXiv, CORE).");
    }
    results.push({ row, doi, fileName: pdfFileName(row), links: mergeLinks(links), tried, errors });
  }
  return results;
}
