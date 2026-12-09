import { Fragment, useEffect, useMemo, useState } from "react";
import { bibToRows } from "../core/bibtex";
import { checkImport, CsvImportResult, importCsv, importXlsx } from "../core/importCsv";
import { pageToRows, parseTotal } from "../core/pageRows";
import { describeBlocks, dropLastBlock, shortStringGroups, shortStrings, ShortGroup, toArxiv, toBoolean, toSemanticScholar } from "../core/query";
import { DATABASES, DatabaseKey, RecordRow, todayIso } from "../core/schema";
import { PageReadResult, readAcmPage, readScholarPage } from "../readers/pageReaders";
import { searchArxiv } from "../sources/arxiv";
import { searchIeee } from "../sources/ieee";
import { OAField, searchOpenAlex } from "../sources/openalex";
import { searchSemanticScholar } from "../sources/semanticScholar";
import { HarvestResult } from "../sources/types";
import { ConfirmButton } from "./ConfirmButton";
import { DATASET_TERM } from "../core/rq";
import { useApp } from "./context";
import { countRunRecords, newId } from "./store";

function translate(db: DatabaseKey, s: string): string {
  try {
    if (db === "s2") return toSemanticScholar(s);
    if (db === "arxiv") return toArxiv(s);
    if (db === "scholar") return shortStrings(s)[0] ?? "";
    return toBoolean(s);
  } catch {
    return s;
  }
}

const GUIDE: Record<DatabaseKey, string> = {
  openalex: "Gọi API OpenAlex với nguyên search string (Boolean). Muốn đối chiếu số kết quả thì dán cùng chuỗi vào ô tìm trên openalex.org.",
  s2: "Gọi API /paper/search/bulk. Có thể chạy nhiều chuỗi (mỗi dòng một lượt); công cụ ghi số kết quả từng lượt. Semantic Scholar là nguồn bổ sung (ô riêng cạnh n1–n4 trong PRISMA nhóm), cũng dùng cho snowballing.",
  ieee: "Cách chuẩn: IEEE Xplore → Advanced Search → Command Search, dán chuỗi, lọc năm, Export → CSV (tối đa 2.000/lần) rồi bấm Nhập file. Có API key thì bấm Chạy API.",
  acm: "ACM DL không có API. Tìm trên dl.acm.org (Advanced Search, dán chuỗi), mỗi trang chọn tất cả → Export Citations → BibTeX, rồi Nhập file (chọn nhiều file một lúc). Có thể bấm Đọc trang đang xem để lấy nhanh, nhưng file BibTeX đầy đủ hơn.",
  scholar: "Google Scholar cấm truy vấn tự động. Dán từng chuỗi rút gọn dưới đây vào scholar.google.com, rồi ở mỗi trang kết quả bấm Đọc trang đang xem (tự bạn chuyển trang). Hoặc lưu vào My library → Export BibTeX rồi Nhập file. Scholar là ô n4 trong PRISMA nhóm.",
  arxiv: "Gọi API arXiv (all:), công cụ tự nghỉ 3 giây giữa các trang. venue = arXiv preprint, DOI dạng 10.48550/arxiv.<id>."
};

