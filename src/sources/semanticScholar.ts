import { arxivIdToDoi, finalizeRow, joinAuthors, normalizeDoi } from "../core/normalize";
import { DATABASES, makeRow, RecordRow } from "../core/schema";
import { fetchJson, redactUrl, sleep } from "./http";
import { HarvestCtx, HarvestResult } from "./types";

const API = "https://api.semanticscholar.org/graph/v1";
export const S2_FIELDS = "title,authors,year,venue,externalIds,abstract,url,publicationVenue";
// Không có key: giới hạn chung rất thấp -> giãn cách 1,1 giây/lần gọi.
const GAP_MS = 1100;

export interface S2Paper {
  paperId?: string | null;
  title?: string | null;
  authors?: { name?: string }[];
  year?: number | null;
  venue?: string | null;
  publicationVenue?: { name?: string } | null;
  externalIds?: Record<string, string | number> | null;
  abstract?: string | null;
  url?: string | null;
}

export function s2Doi(p: S2Paper): string {
  const ids = p.externalIds ?? {};
  const doi = normalizeDoi(String(ids.DOI ?? ""));
  if (doi) return doi;
  return ids.ArXiv ? arxivIdToDoi(String(ids.ArXiv)) : "";
}

export function s2ToRow(p: S2Paper, base: Partial<RecordRow>): RecordRow {
  const doi = s2Doi(p);
  let venue = p.publicationVenue?.name || p.venue || "";
  if (/^arxiv(\.org)?$/i.test(venue) || (!venue && p.externalIds?.ArXiv)) venue = "arXiv preprint";
  return finalizeRow(
    makeRow({
      ...base,
      title: p.title ?? "",
      authors: joinAuthors((p.authors ?? []).map((a) => a.name ?? "")),
      year: p.year ? String(p.year) : "",
      venue,
      doi,
      abstract: p.abstract ?? "",
      url: doi ? `https://doi.org/${doi}` : p.url ?? ""
    })
  );
}

function headers(apiKey?: string): Record<string, string> | undefined {
  return apiKey ? { "x-api-key": apiKey } : undefined;
}

/** /paper/search/bulk: cú pháp + | - "…", phân trang bằng token (1000/trang). */
export async function searchSemanticScholar(
  query: string,
  opts: { fromYear?: number; apiKey?: string },
  ctx: HarvestCtx
): Promise<HarvestResult> {
  const params = new URLSearchParams({ query, fields: S2_FIELDS });
  if (opts.fromYear) params.set("year", `${opts.fromYear}-`);
  const base: Partial<RecordRow> = { database: DATABASES.s2, source: "search", query, retrieved_date: ctx.retrievedDate };
  const rows: RecordRow[] = [];
  let token: string | null = null;
  let total: number | null = null;
  let firstUrl = "";
  do {
    if (token) params.set("token", token);
    const url = `${API}/paper/search/bulk?${params}`;
    if (!firstUrl) firstUrl = url;
    const page: { total: number; token: string | null; data: S2Paper[] } = await fetchJson(url, {
      headers: headers(opts.apiKey),
      signal: ctx.signal,
      maxRetries: 8,
      onWait: (s, r) => ctx.onProgress?.(`Semantic Scholar: ${r}, chờ ${s} giây rồi thử lại…`)
    });
    total = page.total;
    for (const p of page.data ?? []) rows.push(s2ToRow(p, base));
    ctx.onProgress?.(`Semantic Scholar: đã lấy ${rows.length}/${total}`);
    token = page.token;
    if (rows.length >= ctx.maxRecords) break;
    if (token) await sleep(GAP_MS, ctx.signal);
  } while (token);
  const note = total !== null && rows.length < total ? `Dừng ở giới hạn ${ctx.maxRecords} bản ghi (nguồn báo ${total}).` : "API /paper/search/bulk.";
  return { rows, reportedTotal: total, querySent: query, requestUrl: redactUrl(firstUrl), note };
}

/** Lấy nhiều bài theo ID (DOI:..., ARXIV:...), tối đa 500/lần. */
export async function s2Batch(ids: string[], apiKey: string | undefined, signal?: AbortSignal): Promise<(S2Paper | null)[]> {
  const out: (S2Paper | null)[] = [];
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const res = await fetchJson<(S2Paper | null)[]>(`${API}/paper/batch?fields=${S2_FIELDS}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(headers(apiKey) ?? {}) },
      body: JSON.stringify({ ids: chunk }),
      signal,
      maxRetries: 8
    });
    out.push(...res);
    await sleep(GAP_MS, signal);
  }
  return out;
}

/** Snowball: References (lùi) hoặc Citations (tiến) của một bài theo DOI. */
export async function s2Links(
  doi: string,
  direction: "references" | "citations",
  apiKey: string | undefined,
  max: number,
  signal?: AbortSignal,
  onProgress?: (m: string) => void
): Promise<S2Paper[]> {
  const key = direction === "references" ? "citedPaper" : "citingPaper";
  const out: S2Paper[] = [];
  let offset = 0;
  for (;;) {
    const url = `${API}/paper/DOI:${encodeURIComponent(doi)}/${direction}?fields=${S2_FIELDS}&limit=1000&offset=${offset}`;
    const page = await fetchJson<{ next?: number; data: Record<string, S2Paper>[] }>(url, {
      headers: headers(apiKey),
      signal,
      maxRetries: 8,
      onWait: (s, r) => onProgress?.(`Semantic Scholar: ${r}, chờ ${s} giây…`)
    });
    for (const d of page.data ?? []) if (d[key]?.title) out.push(d[key]);
    onProgress?.(`Semantic Scholar ${direction === "references" ? "References" : "Citations"}: ${out.length}`);
    if (page.next === undefined || page.next === null || out.length >= max) break;
    offset = page.next;
    await sleep(GAP_MS, signal);
  }
  return out;
}
