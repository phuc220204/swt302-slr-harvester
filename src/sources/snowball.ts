import { normalizeDoi } from "../core/normalize";
import { DATABASES, RecordRow } from "../core/schema";
import { oaToRow, openAlexByIds, openAlexCitedBy, openAlexWork } from "./openalex";
import { s2Links, s2ToRow } from "./semanticScholar";

export type SnowVia = "s2" | "openalex";
export type SnowDir = "back" | "fwd";

export interface SnowballFetch {
  candidates: RecordRow[]; // mọi bài lấy được (trước khi lọc năm)
  totalReported: number;
  via: string;
}

/**
 * Lấy References (lùi) hoặc Citations (tiến) của seed.
 * Mặc định qua Semantic Scholar như hướng dẫn; OpenAlex là đường dự phòng khi S2 báo 429 liên tục.
 */
export async function fetchSnowball(
  seedDoiRaw: string,
  dir: SnowDir,
  via: SnowVia,
  keys: { openalex?: string; s2?: string },
  retrievedDate: string,
  signal?: AbortSignal,
  onProgress?: (m: string) => void,
  max = 2000
): Promise<SnowballFetch> {
  const seedDoi = normalizeDoi(seedDoiRaw);
  if (!seedDoi) throw new Error("DOI seed không hợp lệ (cần dạng 10.xxxx/...).");
  const base: Partial<RecordRow> = {
    database: via === "s2" ? DATABASES.s2 : DATABASES.openalex,
    source: dir === "back" ? "snowball-back" : "snowball-fwd",
    seed: seedDoi,
    query: `${dir === "back" ? "references" : "citations"} of ${seedDoi}`,
    retrieved_date: retrievedDate
  };
  if (via === "s2") {
    const papers = await s2Links(seedDoi, dir === "back" ? "references" : "citations", keys.s2, max, signal, onProgress);
    return { candidates: papers.map((p) => s2ToRow(p, base)), totalReported: papers.length, via: DATABASES.s2 };
  }
  const work = await openAlexWork(seedDoi, keys.openalex, signal);
  if (dir === "back") {
    const refs = work.referenced_works ?? [];
    onProgress?.(`OpenAlex: seed có ${refs.length} tài liệu tham khảo, đang lấy chi tiết…`);
    const works = await openAlexByIds(refs, keys.openalex, signal);
    return { candidates: works.map((w) => oaToRow(w, base)), totalReported: refs.length, via: DATABASES.openalex };
  }
  const { works, total } = await openAlexCitedBy(work.id, keys.openalex, max, signal);
  onProgress?.(`OpenAlex: ${total} bài trích dẫn seed`);
  return { candidates: works.map((w) => oaToRow(w, base)), totalReported: total, via: DATABASES.openalex };
}
