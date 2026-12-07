import { finalizeRow, joinAuthors, normalizeDoi, rebuildAbstract } from "../core/normalize";
import { DATABASES, makeRow, RecordRow } from "../core/schema";
import { fetchJson, redactUrl, sleep } from "./http";
import { HarvestCtx, HarvestResult } from "./types";

const BASE = "https://api.openalex.org/works";
const SELECT = "id,doi,display_name,publication_year,authorships,primary_location,abstract_inverted_index,type";

export interface OAWork {
  id: string;
  doi: string | null;
  display_name: string | null;
  publication_year: number | null;
  authorships?: { author?: { display_name?: string } }[];
  primary_location?: { landing_page_url?: string | null; source?: { display_name?: string | null } | null } | null;
  abstract_inverted_index?: Record<string, number[]> | null;
  referenced_works?: string[];
}

interface OAPage {
  meta: { count: number; next_cursor?: string | null };
  results: OAWork[];
}

export function oaToRow(w: OAWork, base: Partial<RecordRow>): RecordRow {
  const doi = normalizeDoi(w.doi);
  return finalizeRow(
    makeRow({
      ...base,
      title: w.display_name ?? "",
      authors: joinAuthors((w.authorships ?? []).map((a) => a.author?.display_name ?? "")),
      year: w.publication_year ? String(w.publication_year) : "",
      venue: w.primary_location?.source?.display_name ?? (doi.startsWith("10.48550/") ? "arXiv preprint" : ""),
      doi,
      abstract: rebuildAbstract(w.abstract_inverted_index),
      url: doi ? `https://doi.org/${doi}` : w.primary_location?.landing_page_url ?? w.id ?? ""
    })
  );
}

export type OAField = "title_and_abstract" | "title" | "fulltext";

function withKey(params: URLSearchParams, apiKey?: string) {
  if (apiKey) params.set("api_key", apiKey);
  return params;
}

/** Tìm OpenAlex bằng Boolean string, phân trang cursor (200/trang). */
export async function searchOpenAlex(
  query: string,
  opts: { field: OAField; fromYear?: number; apiKey?: string },
  ctx: HarvestCtx
): Promise<HarvestResult> {
  const filters: string[] = [];
  const params = new URLSearchParams();
  if (opts.field === "fulltext") params.set("search", query);
  else filters.push(`${opts.field}.search:${query.replace(/,/g, " ")}`);
  if (opts.fromYear) filters.push(`from_publication_date:${opts.fromYear}-01-01`);
  if (filters.length) params.set("filter", filters.join(","));
  params.set("per-page", "200");
  params.set("select", SELECT);
  withKey(params, opts.apiKey);
  const base: Partial<RecordRow> = { database: DATABASES.openalex, source: "search", query, retrieved_date: ctx.retrievedDate };

  const rows: RecordRow[] = [];
  let cursor: string | null = "*";
  let total: number | null = null;
  let firstUrl = "";
  while (cursor) {
    params.set("cursor", cursor);
    const url = `${BASE}?${params.toString()}`;
    if (!firstUrl) firstUrl = url;
    const page: OAPage = await fetchJson<OAPage>(url, {
      signal: ctx.signal,
      onWait: (s, r) => ctx.onProgress?.(`OpenAlex: ${r}, chờ ${s} giây rồi thử lại…`)
    });
    total = page.meta.count;
    for (const w of page.results) rows.push(oaToRow(w, base));
    ctx.onProgress?.(`OpenAlex: đã lấy ${rows.length}/${total}`);
    if (rows.length >= ctx.maxRecords || page.results.length === 0) break;
    cursor = page.meta.next_cursor ?? null;
    await sleep(150, ctx.signal);
  }
  const note =
    total !== null && rows.length < total
      ? `Dừng ở giới hạn ${ctx.maxRecords} bản ghi (nguồn báo ${total}).`
      : opts.field === "fulltext"
        ? "Tìm cả full text (tham số search)."
        : `Tìm trong ${opts.field === "title" ? "tiêu đề" : "tiêu đề + abstract"}.`;
  return { rows, reportedTotal: total, querySent: query, requestUrl: redactUrl(firstUrl), note };
}

/** Lấy work theo danh sách DOI (tối đa 50 DOI / lần gọi). */
export async function openAlexByDois(dois: string[], apiKey: string | undefined, signal?: AbortSignal): Promise<Map<string, OAWork>> {
  const out = new Map<string, OAWork>();
  for (let i = 0; i < dois.length; i += 50) {
    const chunk = dois.slice(i, i + 50);
    const params = withKey(new URLSearchParams({ filter: `doi:${chunk.join("|")}`, "per-page": "50", select: SELECT }), apiKey);
    const page = await fetchJson<OAPage>(`${BASE}?${params}`, { signal });
    for (const w of page.results) {
      const d = normalizeDoi(w.doi);
      if (d) out.set(d, w);
    }
    await sleep(150, signal);
  }
  return out;
}

/** Lấy work theo OpenAlex ID (W123…), 50 ID / lần. */
export async function openAlexByIds(ids: string[], apiKey: string | undefined, signal?: AbortSignal): Promise<OAWork[]> {
  const out: OAWork[] = [];
  const short = ids.map((x) => x.replace(/^https?:\/\/openalex\.org\//, ""));
  for (let i = 0; i < short.length; i += 50) {
    const chunk = short.slice(i, i + 50);
    const params = withKey(new URLSearchParams({ filter: `openalex:${chunk.join("|")}`, "per-page": "50", select: SELECT }), apiKey);
    const page = await fetchJson<OAPage>(`${BASE}?${params}`, { signal });
    out.push(...page.results);
    await sleep(150, signal);
  }
  return out;
}

export async function openAlexWork(doi: string, apiKey: string | undefined, signal?: AbortSignal): Promise<OAWork> {
  const params = withKey(new URLSearchParams({ select: `${SELECT},referenced_works` }), apiKey);
  return fetchJson<OAWork>(`${BASE}/doi:${encodeURIComponent(doi)}?${params}`, { signal });
}

/** Các bài trích dẫn một work (snowball tiến), phân trang cursor. */
export async function openAlexCitedBy(workId: string, apiKey: string | undefined, max: number, signal?: AbortSignal): Promise<{ works: OAWork[]; total: number }> {
  const id = workId.replace(/^https?:\/\/openalex\.org\//, "");
  const works: OAWork[] = [];
  let cursor: string | null = "*";
  let total = 0;
  while (cursor && works.length < max) {
    const params = withKey(new URLSearchParams({ filter: `cites:${id}`, "per-page": "200", select: SELECT, cursor }), apiKey);
    const page: OAPage = await fetchJson<OAPage>(`${BASE}?${params}`, { signal });
    total = page.meta.count;
    works.push(...page.results);
    if (!page.results.length) break;
    cursor = page.meta.next_cursor ?? null;
    await sleep(150, signal);
  }
  return { works, total };
}

/** Tìm DOI theo tiêu đề (dùng cho bản ghi Google Scholar không có DOI). Chỉ nhận khi tiêu đề chuẩn hóa trùng khớp. */
export async function openAlexByTitle(title: string, apiKey: string | undefined, signal?: AbortSignal): Promise<OAWork[]> {
  const clean = title.replace(/[,:|"()]/g, " ").replace(/\s+/g, " ").trim();
  const params = withKey(new URLSearchParams({ filter: `title.search:${clean}`, "per-page": "5", select: SELECT }), apiKey);
  const page = await fetchJson<OAPage>(`${BASE}?${params}`, { signal });
  return page.results;
}
