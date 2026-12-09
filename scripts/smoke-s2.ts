// Thử riêng Semantic Scholar (search bulk + snowball), không key.
import { dropLastBlock, RQ_SEARCH_STRING, toSemanticScholar } from "../src/core/query";
import { DEFAULT_FROM_YEAR, EXAMPLE_DOI } from "../src/core/rq";
import { todayIso } from "../src/core/schema";
import { searchSemanticScholar } from "../src/sources/semanticScholar";
import { fetchSnowball } from "../src/sources/snowball";

const ctx = { maxRecords: 2000, retrievedDate: todayIso(), onProgress: (m: string) => console.log("   ", m) };
(async () => {
  for (const q of [RQ_SEARCH_STRING, dropLastBlock(RQ_SEARCH_STRING)]) {
    const r = await searchSemanticScholar(toSemanticScholar(q), { fromYear: DEFAULT_FROM_YEAR }, ctx);
    console.log(`S2: báo ${r.reportedTotal}, lấy ${r.rows.length}`);
  }
  const sb = await fetchSnowball(EXAMPLE_DOI, "fwd", "s2", {}, todayIso(), undefined, (m) => console.log("   ", m));
  console.log(`S2 citations của seed: ${sb.candidates.length}`);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
