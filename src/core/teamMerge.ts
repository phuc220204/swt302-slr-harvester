import { DedupResult } from "./dedup";
import { RecordRow } from "./schema";

export interface MergeFile {
  name: string;
  rows: RecordRow[];
}

/** Bảng Markdown cho team-synthesis/prisma-team.md. */
export function buildMergeSummary(files: MergeFile[], d: DedupResult): string {
  const perDb = new Map<string, number>();
  for (const f of files) for (const r of f.rows) perDb.set(r.database || "(trống)", (perDb.get(r.database || "(trống)") ?? 0) + 1);
  const overlap = d.rows.filter((r) => r.database.includes("; ")).length;
  const L: string[] = [];
  L.push("## Số liệu gộp nhóm");
  L.push("");
  L.push("| File | Số dòng |");
  L.push("|---|---|");
  for (const f of files) L.push(`| ${f.name} | ${f.rows.length} |`);
  L.push("");
  L.push("| Nguồn (database) | Số bản ghi |");
  L.push("|---|---|");
  for (const [db, n] of [...perDb.entries()].sort((a, b) => b[1] - a[1])) L.push(`| ${db} | ${n} |`);
  L.push("");
  L.push(`- Tổng trước bỏ trùng giữa các nguồn: **${d.before}**`);
  L.push(`- Trùng bị loại: **${d.before - d.after}** (theo DOI ${d.byDoi}, theo tiêu đề chuẩn hóa ${d.byTitle})`);
  L.push(`- Còn lại (duy nhất): **${d.after}**; trong đó ${overlap} bài được nhiều nguồn cùng tìm thấy.`);
  L.push("");
  return L.join("\n");
}
