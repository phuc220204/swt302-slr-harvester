import { normalizeTitle } from "../core/normalize";
import { RecordRow } from "../core/schema";
import { sleep } from "./http";
import { oaToRow, openAlexByDois, openAlexByTitle } from "./openalex";
import { s2Batch, s2ToRow } from "./semanticScholar";

export interface Keys {
  openalex?: string;
  s2?: string;
}

function fillEmpty(target: RecordRow, from: RecordRow, cols: (keyof RecordRow)[]): boolean {
  let changed = false;
  for (const c of cols) {
    if (!target[c] && from[c]) {
      target[c] = from[c];
      changed = true;
    }
  }
  return changed;
}

/**
 * Bổ sung abstract (và năm/venue/tác giả nếu trống) theo DOI: OpenAlex trước, Semantic Scholar sau.
 * Trả về số bản ghi đã có thêm abstract.
 */
export async function enrichAbstracts(rows: RecordRow[], keys: Keys, signal?: AbortSignal, onProgress?: (m: string) => void): Promise<{ rows: RecordRow[]; filled: number; errors: string[] }> {
  const out = rows.map((r) => ({ ...r }));
  const errors: string[] = [];
  const need = () => out.filter((r) => r.doi && !r.abstract);
  const before = need().length;
  const cols: (keyof RecordRow)[] = ["abstract", "year", "venue", "authors"];
  if (before) {
    onProgress?.(`OpenAlex: tra ${before} DOI…`);
    try {
      const map = await openAlexByDois(need().map((r) => r.doi), keys.openalex, signal);
      for (const r of need()) {
        const w = map.get(r.doi);
        if (w) fillEmpty(r, oaToRow(w, {}), cols);
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      errors.push(`OpenAlex: ${(e as Error).message}`);
    }
  }
  const rest = need();
  if (rest.length) {
    onProgress?.(`Semantic Scholar: tra ${rest.length} DOI còn thiếu abstract…`);
    try {
      const papers = await s2Batch(rest.map((r) => `DOI:${r.doi}`), keys.s2, signal);
      papers.forEach((p, i) => {
        if (p) fillEmpty(rest[i], s2ToRow(p, {}), cols);
      });
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      errors.push(`Semantic Scholar: ${(e as Error).message}`);
    }
  }
  return { rows: out, filled: before - need().length, errors };
}

/**
 * Bản ghi chưa có DOI (thường từ Google Scholar): tìm theo tiêu đề trên OpenAlex,
 * chỉ nhận khi tiêu đề chuẩn hóa trùng khớp hoàn toàn (và năm lệch ≤ 1 nếu có năm).
 */
export async function findDoisByTitle(rows: RecordRow[], keys: Keys, signal?: AbortSignal, onProgress?: (m: string) => void): Promise<{ rows: RecordRow[]; found: number; errors: string[] }> {
  const out = rows.map((r) => ({ ...r }));
  const targets = out.filter((r) => !r.doi && r.title);
  let found = 0;
  const errors: string[] = [];
  for (let i = 0; i < targets.length; i++) {
    const r = targets[i];
    onProgress?.(`Tìm DOI theo tiêu đề ${i + 1}/${targets.length}`);
    try {
      const works = await openAlexByTitle(r.title, keys.openalex, signal);
      const t = normalizeTitle(r.title);
      const match = works.find((w) => {
        if (normalizeTitle(w.display_name) !== t) return false;
        return !r.year || !w.publication_year || Math.abs(Number(r.year) - w.publication_year) <= 1;
      });
      if (match) {
        const m = oaToRow(match, {});
        if (m.doi) {
          r.doi = m.doi;
          fillEmpty(r, m, ["abstract", "year", "venue", "authors"]);
          if (!r.url || /scholar\.google/.test(r.url)) r.url = m.url;
          found++;
        }
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      errors.push(`${r.title.slice(0, 60)}: ${(e as Error).message}`);
    }
    await sleep(120, signal);
  }
  return { rows: out, found, errors };
}
