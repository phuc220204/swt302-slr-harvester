import { DedupResult, EmptyStats } from "./dedup";
import { describeBlocks } from "./query";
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

/** Số khối của lượt: lấy giá trị đã lưu, hoặc tính lại từ chuỗi đã gửi. */
export function runBlocks(r: SearchRun, originalString: string): string {
  if (r.blocks) return r.blocks;
  if (!r.querySent) return "—";
  return describeBlocks(r.querySent, originalString).label;
}

/**
 * Đoạn Markdown để dán vào <ten>/SLR/search-log.md.
 * Theo RBL-1 Bước 3: query nguyên văn từng nguồn, chạy bản mấy khối, ngày, số kết quả, trước/sau bỏ trùng,
 * lý do mỗi lần chỉnh; với ACM ghi cả trường tìm và bộ lọc năm.
 */
export function buildSearchLog(x: LogInput): string {
  const L: string[] = [];
  L.push(`## ${x.database} — ${x.person || "(chưa điền tên)"} — ${x.generatedAt}`);
  L.push("");
  L.push(`- Search string gốc (thẻ RQ): \`${x.originalString}\``);
  L.push(`- Công cụ: SWT302 SLR Harvester (extension). Mỗi lượt dưới đây ghi **đúng chuỗi đã gửi**.`);
  L.push("");
  L.push("| # | Ngày | Nguồn | Cách lấy | Chuỗi đã gửi (nguyên văn) | Số khối | Trường tìm + bộ lọc | Nguồn báo | Lấy về | Lý do chỉnh / ghi chú |");
  L.push("|---|---|---|---|---|---|---|---|---|---|");
  x.runs.forEach((r, i) => {
    const note = [r.reason, r.note, r.error ? `LỖI: ${r.error}` : ""].filter(Boolean).join("; ");
    L.push(
      `| ${i + 1} | ${r.date} | ${cell(r.database)} | ${cell(r.method)} | \`${cell(r.querySent)}\` | ${cell(runBlocks(r, x.originalString))} | ${cell(r.filters || "—")} | ${r.reportedTotal ?? "—"} | ${r.fetched} | ${cell(note)} |`
    );
  });
  L.push("");
  const notRq = x.runs.filter((r) => r.querySent && !describeBlocks(r.querySent, x.originalString).matchesRq);
  if (notRq.length) {
    L.push(`- **Cảnh báo:** lượt ${notRq.map((r) => x.runs.indexOf(r) + 1).join(", ")} dùng chuỗi không khớp thẻ RQ. Ghi lý do ở cột cuối hoặc chạy lại bằng chuỗi của thẻ.`);
  }
  if (x.dedup) {
    L.push(
      `- Bỏ trùng: trước **${x.dedup.before}**, sau **${x.dedup.after}** (trùng DOI: ${x.dedup.byDoi}; trùng tiêu đề + tác giả + năm: ${x.dedup.byTitle}). record_id đánh khi gộp, trước bỏ trùng, nên 01 có thể nhảy số.`
    );
  }
  const pct = (n: number) => (x.empty.total ? `${Math.round((100 * n) / x.empty.total)}%` : "0%");
  L.push(
    `- Kiểm 1 phút (${x.empty.total} dòng): trống doi ${x.empty.doi} (${pct(x.empty.doi)}), trống abstract ${x.empty.abstract} (${pct(x.empty.abstract)}), trống year ${x.empty.year} (${pct(x.empty.year)}).`
  );
  if (x.empty.doi) L.push(`- ${x.empty.doi} bản ghi **không có DOI**: bỏ trùng bằng tiêu đề chuẩn hóa + năm (+ họ tác giả đầu nếu có).`);
  if (x.enrichedAbstracts) L.push(`- Đã bổ sung abstract theo DOI (OpenAlex / Semantic Scholar): ${x.enrichedAbstracts} bản ghi.`);
  const errs = x.runs.filter((r) => r.error);
  if (errs.length) L.push(`- **Có ${errs.length} lượt lỗi**, xem cột cuối; đã chạy lại chưa: ……`);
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
