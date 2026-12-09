// Chạy thử thật các adapter API bằng đúng mã của extension (không cần Chrome):
//   npm run smoke
// Không dùng key nào; OpenAlex khi đó dùng chung hạn mức miễn phí theo IP.
import { JSDOM } from "jsdom";
import { dedupe, emptyStats, sampleRows } from "../src/core/dedup";
import { dropLastBlock, RQ_SEARCH_STRING, toArxiv, toBoolean, toSemanticScholar } from "../src/core/query";
import { DEFAULT_FROM_YEAR, EXAMPLE_DOI } from "../src/core/rq";
import { todayIso } from "../src/core/schema";
import { searchArxiv } from "../src/sources/arxiv";
import { enrichAbstracts } from "../src/sources/enrich";
import { searchOpenAlex } from "../src/sources/openalex";
import { searchSemanticScholar } from "../src/sources/semanticScholar";
import { fetchSnowball } from "../src/sources/snowball";
import { sleep } from "../src/sources/http";

(globalThis as { DOMParser?: unknown }).DOMParser = new JSDOM().window.DOMParser;

const ctx = { maxRecords: 2000, retrievedDate: todayIso(), onProgress: (m: string) => console.log("   ", m) };
const fromYear = DEFAULT_FROM_YEAR;

async function main() {
  const all = [];
  for (const [label, q] of [
    ["String A", RQ_SEARCH_STRING],
    ["Bỏ khối O", dropLastBlock(RQ_SEARCH_STRING)]
  ] as const) {
    console.log(`\n== OpenAlex (${label})`);
    const oa = await searchOpenAlex(toBoolean(q), { field: "title_and_abstract", fromYear }, ctx);
    console.log(`   báo ${oa.reportedTotal}, lấy ${oa.rows.length}`);
    all.push(...oa.rows);

    console.log(`== arXiv (${label})`);
    const ax = await searchArxiv(toArxiv(q), ctx);
    console.log(`   báo ${ax.reportedTotal}, lấy ${ax.rows.length}`);
    all.push(...ax.rows);
    await sleep(3000);

    console.log(`== Semantic Scholar (${label})`);
    try {
      const s2 = await searchSemanticScholar(toSemanticScholar(q), { fromYear }, ctx);
      console.log(`   báo ${s2.reportedTotal}, lấy ${s2.rows.length}`);
      all.push(...s2.rows);
    } catch (e) {
      console.log("   LỖI", (e as Error).message);
    }
  }
  const d = dedupe(all);
  console.log(`\nBỏ trùng: ${d.before} -> ${d.after} (DOI ${d.byDoi}, tiêu đề ${d.byTitle})`);
  console.log("Ô trống:", emptyStats(d.rows));
  const en = await enrichAbstracts(d.rows, {}, undefined, (m) => console.log("   ", m));
  console.log(`Bổ sung abstract: ${en.filled}`, en.errors);
  console.log("\n5 bản ghi ngẫu nhiên để đối chiếu:");
  for (const r of sampleRows(en.rows, 5)) console.log(`  - [${r.database}] ${r.year} ${r.doi || "(không DOI)"} | ${r.title.slice(0, 80)}`);

  const seed = EXAMPLE_DOI;
  console.log(`\n== Snowball lùi qua OpenAlex, seed ${seed}`);
  try {
    const sb = await fetchSnowball(seed, "back", "openalex", {}, todayIso());
    console.log(`   ${sb.candidates.length} references (nguồn báo ${sb.totalReported})`);
  } catch (e) {
    console.log("   LỖI", (e as Error).message);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
