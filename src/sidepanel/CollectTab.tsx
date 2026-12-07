import { useEffect, useMemo, useState } from "react";
import { bibToRows } from "../core/bibtex";
import { importCsv } from "../core/importCsv";
import { pageToRows, parseTotal } from "../core/pageRows";
import { dropLastBlock, shortStringGroups, shortStrings, ShortGroup, toArxiv, toBoolean, toSemanticScholar } from "../core/query";
import { DATABASES, DatabaseKey, RecordRow, todayIso } from "../core/schema";
import { PageReadResult, readAcmPage, readScholarPage } from "../readers/pageReaders";
import { searchArxiv } from "../sources/arxiv";
import { searchIeee } from "../sources/ieee";
import { OAField, searchOpenAlex } from "../sources/openalex";
import { searchSemanticScholar } from "../sources/semanticScholar";
import { HarvestResult } from "../sources/types";
import { useApp } from "./context";
import { newId } from "./store";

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
  s2: "Gọi API /paper/search/bulk. Có thể chạy nhiều chuỗi (mỗi dòng một lượt); công cụ ghi số kết quả từng lượt. Semantic Scholar không tính vào PRISMA, dùng để tìm seed và snowballing.",
  ieee: "Cách chuẩn: IEEE Xplore → Advanced Search → Command Search, dán chuỗi, lọc năm, Export → CSV (tối đa 2.000/lần) rồi bấm Nhập file. Có API key thì bấm Chạy API.",
  acm: "ACM DL không có API. Tìm trên dl.acm.org (Advanced Search, dán chuỗi), mỗi trang chọn tất cả → Export Citations → BibTeX, rồi Nhập file (chọn nhiều file một lúc). Có thể bấm Đọc trang đang xem để lấy nhanh, nhưng file BibTeX đầy đủ hơn.",
  scholar: "Google Scholar cấm truy vấn tự động. Dán từng chuỗi rút gọn dưới đây vào scholar.google.com, rồi ở mỗi trang kết quả bấm Đọc trang đang xem (tự bạn chuyển trang). Hoặc lưu vào My library → Export BibTeX rồi Nhập file. Scholar không tính vào PRISMA.",
  arxiv: "Gọi API arXiv (all:), công cụ tự nghỉ 3 giây giữa các trang. venue = arXiv preprint, DOI dạng 10.48550/arxiv.<id>."
};

export function CollectTab() {
  const { settings, session, setSession, busy, run, addRun, setMessage } = useApp();
  const db = settings.database;
  const dbName = DATABASES[db];
  const [sent, setSent] = useState(() => translate(db, settings.searchString));
  const [oaField, setOaField] = useState<OAField>("title_and_abstract");
  const [countOnly, setCountOnly] = useState(false);
  const [webTotal, setWebTotal] = useState("");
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

  function record(res: HarvestResult, method: string) {
    addRun(
      { database: dbName, method, queryOriginal: settings.searchString, querySent: res.querySent, reportedTotal: res.reportedTotal, fetched: res.rows.length, note: res.note },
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
        { id: newId(), database: dbName, method, queryOriginal: settings.searchString, querySent, date: todayIso(), reportedTotal: null, fetched: 0, added: 0, note: "", error: (e as Error).message }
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
        const runs = same
          ? [...s.runs.slice(0, -1), { ...last, fetched: last.fetched + rows.length, added: last.added + rows.length, reportedTotal: total ?? last.reportedTotal, note: `${last.note}, ${page.start}` }]
          : [
              ...s.runs,
              {
                id: newId(),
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
        return { ...s, records: countOnly ? s.records : [...s.records, ...rows], runs };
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
      let all: RecordRow[] = [];
      for (const f of Array.from(files)) {
        const text = await f.text();
        const base = { database: dbName, source: "search", query: sent, retrieved_date: todayIso() };
        let rows: RecordRow[];
        if (/\.(bib|bibtex)$/i.test(f.name) || /^\s*@/.test(text)) {
          rows = bibToRows(text, base);
          msgs.push(`${f.name}: ${rows.length} bản ghi BibTeX`);
        } else {
          const r = importCsv(text, base);
          rows = r.rows;
          msgs.push(`${f.name}: ${rows.length} bản ghi${r.format === "chuan" ? " (file cột chuẩn, giữ nguyên các cột)" : r.missing.length ? ` (thiếu cột: ${r.missing.join(", ")})` : ""}`);
        }
        all = all.concat(rows);
      }
      const total = webTotal ? Number(webTotal.replace(/[.,\s]/g, "")) : null;
      setMessage(null);
      addRun(
        {
          database: dbName,
          method: `Nhập file (${Array.from(files)
            .map((f) => f.name)
            .join(", ")})`,
          queryOriginal: settings.searchString,
          querySent: sent,
          reportedTotal: Number.isFinite(total) ? total : null,
          fetched: all.length,
          note: total && total !== all.length ? `Lệch: web báo ${total}, file có ${all.length}.` : ""
        },
        all,
        countOnly
      );
      return msgs.join(" · ");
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
          Chuỗi ra 0 kết quả vẫn bấm đọc để ghi lượt đó vào log. Scholar không tính vào PRISMA nên cứ chạy cả hai nhóm, công cụ tự bỏ trùng.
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
          <input type="file" multiple accept=".csv,.bib,.bibtex,.txt" disabled={busy} onChange={(e) => {
            importFiles(e.target.files);
            e.target.value = "";
          }} />
          <p className="hint">Nhận CSV của IEEE Xplore / OpenAlex / Scopus, BibTeX của ACM / Google Scholar, hoặc 01_all_records.csv đã xuất trước đó.</p>
        </fieldset>
      )}

      {lastTotal !== null && lastTotal > 500 && (
        <p className="warn">
          Hơn 500 kết quả: theo hướng dẫn, thêm <code>AND "AIDev"</code> (tên dataset) vào chuỗi rồi chạy lại.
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
      <table className="runs">
        <thead>
          <tr>
            <th>Nguồn</th>
            <th>Cách</th>
            <th>Báo</th>
            <th>Lấy</th>
            <th>Thêm</th>
          </tr>
        </thead>
        <tbody>
          {session.runs.map((r) => (
            <tr key={r.id} title={r.querySent} className={r.error ? "error-row" : ""}>
              <td>{r.database}</td>
              <td>{r.method.slice(0, 40)}</td>
              <td>{r.reportedTotal ?? "—"}</td>
              <td>{r.fetched}</td>
              <td>{r.error ? "lỗi" : r.added}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
