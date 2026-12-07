import { DedupResult, EmptyStats } from "./dedup";
import { SearchRun, SnowballEntry } from "./schema";

export interface LogInput {
  person: string;
  database: string;
  originalString: string;
  runs: SearchRun[];
  dedup: Pick<DedupResult, "before" | "after" | "byDoi" | "byTitle"> | null;
  empty: EmptyStats;
  enrichedAbstracts: number;
  snowball: SnowballEntry[];
  generatedAt: string;
}

const cell = (s: string | number | null | undefined) => String(s ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

/** Đoạn Markdown để dán vào <ten>/SLR/search-log.md. */
export function buildSearchLog(x: LogInput): string {
  const L: string[] = [];
  L.push(`## ${x.database} — ${x.person || "(chưa điền tên)"} — ${x.generatedAt}`);
  L.push("");
  L.push(`- Search string gốc (thẻ RQ): \`${x.originalString}\``);
  L.push(`- Công cụ: SWT302 SLR Harvester (extension). Mỗi lượt dưới đây ghi **đúng chuỗi đã gửi**.`);
  L.push("");
  L.push("| # | Ngày | Cách lấy | Chuỗi đã gửi (nguyên văn) | Nguồn báo | Lấy về | Ghi chú |");
  L.push("|---|---|---|---|---|---|---|");
  x.runs.forEach((r, i) => {
    const note = [r.note, r.error ? `LỖI: ${r.error}` : ""].filter(Boolean).join("; ");
    L.push(`| ${i + 1} | ${r.date} | ${cell(r.method)} | \`${cell(r.querySent)}\` | ${r.reportedTotal ?? "—"} | ${r.fetched} | ${cell(note)} |`);
  });
  L.push("");
  if (x.dedup) {
    L.push(`- Bỏ trùng: trước **${x.dedup.before}**, sau **${x.dedup.after}** (trùng DOI: ${x.dedup.byDoi}, trùng tiêu đề chuẩn hóa: ${x.dedup.byTitle}).`);
  }
  const pct = (n: number) => (x.empty.total ? `${Math.round((100 * n) / x.empty.total)}%` : "0%");
  L.push(
    `- Kiểm 1 phút (${x.empty.total} dòng): trống doi ${x.empty.doi} (${pct(x.empty.doi)}), trống abstract ${x.empty.abstract} (${pct(x.empty.abstract)}), trống year ${x.empty.year} (${pct(x.empty.year)}).`
  );
  if (x.enrichedAbstracts) L.push(`- Đã bổ sung abstract theo DOI (OpenAlex / Semantic Scholar): ${x.enrichedAbstracts} bản ghi.`);
  const errs = x.runs.filter((r) => r.error);
  if (errs.length) L.push(`- **Có ${errs.length} lượt lỗi**, xem cột Ghi chú; đã chạy lại chưa: ……`);
  if (x.snowball.length) {
    L.push("");
    L.push("### Snowballing");
    L.push("");
    L.push("| Seed DOI | Vòng | Hướng | Số đã lướt | Số thêm vào 01 | Số include cuối | Qua |");
    L.push("|---|---|---|---|---|---|---|");
    for (const s of x.snowball) {
      L.push(`| ${s.seedDoi} | ${s.round} | ${s.direction} | ${s.screened} | ${s.added} | ${s.finalIncluded || "…"} | ${s.via} |`);
    }
  }
  L.push("");
  return L.join("\n");
}
