import { arxivIdToDoi, finalizeRow, joinAuthors, normalizeDoi } from "../core/normalize";
import { DATABASES, makeRow, RecordRow } from "../core/schema";
import { fetchText, redactUrl, sleep } from "./http";
import { HarvestCtx, HarvestResult } from "./types";

const API = "https://export.arxiv.org/api/query";
const PAGE = 200;

/** Đọc Atom XML của arXiv thành các dòng chuẩn. */
export function parseArxivAtom(xml: string, base: Partial<RecordRow>): { rows: RecordRow[]; total: number } {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const totalEl = doc.getElementsByTagNameNS("http://a9.com/-/spec/opensearch/1.1/", "totalResults")[0];
  const total = Number(totalEl?.textContent ?? "0");
  const rows: RecordRow[] = [];
  const entries = Array.from(doc.getElementsByTagNameNS("http://www.w3.org/2005/Atom", "entry"));
  for (const e of entries) {
    const get = (tag: string) => e.getElementsByTagNameNS("http://www.w3.org/2005/Atom", tag)[0]?.textContent ?? "";
    const idUrl = get("id");
    const absId = idUrl.replace(/^https?:\/\/arxiv\.org\/abs\//, "");
    const journalDoi = e.getElementsByTagNameNS("http://arxiv.org/schemas/atom", "doi")[0]?.textContent ?? "";
    const authors = Array.from(e.getElementsByTagNameNS("http://www.w3.org/2005/Atom", "author")).map(
      (a) => a.getElementsByTagNameNS("http://www.w3.org/2005/Atom", "name")[0]?.textContent ?? ""
    );
    const title = get("title");
    if (!title || /^Error$/i.test(title)) continue;
    rows.push(
      finalizeRow(
        makeRow({
          ...base,
          title,
          authors: joinAuthors(authors),
          year: get("published").slice(0, 4),
          venue: "arXiv preprint",
          // Ưu tiên DOI bản đã đăng (nếu tác giả khai báo), không thì DOI arXiv 10.48550/arxiv.<id>
          doi: normalizeDoi(journalDoi) || arxivIdToDoi(absId),
          abstract: get("summary"),
          url: `https://arxiv.org/abs/${absId.replace(/v\d+$/, "")}`
        })
      )
    );
  }
  return { rows, total };
}

/** arXiv API: nghỉ 3 giây giữa các lần gọi như hướng dẫn. */
export async function searchArxiv(query: string, ctx: HarvestCtx): Promise<HarvestResult> {
  const base: Partial<RecordRow> = { database: DATABASES.arxiv, source: "search", query, retrieved_date: ctx.retrievedDate };
  const rows: RecordRow[] = [];
  let start = 0;
  let total: number | null = null;
  let firstUrl = "";
  for (;;) {
    const params = new URLSearchParams({ search_query: query, start: String(start), max_results: String(PAGE), sortBy: "submittedDate", sortOrder: "descending" });
    const url = `${API}?${params}`;
    if (!firstUrl) firstUrl = url;
    const xml = await fetchText(url, { signal: ctx.signal, onWait: (s, r) => ctx.onProgress?.(`arXiv: ${r}, chờ ${s} giây…`) });
    const page = parseArxivAtom(xml, base);
    total = page.total;
    rows.push(...page.rows);
    ctx.onProgress?.(`arXiv: đã lấy ${rows.length}/${total}`);
    start += PAGE;
    if (!page.rows.length || start >= total || rows.length >= ctx.maxRecords) break;
    await sleep(3000, ctx.signal);
  }
  return { rows, reportedTotal: total, querySent: query, requestUrl: redactUrl(firstUrl), note: "arXiv API, nghỉ 3 giây giữa các lần gọi." };
}
