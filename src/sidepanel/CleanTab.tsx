import { useMemo, useState } from "react";
import { dedupe, emptyStats, sampleRows } from "../core/dedup";
import { findDoi } from "../core/normalize";
import { RecordRow, todayIso } from "../core/schema";
import { enrichAbstracts, findDoisByTitle } from "../sources/enrich";
import { oaToRow, openAlexByDois } from "../sources/openalex";
import { RQ_CODE, RQ_SEED_DOIS } from "../core/rq";
import { useApp } from "./context";

export function CleanTab() {
  const { settings, session, setSession, busy, run, addRun } = useApp();
  const d = useMemo(() => dedupe(session.records), [session.records]);
  const st = emptyStats(d.rows);
  const [sample, setSample] = useState<RecordRow[]>([]);
  const [doiList, setDoiList] = useState("");
  const [filter, setFilter] = useState("");
  const keys = { openalex: settings.keys.openalex, s2: settings.keys.s2 };

  /** Áp kết quả bổ sung (theo DOI / tiêu đề) lên mọi bản ghi gốc tương ứng. */
  function applyFixes(fixed: RecordRow[], original: RecordRow[]) {
    setSession((s) => {
      const byTitle = new Map(fixed.map((f, i) => [original[i].title + "|" + original[i].doi, f]));
      return {
        ...s,
        records: s.records.map((r) => {
          const f = byTitle.get(r.title + "|" + r.doi);
          if (!f) return r;
          const out = { ...r };
          for (const k of Object.keys(out) as (keyof RecordRow)[]) {
            if (k === "database" || k === "source" || k === "query" || k === "seed" || k === "retrieved_date" || k === "record_id") continue;
            if (!out[k] && f[k]) out[k] = f[k];
          }
          if (!r.doi && f.doi) {
            out.doi = f.doi;
            if (/scholar\.google/.test(r.url)) out.url = f.url;
          }
          return out;
        })
      };
    });
  }

  const doEnrich = () =>
    run(async (signal, progress) => {
      const res = await enrichAbstracts(d.rows, keys, signal, progress);
      applyFixes(res.rows, d.rows);
      setSession((s) => ({ ...s, enriched: s.enriched + res.filled }));
      return `Đã bổ sung abstract cho ${res.filled} bản ghi.${res.errors.length ? ` Lỗi: ${res.errors.join("; ")}` : ""}`;
    });

  const doFindDoi = () =>
    run(async (signal, progress) => {
      const res = await findDoisByTitle(d.rows, keys, signal, progress);
      applyFixes(res.rows, d.rows);
      return `Tìm được DOI cho ${res.found}/${d.rows.filter((r) => !r.doi).length} bản ghi (chỉ nhận khi tiêu đề trùng khớp hoàn toàn).${res.errors.length ? ` Lỗi ${res.errors.length} bản ghi.` : ""}`;
    });

  const addByDoi = () =>
    run(async (signal) => {
      const dois = [...new Set(doiList.split(/[\s,;]+/).map(findDoi).filter(Boolean))];
      if (!dois.length) throw new Error("Không đọc được DOI nào. Dán mỗi DOI / link DOI một dòng.");
      const map = await openAlexByDois(dois, keys.openalex, signal);
      const rows = dois.flatMap((doi) => {
        const w = map.get(doi);
        return w ? [oaToRow(w, { database: "Thẻ RQ", source: "search", query: "Bài cô cung cấp trên thẻ RQ", retrieved_date: todayIso() })] : [];
      });
      const missing = dois.filter((x) => !map.has(x));
      addRun(
        {
          database: "Thẻ RQ",
          method: "Thêm theo DOI (bài trên thẻ RQ)",
          queryOriginal: settings.searchString,
          querySent: "",
          blocks: "—",
          filters: "—",
          reportedTotal: null,
          fetched: rows.length,
          note: `${dois.length} DOI, lấy metadata qua OpenAlex.`
        },
        rows
      );
      setDoiList(missing.join("\n"));
      return `Đã thêm ${rows.length} bài.${missing.length ? ` ${missing.length} DOI không có trên OpenAlex (còn lại trong ô, thêm tay bằng file CSV).` : ""}`;
    });

  /** Xóa dòng khỏi bảng: xóa mọi bản gốc đã gộp vào dòng này (mọi bản trùng). */
  const removeRow = (idx: number) => {
    const drop = new Set(d.groups[idx] ?? []);
    setSession((s) => (s.records === session.records ? { ...s, records: s.records.filter((_, i) => !drop.has(i)) } : s));
  };

  const shown = d.rows.map((r, idx) => ({ r, idx })).filter(({ r }) => !filter || (r.title + " " + r.doi + " " + r.database).toLowerCase().includes(filter.toLowerCase()));
  const pct = (n: number) => (st.total ? Math.round((100 * n) / st.total) : 0);

  return (
    <div className="stack">
      <div className="stats">
        <div>
          <b>{d.before}</b> bản ghi lấy về → <b>{d.after}</b> sau bỏ trùng
          <br />
          <span className="hint">
            trùng DOI {d.byDoi}, trùng tên + tác giả + năm {d.byTitle}
          </span>
        </div>
        <div>
          Trống: doi <b>{st.doi}</b> ({pct(st.doi)}%) · abstract <b>{st.abstract}</b> ({pct(st.abstract)}%) · year <b>{st.year}</b>
        </div>
      </div>
      {st.total > 0 && st.abstract * 2 > st.total && <p className="warn">Abstract trống quá nửa: bấm Bổ sung abstract theo DOI.</p>}

      <div className="row wrap">
        <button disabled={busy || !st.abstract} onClick={() => void doEnrich()}>
          Bổ sung abstract theo DOI
        </button>
        <button disabled={busy || !st.doi} onClick={() => void doFindDoi()}>
          Tìm DOI theo tiêu đề ({st.doi})
        </button>
        <button disabled={!d.rows.length} onClick={() => setSample(sampleRows(d.rows, 5))}>
          Chọn ngẫu nhiên 5 bản ghi để đối chiếu
        </button>
      </div>

      {sample.length > 0 && (
        <ol className="sample">
          {sample.map((r) => (
            <li key={r.title + r.doi}>
              <a href={r.url || `https://doi.org/${r.doi}`} target="_blank" rel="noreferrer">
                {r.title}
              </a>{" "}
              <span className="hint">
                ({r.year} · {r.venue || "?"} · {r.doi || "không DOI"})
              </span>
            </li>
          ))}
        </ol>
      )}

      <fieldset>
        <legend>Thêm bài theo DOI (vd: 20 bài trên thẻ RQ)</legend>
        <textarea rows={4} value={doiList} onChange={(e) => setDoiList(e.target.value)} placeholder={RQ_SEED_DOIS.slice(0, 2).join("\n")} />
        <div className="row">
          <button className="link" disabled={busy} onClick={() => setDoiList(RQ_SEED_DOIS.join("\n"))}>
            Nạp {RQ_SEED_DOIS.length} DOI bài nền của thẻ {RQ_CODE}
          </button>
          <button disabled={busy || !doiList.trim()} onClick={() => void addByDoi()}>
            Thêm vào bảng
          </button>
        </div>
        <p className="hint">Các bài này là record ứng viên (database = "Thẻ RQ"), vẫn phải qua screening như bài khác.</p>
      </fieldset>

      <h3>Bản ghi sau bỏ trùng ({d.after})</h3>
      <input placeholder="Lọc theo tiêu đề / DOI / nguồn" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <table className="records">
        <tbody>
          {shown.slice(0, 300).map(({ r, idx }) => (
            <tr key={idx + r.title}>
              <td>
                <a href={r.url || "#"} target="_blank" rel="noreferrer">
                  {r.title}
                </a>
                <div className="hint">
                  {r.year || "?"} · {r.database} · {r.source}
                  {r.doi ? "" : " · không DOI"}
                  {r.abstract ? "" : " · không abstract"}
                </div>
              </td>
              <td>
                <button className="link" title={`Xóa khỏi bảng (${d.groups[idx]?.length ?? 1} bản gốc)`} onClick={() => removeRow(idx)}>
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length > 300 && <p className="hint">Chỉ hiện 300 dòng đầu; file xuất có đủ.</p>}
    </div>
  );
}