export function CollectTab() {
  const { settings, setSettings, session, setSession, busy, run, addRun, updateRun, removeRun, clearSession } = useApp();
  const db = settings.database;
  const dbName = DATABASES[db];
  const [sent, setSent] = useState(() => translate(db, settings.searchString));
  const [oaField, setOaField] = useState<OAField>("title_and_abstract");
  const [countOnly, setCountOnly] = useState(false);
  const [webTotal, setWebTotal] = useState("");
  const [webFilters, setWebFilters] = useState("");
  const lastRun = [...session.runs].reverse().find((r) => r.database === dbName && !r.error);
  const lastTotal = lastRun ? lastRun.reportedTotal : null;

  useEffect(() => {
    setSent(translate(db, settings.searchString));
  }, [db, settings.searchString]);

  const groups = useMemo<ShortGroup[]>(() => {
    try {
      return shortStringGroups(settings.searchString);
    } catch {
      return [];
    }
  }, [settings.searchString]);
  const allShorts = groups.flatMap((g) => g.strings);

  const ctx = (signal: AbortSignal, progress: (m: string) => void) => ({ signal, onProgress: progress, maxRecords: settings.maxRecords, retrievedDate: todayIso() });

  const OA_FIELD_LABEL: Record<OAField, string> = { title_and_abstract: "tiêu đề + abstract", title: "chỉ tiêu đề", fulltext: "tiêu đề + abstract + full text" };
  function apiFilters(): string {
    const y = settings.fromYear ? `năm ≥ ${settings.fromYear}` : "không lọc năm";
    if (db === "openalex") return `trường: ${OA_FIELD_LABEL[oaField]}; ${y}`;
    if (db === "s2") return `/paper/search/bulk (tiêu đề + abstract); ${y}`;
    if (db === "ieee") return `API querytext (mọi trường); ${settings.fromYear ? `start_year = ${settings.fromYear}` : "không lọc năm"}`;
    if (db === "arxiv") return "all: (mọi trường); API không lọc năm, IC-Y áp ở vòng 1";
    return "";
  }

  function record(res: HarvestResult, method: string) {
    addRun(
      {
        database: dbName,
        method,
        queryOriginal: settings.searchString,
        querySent: res.querySent,
        reportedTotal: res.reportedTotal,
        fetched: res.rows.length,
        note: res.note,
        filters: apiFilters()
      },
      res.rows,
      countOnly
    );
    return `${dbName}: nguồn báo ${res.reportedTotal ?? "?"} kết quả, lấy về ${res.rows.length}${countOnly ? " (chỉ đếm, không thêm)" : ", đã thêm vào bảng"}.`;
  }

  function recordError(method: string, querySent: string, e: unknown) {
    if ((e as Error).name === "AbortError") return;
    setSession((s) => ({
      ...s,
      runs: [
        ...s.runs,
        {
          id: newId(),
          database: dbName,
          method,
          queryOriginal: settings.searchString,
          querySent,
          date: todayIso(),
          reportedTotal: null,
          fetched: 0,
          added: 0,
          note: "",
          error: (e as Error).message,
          blocks: describeBlocks(querySent, settings.searchString).label,
          filters: apiFilters()
        }
      ]
    }));
  }

  const runApi = () =>
    run(async (signal, progress) => {
      const c = ctx(signal, progress);
      const method = "API";
      try {
        if (db === "openalex") return record(await searchOpenAlex(sent, { field: oaField, fromYear: settings.fromYear, apiKey: settings.keys.openalex }, c), "API");
        if (db === "ieee") return record(await searchIeee(sent, { apiKey: settings.keys.ieee, fromYear: settings.fromYear }, c), "API");
        if (db === "arxiv") return record(await searchArxiv(sent, c), "API");
        if (db === "s2") {
          const lines = sent.split("\n").map((l) => l.trim()).filter(Boolean);
          const msgs: string[] = [];
          for (const [i, line] of lines.entries()) {
            progress(`Lượt ${i + 1}/${lines.length}: ${line.slice(0, 60)}`);
            try {
              msgs.push(record(await searchSemanticScholar(line, { fromYear: settings.fromYear, apiKey: settings.keys.s2 }, c), `API lượt ${i + 1}`));
            } catch (e) {
              recordError(`API lượt ${i + 1}`, line, e);
              throw e;
            }
          }
          return msgs.join(" ");
        }
      } catch (e) {
        if (db !== "s2") recordError(method, sent, e);
        throw e;
      }
    });

  const readPage = () =>
    run(async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id || !tab.url) throw new Error("Không thấy tab đang mở.");
      const tabUrl = new URL(tab.url);
      const host = tabUrl.hostname;
      if (/(^|\.)google\./.test(host) && tabUrl.pathname.startsWith("/sorry")) {
        throw new Error("Google Scholar đang yêu cầu xác minh captcha (do tìm quá nhiều trong thời gian ngắn). Hãy tự xác minh trên trang, đợi vài phút rồi bấm đọc lại. Công cụ không vượt captcha.");
      }
      const isScholar = /(^|\.)scholar\.google\./.test(host);
      const isAcm = host === "dl.acm.org";
      if (!isScholar && !isAcm) throw new Error("Tab đang mở không phải trang kết quả Google Scholar hoặc ACM DL.");
      const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: isScholar ? readScholarPage : readAcmPage });
      const page = res?.result as PageReadResult | undefined;
      if (!page) throw new Error("Không đọc được trang.");
      if (page.blocked) throw new Error("Trang đang yêu cầu xác minh (captcha). Hãy tự xử lý trên trang, đợi một lúc rồi đọc lại. Công cụ không vượt captcha.");
      if (!page.items.length && !page.noResults) {
        throw new Error("Trang có vẻ có kết quả nhưng công cụ không đọc được (có thể trang đã đổi giao diện). Hãy lưu trang (Ctrl+S, Webpage HTML only) gửi người phụ trách công cụ, tạm thời dùng cách Nhập BibTeX.");
      }
      const rows = pageToRows(page, todayIso());
      const total = page.noResults ? 0 : parseTotal(page.totalText);
      const pageDb = isScholar ? DATABASES.scholar : DATABASES.acm;
      setSession((s) => {
        const last = s.runs[s.runs.length - 1];
        const same = last && last.database === pageDb && last.method === "Đọc trang đang xem" && last.querySent === page.query && !countOnly;
        const runId = same ? last.id : newId();
        const runs = same
          ? [...s.runs.slice(0, -1), { ...last, fetched: last.fetched + rows.length, added: last.added + rows.length, reportedTotal: total ?? last.reportedTotal, note: `${last.note}, ${page.start}` }]
          : [
              ...s.runs,
              {
                id: runId,
                blocks: describeBlocks(page.query, settings.searchString).label,
                filters: page.filters,
                database: pageDb,
                method: "Đọc trang đang xem",
                queryOriginal: settings.searchString,
                querySent: page.query,
                date: todayIso(),
                reportedTotal: total,
                fetched: rows.length,
                added: countOnly ? 0 : rows.length,
                note: page.noResults ? "Nguồn báo 0 kết quả." : `Trang bắt đầu từ kết quả thứ: ${page.start}`
              }
            ];
        return { ...s, records: countOnly ? s.records : [...s.records, ...rows.map((r) => ({ ...r, runId }))], runs };
      });
      if (page.noResults) {
        return `${pageDb} báo 0 kết quả cho chuỗi này; đã ghi lượt này vào log (số kết quả = 0). Theo hướng dẫn (< 20 kết quả), hãy dùng các chuỗi nhóm "Bỏ khối O".`;
      }
      return `Đọc được ${rows.length} kết quả trên trang này (nguồn báo khoảng ${total ?? "?"}). Chuyển sang trang kế tiếp rồi bấm đọc tiếp.`;
    });

  const importFiles = (files: FileList | null) => {
    if (!files?.length) return;
    void run(async () => {
      const msgs: string[] = [];
      const warns: string[] = [];
      const total = webTotal ? Number(webTotal.replace(/[.,\s]/g, "")) : null;
      for (const f of Array.from(files)) {
        const base = { database: dbName, source: "search", query: sent, retrieved_date: todayIso() };
        let rows: RecordRow[];
        if (/\.xlsx$/i.test(f.name)) {
          const r: CsvImportResult = importXlsx(new Uint8Array(await f.arrayBuffer()), base);
          rows = r.rows;
          msgs.push(`${f.name}: ${rows.length} bản ghi Excel (${(r.sheets ?? []).map((x) => `${x.name}: ${x.rows}`).join(", ")})${r.missing.length ? `, thiếu cột: ${r.missing.join(", ")}` : ""}`);
        } else {
          const text = await f.text();
          if (/\.(bib|bibtex)$/i.test(f.name) || /^\s*@/.test(text)) {
            rows = bibToRows(text, base);
            msgs.push(`${f.name}: ${rows.length} bản ghi BibTeX`);
          } else {
            const r = importCsv(text, base);
            rows = r.rows;
            msgs.push(`${f.name}: ${rows.length} bản ghi${r.format === "chuan" ? " (file cột chuẩn, giữ nguyên các cột)" : r.missing.length ? ` (thiếu cột: ${r.missing.join(", ")})` : ""}`);
          }
        }
        // Mỗi chuỗi tìm trong file = một lượt trong log (file cũ có thể chứa nhiều chuỗi / nhiều sheet).
        const chk = checkImport(rows, settings.searchString, settings.fromYear, "");
        const one = chk.queries.length === 1;
        for (const q of chk.queries) {
          const part = rows.filter((r) => r.query === q.query);
          addRun(
            {
              database: part[0]?.database || dbName,
              method: `Nhập file (${f.name})`,
              queryOriginal: settings.searchString,
              querySent: q.query,
              date: part.find((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.retrieved_date))?.retrieved_date,
              reportedTotal: one && total !== null && Number.isFinite(total) ? total : null,
              fetched: part.length,
              note: one && total && total !== part.length ? `Lệch: web báo ${total}, file có ${part.length}.` : "",
              blocks: q.blocks,
              filters: webFilters.trim() || "(chưa ghi: điền ô Trường tìm + bộ lọc trước khi nhập)"
            },
            part,
            countOnly
          );
          if (!q.matchesRq) warns.push(`${f.name}: ${q.rows} dòng dùng chuỗi KHÔNG khớp thẻ RQ (${q.blocks}). Nên chạy lại bằng chuỗi của thẻ; nếu vẫn giữ, ghi lý do ở ô dưới lượt.`);
        }
        if (chk.beforeYear) warns.push(`${f.name}: ${chk.beforeYear}/${rows.length} bài trước ${settings.fromYear} (IC-Y). Vẫn giữ trong 01, vòng 1 loại bằng IC-Y; lần sau lọc năm ngay trên trang web.`);
      }
      const text = msgs.join(" · ");
      if (warns.length) throw new Error(`Đã nhập, nhưng cần xem lại. ${text} ⚠ ${warns.join(" ⚠ ")}`);
      return text;
    });
  };

  const hasApi = db === "openalex" || db === "s2" || db === "arxiv" || (db === "ieee" && !!settings.keys.ieee);
  const canRead = db === "scholar" || db === "acm";
  const canImport = db !== "arxiv";

  return (
    <div className="stack">
      <p className="hint">
        Nguồn: <b>{dbName}</b> (đổi ở tab Thiết lập). {GUIDE[db]}
      </p>

      {db === "scholar" ? (
        <div>
          <b>Chuỗi rút gọn cho Google Scholar</b> (mỗi khối một từ khóa, không ngoặc). Bấm <i>mở</i>, rồi ở mỗi trang kết quả bấm <i>Đọc trang đang xem</i>.
          Chuỗi ra 0 kết quả vẫn bấm đọc để ghi lượt đó vào log. Chạy nhóm Đủ các khối trước; dưới 20 kết quả thì chạy thêm nhóm Bỏ khối O (luật của cô) và ghi lý do. Công cụ tự bỏ trùng.
          {groups.map((g) => (
            <div key={g.label}>
              <div className="group-label">{g.label}</div>
              <ol className="shorts">
                {g.strings.map((q) => (
                  <li key={q}>
                    <code>{q}</code>{" "}
                    <button className="link" onClick={() => void navigator.clipboard.writeText(q)}>
                      chép
                    </button>{" "}
                    <a href={`https://scholar.google.com/scholar?q=${encodeURIComponent(q)}&as_ylo=${settings.fromYear}`} target="_blank" rel="noreferrer">
                      mở
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      ) : (
        <label>
          Chuỗi gửi tới {dbName} (đã chuyển cú pháp; sửa được{db === "s2" ? ", mỗi dòng một lượt" : ""}). Chuỗi này được ghi nguyên văn vào log.
          <textarea rows={db === "s2" ? 6 : 4} value={sent} onChange={(e) => setSent(e.target.value)} />
        </label>
      )}

      {db === "s2" && (
        <button
          className="link"
          onClick={() =>
            setSent((cur) => [...new Set([...cur.split("\n"), ...allShorts.map((q) => translate("s2", q))].map((l) => l.trim()).filter(Boolean))].join("\n"))
          }
        >
          + Thêm {allShorts.length} chuỗi rút gọn (đủ các khối + bỏ khối O)
        </button>
      )}
      {db === "openalex" && (
        <label>
          Tìm trong
          <select value={oaField} onChange={(e) => setOaField(e.target.value as OAField)}>
            <option value="title_and_abstract">Tiêu đề + abstract (khuyên dùng)</option>
            <option value="title">Chỉ tiêu đề</option>
            <option value="fulltext">Tiêu đề + abstract + full text</option>
          </select>
        </label>
      )}

      <label className="check">
        <input type="checkbox" checked={countOnly} onChange={(e) => setCountOnly(e.target.checked)} />
        Chỉ đếm, không thêm dòng (dùng để chạy lại kiểm xem có ra cùng số không)
      </label>

      <div className="row wrap">
        {hasApi && (
          <button className="primary" disabled={busy} onClick={() => void runApi()}>
            Chạy API {dbName}
          </button>
        )}
        {canRead && (
          <button className="primary" disabled={busy} onClick={() => void readPage()}>
            Đọc trang đang xem
          </button>
        )}
      </div>

      {canImport && (
        <fieldset>
          <legend>Nhập file xuất từ trang web</legend>
          <label>
            Số kết quả trang web hiển thị (để đối chiếu, không bắt buộc)
            <input value={webTotal} onChange={(e) => setWebTotal(e.target.value)} placeholder="vd: 37" />
          </label>
          <label>
            Trường tìm + bộ lọc đã dùng trên web (ghi vào log)
            <input
              value={webFilters}
              onChange={(e) => setWebFilters(e.target.value)}
              placeholder={db === "acm" ? `vd: Title/Abstract/Keyword; năm ${settings.fromYear}–2026` : db === "ieee" ? `vd: Command Search, All Metadata; năm ${settings.fromYear}–2026` : `vd: năm ≥ ${settings.fromYear}`}
            />
          </label>
          <input type="file" multiple accept=".csv,.bib,.bibtex,.txt,.xlsx" disabled={busy} onChange={(e) => {
            importFiles(e.target.files);
            e.target.value = "";
          }} />
          <p className="hint">
            Nhận CSV của IEEE Xplore / OpenAlex / Scopus, BibTeX của ACM / Google Scholar, file Excel (.xlsx, đọc mọi sheet), hoặc 01_all_records.csv đã xuất trước đó.
            Chuỗi tìm và ngày lấy ghi trong file (cột Search Query / Retrieved At) được giữ nguyên.
          </p>
        </fieldset>
      )}

      {lastTotal !== null && lastTotal > 500 && (
        <p className="warn">
          Hơn 500 kết quả: theo hướng dẫn, thêm <code>AND "{DATASET_TERM}"</code> (tên dataset) vào chuỗi rồi chạy lại. Chuỗi gợi ý:{" "}
          <code>{`${settings.searchString} AND "${DATASET_TERM}"`}</code>{" "}
          <button className="link" onClick={() => setSettings((x) => ({ ...x, searchString: `${x.searchString} AND "${DATASET_TERM}"` }))}>
            dùng chuỗi này
          </button>
        </p>
      )}
      {lastTotal !== null && lastTotal < 20 && db !== "scholar" && lastRun?.querySent !== translate(db, safe(() => dropLastBlock(settings.searchString))) && (
        <p className="warn">
          Dưới 20 kết quả: theo hướng dẫn, bỏ khối O. Chuỗi gợi ý: <code>{safe(() => dropLastBlock(settings.searchString))}</code>{" "}
          <button className="link" onClick={() => setSent(translate(db, safe(() => dropLastBlock(settings.searchString))))}>
            dùng chuỗi này
          </button>
        </p>
      )}

      <h3>Các lượt đã chạy ({session.runs.length})</h3>
      <p className="hint">
        Mỗi lượt là một dòng trong search-log. Ô dưới mỗi lượt: ghi <b>lý do chỉnh chuỗi</b> (vd "&lt; 20 kết quả → bỏ khối O"). Nút × xóa lượt cùng các bản ghi của
        lượt đó (bấm 2 lần).
      </p>
      <table className="runs">
        <thead>
          <tr>
            <th>Nguồn</th>
            <th>Cách</th>
            <th>Khối</th>
            <th>Báo</th>
            <th>Lấy</th>
            <th>Thêm</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {session.runs.map((r) => {
            const blocks = r.blocks ?? (r.querySent ? describeBlocks(r.querySent, settings.searchString).label : "—");
            const n = countRunRecords(session, r.id);
            return (
              <Fragment key={r.id}>
                <tr className={r.error ? "error-row" : /KHÔNG/.test(blocks) ? "warn-row" : ""}>
                  <td>{r.database}</td>
                  <td title={r.method}>{r.method.slice(0, 28)}</td>
                  <td title={blocks}>{blocks.replace(/\s*[,(].*$/, "")}</td>
                  <td>{r.reportedTotal ?? "—"}</td>
                  <td>{r.fetched}</td>
                  <td>{r.error ? "lỗi" : r.added}</td>
                  <td>
                    <ConfirmButton
                      className="link"
                      confirmText="xóa?"
                      disabled={busy}
                      title={`Xóa lượt này${n ? ` và ${n} bản ghi của lượt` : ""}`}
                      onConfirm={() => removeRun(r.id)}
                    >
                      ×
                    </ConfirmButton>
                  </td>
                </tr>
                <tr className="sub">
                  <td colSpan={7}>
                    <code title={r.querySent}>{r.querySent || "(không có chuỗi)"}</code>
                    <div className="hint">
                      {blocks}
                      {r.filters ? ` · ${r.filters}` : ""}
                    </div>
                    <input className="reason" value={r.reason ?? ""} placeholder="Lý do chỉnh / ghi chú (ghi vào log)" onChange={(e) => updateRun(r.id, { reason: e.target.value })} />
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {session.records.some((r) => !r.runId) && (
        <p className="hint">
          Có {session.records.filter((r) => !r.runId).length} bản ghi không gắn với lượt nào (phiên cũ trước v0.2.0, thêm theo DOI hoặc snowballing): xóa bằng × ở tab Làm sạch hoặc Xóa phiên.
        </p>
      )}
      <ConfirmButton disabled={busy || (!session.runs.length && !session.records.length)} onConfirm={clearSession} confirmText="Bấm lần nữa để xóa toàn bộ phiên">
        Xóa phiên làm việc (mọi lượt + bản ghi + snowballing)
      </ConfirmButton>
    </div>
  );
}

function safe(fn: () => string): string {
  try {
    return fn();
  } catch {
    return "";
  }
}
