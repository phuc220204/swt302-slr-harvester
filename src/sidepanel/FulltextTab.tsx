import { useState } from "react";
import { parseCsv } from "../core/csv";
import { fulltextLogLine, needsFulltext, ScreenedRow } from "../core/fulltext";
import { todayIso } from "../core/schema";
import { findOpenAccess, FulltextResult } from "../sources/fulltext";
import { useApp } from "./context";

/** Các cách thủ công còn lại của RBL-1 Bước 5 (ghi vào log khi đã thử mà vẫn không có PDF). */
const MANUAL = ["Unpaywall extension trên trang nhà xuất bản", "Google Scholar All versions / Semantic Scholar / CORE", "xin tác giả (ResearchGate / email)"];

export function FulltextTab() {
  const { settings, busy, run, setMessage } = useApp();
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ScreenedRow[]>([]);
  const [results, setResults] = useState<FulltextResult[]>([]);

  const load = (list: FileList | null) => {
    const f = list?.[0];
    if (!f) return;
    void run(async () => {
      const { header, rows: all } = parseCsv(await f.text());
      if (!header.includes("v1_decision")) throw new Error(`${f.name} không có cột v1_decision. Nạp file 02_after_screening_v1.csv đã điền vòng 1.`);
      const picked = all.filter(needsFulltext);
      setFileName(f.name);
      setRows(picked);
      setResults([]);
      return `${f.name}: ${all.length} dòng, ${picked.length} dòng INCLUDE/Unsure cần full-text.`;
    });
  };

  const search = () =>
    run(async (signal, progress) => {
      const res = await findOpenAccess(rows, { openalexKey: settings.keys.openalex, unpaywallEmail: settings.unpaywallEmail }, signal, progress);
      setResults(res);
      const found = res.filter((r) => r.links.length).length;
      return `Có bản mở cho ${found}/${res.length} bài.${settings.unpaywallEmail ? "" : " Chưa điền email Unpaywall ở tab Thiết lập nên mới tra OpenAlex và arXiv."}`;
    });

  const missing = results.filter((r) => !r.links.length);
  const copyLog = async () => {
    const date = todayIso();
    const text = missing.map((r) => fulltextLogLine(r.doi || r.row.title, [...r.tried, ...MANUAL], date)).join("\n");
    await navigator.clipboard.writeText(text);
    setMessage({ kind: "ok", text: `Đã chép ${missing.length} dòng. Chỉ dán vào search-log.md sau khi đã thật sự thử các cách thủ công.` });
  };

  return (
    <div className="stack">
      <p className="hint">
        Bước 5: nạp <code>02_after_screening_v1.csv</code> đã điền vòng 1. Công cụ chỉ xét dòng INCLUDE / Unsure và tìm bản mở hợp pháp qua OpenAlex, Unpaywall và arXiv.
        Tải PDF về <code>&lt;ten&gt;/SLR/papers/</code> với tên gợi ý. Không dùng trang lậu.
      </p>
      <input type="file" accept=".csv" disabled={busy} onChange={(e) => {
          load(e.target.files);
          e.target.value = "";
        }}
      />
      {rows.length > 0 && (
        <button disabled={busy} onClick={() => void search()}>
          Tìm bản mở cho {rows.length} bài ({fileName})
        </button>
      )}

      {results.length > 0 && (
        <table className="records">
          <tbody>
            {results.map((r, i) => (
              <tr key={i} className={r.links.length ? "" : "warn-row"}>
                <td>
                  <div>{r.row.title}</div>
                  <div className="hint">
                    {r.row.record_id} · {r.doi || "không DOI"} · tên file: <code>{r.fileName}</code>{" "}
                    <button className="link" onClick={() => void navigator.clipboard.writeText(r.fileName)}>
                      chép
                    </button>
                  </div>
                  {r.links.map((l) => (
                    <div key={l.url}>
                      <a href={l.url} target="_blank" rel="noreferrer">
                        {l.pdf ? "PDF" : "Trang bản mở"} ({l.via})
                      </a>
                    </div>
                  ))}
                  {!r.links.length && <div className="hint">Chưa có bản mở: thử thủ công (bản mở khác, xin tác giả) trước khi tính EC-A.</div>}
                  {r.errors.map((e) => (
                    <div key={e} className="err">
                      {e}
                    </div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {missing.length > 0 && (
        <fieldset>
          <legend>Bài chưa lấy được full-text ({missing.length})</legend>
          <p className="hint">
            Sau khi đã thử đủ 4 cách của RBL-1 và hết ngày 4 vẫn không có PDF, ghi mỗi bài một dòng <code>DOI | các cách đã thử | ngày</code> vào search-log.md rồi mới
            gán EC-A. Không gán EC-A chỉ vì "nhà xuất bản bắt đăng nhập".
          </p>
          <button className="link" onClick={() => void copyLog()}>
            Chép dòng log cho các bài này
          </button>
        </fieldset>
      )}
    </div>
  );
}
