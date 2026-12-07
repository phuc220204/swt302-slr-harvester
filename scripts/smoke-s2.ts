// Thử riêng Semantic Scholar (search bulk + snowball), không key.
import { dropLastBlock, RQ_SEARCH_STRING, toSemanticScholar } from "../src/core/query";
import { todayIso } from "../src/core/schema";
import { searchSemanticScholar } from "../src/sources/semanticScholar";
import { fetchSnowball } from "../src/sources/snowball";

const ctx = { maxRecords: 2000, retrievedDate: todayIso(), onProgress: (m: string) => console.log("   ", m) };
(async () => {
  for (const q of [RQ_SEARCH_STRING, dropLastBlock(RQ_SEARCH_STRING)]) {
    const r = await searchSemanticScholar(toSemanticScholar(q), { fromYear: 2023 }, ctx);
    console.log(`S2: báo ${r.reportedTotal}, lấy ${r.rows.length}`);
  }
  const sb = await fetchSnowball("10.1145/3793302.3793618", "fwd", "s2", {}, todayIso(), undefined, (m) => console.log("   ", m));
  console.log(`S2 citations của seed: ${sb.candidates.length}`);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
