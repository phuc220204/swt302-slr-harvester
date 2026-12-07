import { useMemo, useState } from "react";
import { toCsv } from "../core/csv";
import { emptyStats } from "../core/dedup";
import { build01, build02Skeleton, V1_COLUMNS } from "../core/export";
import { buildSearchLog } from "../core/searchLog";
import { DATABASES, todayIso } from "../core/schema";
import { ConfirmButton } from "./ConfirmButton";
import { useApp } from "./context";
import { downloadText } from "./store";

export function ExportTab() {
  const { settings, session, busy, clearSession } = useApp();
  const ex = useMemo(() => build01(session.records), [session.records]);
  const d = ex.dedup;
  const rows = ex.rows;
  const [copied, setCopied] = useState(false);

  const log = buildSearchLog({
    person: settings.person,
    database: DATABASES[settings.database],
    originalString: settings.searchString,
    runs: session.runs,
    dedup: d,
    empty: emptyStats(rows),
    enrichedAbstracts: session.enriched,
    snowball: session.snowball,
    generatedAt: todayIso()
  });

  const firstId = rows[0]?.record_id;
  const lastId = rows[rows.length - 1]?.record_id;

  return (
    <div className="stack">
      <p>
        <b>{rows.length}</b> bản ghi sau bỏ trùng (từ {d.before} bản ghi lấy về), {session.runs.length} lượt, {session.snowball.length} dòng snowballing.
      </p>
      <div className="row wrap">
        <button className="primary" disabled={!rows.length} onClick={() => downloadText("01_all_records.csv", toCsv(rows), "text/csv;charset=utf-8")}>
          Tải 01_all_records.csv
        </button>
        <button disabled={!rows.length} onClick={() => downloadText("02_after_screening_v1.csv", toCsv(build02Skeleton(rows), V1_COLUMNS), "text/csv;charset=utf-8")}>
          Tải khung 02_after_screening_v1.csv
        </button>
      </div>
      <div className="row wrap">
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
      <ul className="hint">
        <li>
          01: UTF-8 có BOM, đủ 13 cột chuẩn đúng thứ tự (record_id … seed), url = https://doi.org/DOI khi có DOI. Chép vào <code>&lt;ten&gt;/SLR/01_all_records.csv</code>.
        </li>
        <li>
          record_id đánh khi gộp, <b>trước</b> bỏ trùng (R001…R{String(d.before).padStart(3, "0")}), nên 01 có thể nhảy số
          {firstId ? ` (${firstId} … ${lastId})` : ""}. Giữ nguyên id này ở 02 và 03.
        </li>
        <li>
          Khung 02 = các dòng 01 + <code>v1_decision</code>, <code>v1_reason</code> để trống: điền INCLUDE / EXCLUDE / Unsure và mã IC/EC, không sửa cột cũ.
        </li>
        <li>
          Dán đoạn log vào <code>&lt;ten&gt;/SLR/search-log.md</code>. Kiểm cột <b>Trường tìm + bộ lọc</b> và <b>Lý do chỉnh</b> trước khi commit.
        </li>
      </ul>
      <h3>Xem trước search-log</h3>
      <pre className="preview">{log}</pre>
      <ConfirmButton disabled={busy || (!session.runs.length && !session.records.length)} onConfirm={clearSession} confirmText="Bấm lần nữa để xóa toàn bộ phiên">
        Xóa phiên làm việc (nên tải CSV trước)
      </ConfirmButton>
    </div>
  );
}
