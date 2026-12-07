import { finalizeRow, joinAuthors } from "../core/normalize";
import { DATABASES, makeRow, RecordRow } from "../core/schema";
import { fetchJson, redactUrl, sleep } from "./http";
import { HarvestCtx, HarvestResult } from "./types";

const API = "https://ieeexploreapi.ieee.org/api/v1/search/articles";

interface IeeeArticle {
  title?: string;
  authors?: { authors?: { full_name?: string }[] };
  publication_year?: string | number;
  publication_title?: string;
  doi?: string;
  abstract?: string;
  html_url?: string;
  pdf_url?: string;
}

/** IEEE Xplore Metadata API (cần key miễn phí), 200 bản ghi / lần gọi. */
export async function searchIeee(query: string, opts: { apiKey: string; fromYear?: number }, ctx: HarvestCtx): Promise<HarvestResult> {
  if (!opts.apiKey) throw new Error("Chưa có IEEE API key. Dùng cách Export CSV trên IEEE Xplore rồi nhập file.");
  const base: Partial<RecordRow> = { database: DATABASES.ieee, source: "search", query, retrieved_date: ctx.retrievedDate };
  const rows: RecordRow[] = [];
  let start = 1;
  let total: number | null = null;
  let firstUrl = "";
  for (;;) {
    const params = new URLSearchParams({ querytext: query, max_records: "200", start_record: String(start), format: "json", apikey: opts.apiKey });
    if (opts.fromYear) params.set("start_year", String(opts.fromYear));
    const url = `${API}?${params}`;
    if (!firstUrl) firstUrl = url;
    const page = await fetchJson<{ total_records?: number; articles?: IeeeArticle[] }>(url, {
      signal: ctx.signal,
      onWait: (s, r) => ctx.onProgress?.(`IEEE: ${r}, chờ ${s} giây…`)
    });
    total = page.total_records ?? 0;
    const arts = page.articles ?? [];
    for (const a of arts) {
      rows.push(
        finalizeRow(
          makeRow({
            ...base,
            title: a.title,
            authors: joinAuthors((a.authors?.authors ?? []).map((x) => x.full_name ?? "")),
            year: String(a.publication_year ?? ""),
            venue: a.publication_title,
            doi: a.doi,
            abstract: a.abstract,
            url: a.doi ? "" : a.html_url ?? a.pdf_url ?? ""
          })
        )
      );
    }
    ctx.onProgress?.(`IEEE: đã lấy ${rows.length}/${total}`);
    if (!arts.length || rows.length >= total || rows.length >= ctx.maxRecords) break;
    start += 200;
    await sleep(500, ctx.signal);
  }
  return { rows, reportedTotal: total, querySent: query, requestUrl: redactUrl(firstUrl), note: "IEEE Xplore Metadata API." };
}
