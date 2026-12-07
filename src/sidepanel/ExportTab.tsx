import { useMemo, useState } from "react";
import { assignRecordIds, toCsv } from "../core/csv";
import { dedupe, emptyStats } from "../core/dedup";
import { buildSearchLog } from "../core/searchLog";
import { DATABASES, todayIso } from "../core/schema";
import { useApp } from "./context";
import { downloadText, EMPTY_SESSION } from "./store";

export function ExportTab() {
  const { settings, session, setSession } = useApp();
  const d = useMemo(() => dedupe(session.records), [session.records]);
  const rows = useMemo(() => assignRecordIds(d.rows), [d.rows]);
  const [copied, setCopied] = useState(false);

  const log = buildSearchLog({
    person: settings.person,
    database: DATABASES[settings.database],
    originalString: settings.searchString,
    runs: session.runs,
    dedup: d,
    empty: emptyStats(d.rows),
    enrichedAbstracts: session.enriched,
    snowball: session.snowball,
    generatedAt: todayIso()
  });

  const clearAll = () => {
    if (confirm("Xóa toàn bộ bản ghi, các lượt và bảng snowballing của phiên này? (Thiết lập và API key được giữ lại.) Nên tải CSV về trước.")) {
      setSession(() => EMPTY_SESSION);
    }
  };

  return (
    <div className="stack">
      <p>
        <b>{rows.length}</b> bản ghi sau bỏ trùng (từ {d.before} bản ghi lấy về), {session.runs.length} lượt, {session.snowball.length} dòng snowballing.
      </p>
      <div className="row wrap">
        <button className="primary" disabled={!rows.length} onClick={() => downloadText("01_all_records.csv", toCsv(rows), "text/csv;charset=utf-8")}>
          Tải 01_all_records.csv
        </button>
        <button onClick={() => downloadText("search-log-phan-moi.md", log, "text/markdown;charset=utf-8")}>Tải đoạn search-log (.md)</button>
        <button
          onClick={() =>
            void navigator.clipboard.writeText(log).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
          }
        >
          {copied ? "Đã chép" : "Chép đoạn search-log"}
        </button>
      </div>
      <p className="hint">
        CSV: UTF-8 có BOM, đủ 13 cột chuẩn theo đúng thứ tự (record_id … seed), mở bằng Excel không lỗi tiếng Việt. Chép file vào <code>&lt;ten&gt;/SLR/01_all_records.csv</code>,
        dán đoạn log vào <code>&lt;ten&gt;/SLR/search-log.md</code>, rồi commit.
      </p>
      <h3>Xem trước search-log</h3>
      <pre className="preview">{log}</pre>
      <button className="danger" onClick={clearAll}>
        Xóa phiên làm việc
      </button>
    </div>
  );
}
