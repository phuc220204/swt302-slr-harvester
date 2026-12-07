import { useState } from "react";
import { assignRecordIds, toCsv } from "../core/csv";
import { dedupe } from "../core/dedup";
import { importCsv } from "../core/importCsv";
import { RecordRow } from "../core/schema";
import { buildMergeSummary, MergeFile } from "../core/teamMerge";
import { useApp } from "./context";
import { downloadText } from "./store";

export function MergeTab() {
  const { busy, run } = useApp();
  const [files, setFiles] = useState<MergeFile[]>([]);
  const [merged, setMerged] = useState<RecordRow[]>([]);
  const [summary, setSummary] = useState("");

  const load = (list: FileList | null) => {
    if (!list?.length) return;
    void run(async () => {
      const loaded: MergeFile[] = [];
      for (const f of Array.from(list)) {
        const r = importCsv(await f.text(), {});
        loaded.push({ name: f.name, rows: r.rows });
      }
      const all = [...files, ...loaded];
      setFiles(all);
      const d = dedupe(
        all.flatMap((f) => f.rows),
        { mergeDatabase: true }
      );
      setMerged(assignRecordIds(d.rows));
      setSummary(buildMergeSummary(all, d));
      return `Đã nạp ${loaded.length} file.`;
    });
  };

  return (
    <div className="stack">
      <p className="hint">
        Bước 11 (gộp nhóm): nạp file CSV cột chuẩn của các thành viên (01_all_records.csv hoặc 03_final_included.csv). Công cụ bỏ trùng giữa các nguồn (DOI rồi tiêu đề),
        cột database của bài trùng ghi tất cả nguồn tìm thấy, và tính số liệu cho prisma-team.md.
      </p>
      <input type="file" multiple accept=".csv" disabled={busy} onChange={(e) => {
        load(e.target.files);
        e.target.value = "";
      }} />
      {files.length > 0 && (
        <>
          <ul>
            {files.map((f) => (
              <li key={f.name}>
                {f.name}: {f.rows.length} dòng
              </li>
            ))}
          </ul>
          <div className="row wrap">
            <button className="primary" onClick={() => downloadText("team-merged.csv", toCsv(merged), "text/csv;charset=utf-8")}>
              Tải CSV đã gộp ({merged.length})
            </button>
            <button onClick={() => void navigator.clipboard.writeText(summary)}>Chép số liệu PRISMA nhóm</button>
            <button
              onClick={() => {
                setFiles([]);
                setMerged([]);
                setSummary("");
              }}
            >
              Làm lại
            </button>
          </div>
          <pre className="preview">{summary}</pre>
        </>
      )}
    </div>
  );
}
