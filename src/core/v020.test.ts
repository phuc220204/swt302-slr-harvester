import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { EMPTY_SESSION, removeRunFromSession, countRunRecords } from "../sidepanel/store";
import { parseCsv, toCsv } from "./csv";
import { dedupe, firstAuthorSurname } from "./dedup";
import { build01, build02Skeleton, V1_COLUMNS } from "./export";
import { canonicalDatabase, checkImport, importXlsx, normalizeDate, splitCommaAuthors } from "./importCsv";
import { DATASET_TERM } from "./rq";
import { describeBlocks, dropLastBlock, RQ_SEARCH_STRING, shortStringGroups, toArxiv, toSemanticScholar } from "./query";
import { COLUMNS, makeRow } from "./schema";
import { buildSearchLog } from "./searchLog";
import { colIndex, readXlsx } from "./xlsx";

describe("bỏ trùng theo RBL-1: DOI, hoặc tên + tác giả + năm", () => {
  it("họ tác giả đầu", () => {
    expect(firstAuthorSurname("Ann Lee; Bo Chen")).toBe("lee");
    expect(firstAuthorSurname("Lee, Ann; Chen, Bo")).toBe("lee");
    expect(firstAuthorSurname("A Lee, B Chen")).toBe("lee");
    expect(firstAuthorSurname("Nguyễn Văn Đức")).toBe("duc");
    expect(firstAuthorSurname("")).toBe("");
  });
  it("cùng tên + tác giả + năm -> trùng; khác năm hoặc khác tác giả -> không trùng", () => {
    const d = dedupe([
      makeRow({ title: "Agentic PRs and Tests", authors: "Ann Lee; Bo Chen", year: "2025", database: "OpenAlex" }),
      makeRow({ title: "Agentic PRs and tests.", authors: "A. Lee, B. Chen", year: "2025", abstract: "x", database: "ACM DL" }),
      makeRow({ title: "Agentic PRs and Tests", authors: "Ann Lee", year: "2026" }),
      makeRow({ title: "Agentic PRs and Tests", authors: "Zed Kim", year: "2025" })
    ]);
    expect(d.after).toBe(3);
    expect(d.byTitle).toBe(1);
    expect(d.groups[0]).toEqual([0, 1]);
    expect(d.rows[0].abstract).toBe("x");
  });
  it("một bên thiếu tác giả -> so tiêu đề + năm", () => {
    const d = dedupe([makeRow({ title: "T One", year: "2024" }), makeRow({ title: "t one", authors: "Ann Lee", year: "2024" })]);
    expect(d.after).toBe(1);
    expect(d.rows[0].authors).toBe("Ann Lee");
  });
  it("giữ bản đầy đủ hơn (bản đã đăng hơn preprint)", () => {
    const d = dedupe([
      makeRow({ record_id: "R001", title: "X", year: "2025", doi: "10.48550/arxiv.2501.00001", venue: "arXiv preprint" }),
      makeRow({ record_id: "R002", title: "X", year: "2025", doi: "10.1145/1234567", venue: "MSR", abstract: "a" })
    ]);
    expect(d.rows[0]).toMatchObject({ record_id: "R002", doi: "10.1145/1234567" });
  });
});

describe("xuất 01 / khung 02", () => {
  const recs = [
    makeRow({ title: "A", year: "2025", doi: "10.1234/a", url: "https://ieeexplore.ieee.org/x" }),
    makeRow({ title: "A (bản trùng DOI)", year: "2025", doi: "10.1234/a" }),
    makeRow({ title: "B", year: "2024" })
  ];
  it("record_id đánh trước bỏ trùng -> 01 có thể nhảy số; url = doi.org", () => {
    const ex = build01(recs);
    expect(ex.numbered.map((r) => r.record_id)).toEqual(["R001", "R002", "R003"]);
    expect(ex.rows.map((r) => r.record_id)).toEqual(["R001", "R003"]);
    expect(ex.rows[0].url).toBe("https://doi.org/10.1234/a");
    expect(Object.keys(ex.rows[0])).toEqual([...COLUMNS]);
  });
  it("khung 02 = 13 cột + v1_decision, v1_reason", () => {
    const csv = toCsv(build02Skeleton(build01(recs).rows), V1_COLUMNS);
    const back = parseCsv(csv);
    expect(back.header).toEqual([...COLUMNS, "v1_decision", "v1_reason"]);
    expect(back.header).toHaveLength(15);
    expect(back.rows[1]).toMatchObject({ record_id: "R003", v1_decision: "" });
  });
  it("runId nội bộ không lọt vào CSV", () => {
    const ex = build01([{ ...makeRow({ title: "Z" }), runId: "abc" }]);
    expect(toCsv(ex.rows)).not.toContain("abc");
  });
});

describe("số khối của chuỗi", () => {
  it("chuỗi của thẻ và các biến thể hợp lệ", () => {
    expect(describeBlocks(RQ_SEARCH_STRING, RQ_SEARCH_STRING)).toMatchObject({ count: 3, label: "3 khối (P·I·O)", matchesRq: true });
    expect(describeBlocks(dropLastBlock(RQ_SEARCH_STRING), RQ_SEARCH_STRING).label).toBe("2 khối (bỏ khối O)");
    expect(describeBlocks(`${RQ_SEARCH_STRING} AND "${DATASET_TERM}"`, RQ_SEARCH_STRING).label).toBe(`4 khối (thêm: ${DATASET_TERM})`);
    expect(describeBlocks(toSemanticScholar(RQ_SEARCH_STRING), RQ_SEARCH_STRING).label).toBe("3 khối (P·I·O)");
    expect(describeBlocks(toArxiv(RQ_SEARCH_STRING), RQ_SEARCH_STRING).label).toBe("3 khối (P·I·O)");
    const [full, noO] = shortStringGroups(RQ_SEARCH_STRING);
    expect(describeBlocks(full.strings[0], RQ_SEARCH_STRING).label).toBe("3 khối (P·I·O)");
    expect(describeBlocks(noO.strings[0], RQ_SEARCH_STRING).label).toBe("2 khối (bỏ khối O)");
  });
  it("chuỗi bỏ khối P (như file cũ của Nhi / Tùng) -> không khớp thẻ", () => {
    const nhi =
      '("code churn" OR "change size" OR "code change" OR "code changes" OR "change impact analysis") AND ("regression testing" OR "regression test selection" OR "test case prioritization")';
    const d = describeBlocks(nhi, RQ_SEARCH_STRING);
    expect(d.matchesRq).toBe(false);
    expect(d.label).toMatch(/thiếu khối P/);
    const tung = '(("code churn" OR "change size") AND ("regression testing" OR "test prioritization")) OR ("code change" AND "regression testing")';
    expect(describeBlocks(tung, RQ_SEARCH_STRING).matchesRq).toBe(false);
  });
});

describe("search-log đủ mục", () => {
  it("có Nguồn, Số khối, Trường tìm + bộ lọc, Lý do chỉnh; ghi chú không DOI", () => {
    const md = buildSearchLog({
      person: "Nhi",
      database: "ACM DL",
      originalString: RQ_SEARCH_STRING,
      runs: [
        {
          id: "1",
          database: "ACM DL",
          method: "Nhập file (acm.bib)",
          queryOriginal: RQ_SEARCH_STRING,
          querySent: dropLastBlock(RQ_SEARCH_STRING),
          date: "2026-12-08",
          reportedTotal: 12,
          fetched: 12,
          added: 12,
          note: "",
          filters: "Anywhere; năm 2023–2026",
          reason: "< 20 kết quả → bỏ khối O"
        }
      ],
      dedup: { before: 12, after: 11, byDoi: 1, byTitle: 0 },
      empty: { total: 11, doi: 2, abstract: 0, year: 0 },
      enrichedAbstracts: 0,
      snowball: [],
      generatedAt: "2026-12-08"
    });
    expect(md).toContain("| # | Ngày | Nguồn | Cách lấy | Chuỗi đã gửi (nguyên văn) | Số khối | Trường tìm + bộ lọc | Nguồn báo | Lấy về | Lý do chỉnh / ghi chú |");
    expect(md).toContain("| 2 khối (bỏ khối O) | Anywhere; năm 2023–2026 | 12 | 12 | < 20 kết quả → bỏ khối O |");
    expect(md).toContain("**không có DOI**");
    expect(md).toContain("trước bỏ trùng");
  });
});

/** Tạo file .xlsx tối thiểu (2 sheet, chuỗi dùng chung + chuỗi inline) giống file xuất của công cụ cũ. */
function makeXlsx(): Uint8Array {
  const shared = ["Title", "Authors", "Year", "Venue", "DOI", "Source", "Search Query", "Retrieved At", "Paper One", "Ann Lee, Bo Chen", "OpenAlex", "q1"];
  const si = shared.map((t) => `<si><t>${t}</t></si>`).join("");
  const cellS = (ref: string, i: number) => `<c r="${ref}" t="s"><v>${i}</v></c>`;
  const header = `<row r="1">${["A", "B", "C", "D", "E", "F", "G", "H"].map((c, i) => cellS(`${c}1`, i)).join("")}</row>`;
  const sheet1 = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${header}<row r="2">${cellS("A2", 8)}${cellS("B2", 9)}<c r="C2"><v>2025</v></c><c r="D2" t="inlineStr"><is><t>MSR</t></is></c><c r="E2" t="inlineStr"><is><t>10.1145/ABC.1</t></is></c>${cellS("F2", 10)}${cellS("G2", 11)}<c r="H2"><v>45658</v></c></row></sheetData></worksheet>`;
  const sheet2 = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${header}<row r="2"><c r="A2" t="inlineStr"><is><t>Old Paper</t></is></c><c r="C2"><v>2019</v></c><c r="F2" t="inlineStr"><is><t>OpenAlex</t></is></c>${cellS("G2", 11)}</row></sheetData></worksheet>`;
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  return zipSync({
    "xl/workbook.xml": strToU8(`<?xml version="1.0"?><workbook ${ns}><sheets><sheet name="Top 80" sheetId="1" r:id="rId1"/><sheet name="Additional" sheetId="2" r:id="rId2"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>`
    ),
    "xl/sharedStrings.xml": strToU8(`<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${si}</sst>`),
    "xl/worksheets/sheet1.xml": strToU8(sheet1),
    "xl/worksheets/sheet2.xml": strToU8(sheet2)
  });
}

describe("nhập .xlsx", () => {
  it("đọc mọi sheet, ô chuỗi dùng chung / inline / số", () => {
    const sheets = readXlsx(makeXlsx());
    expect(sheets.map((s) => s.name)).toEqual(["Top 80", "Additional"]);
    expect(sheets[0].rows[1][0]).toBe("Paper One");
    expect(sheets[0].rows[1][2]).toBe("2025");
    expect(colIndex("AB12")).toBe(27);
  });
  it("map cột của công cụ cũ sang cột chuẩn", () => {
    const r = importXlsx(makeXlsx(), { database: "OpenAlex", source: "search", query: "fallback", retrieved_date: "2026-12-08" });
    expect(r.sheets).toEqual([
      { name: "Top 80", rows: 1 },
      { name: "Additional", rows: 1 }
    ]);
    expect(r.rows[0]).toMatchObject({
      title: "Paper One",
      authors: "Ann Lee; Bo Chen",
      year: "2025",
      venue: "MSR",
      doi: "10.1145/abc.1",
      database: "OpenAlex",
      source: "search",
      query: "q1",
      retrieved_date: "2025-01-01",
      url: "https://doi.org/10.1145/abc.1"
    });
    expect(r.rows[1].venue).toBe("");
    const chk = checkImport(r.rows, RQ_SEARCH_STRING, 2023, "fallback");
    expect(chk.beforeYear).toBe(1);
    expect(chk.queries).toHaveLength(1);
    expect(chk.queries[0]).toMatchObject({ query: "q1", rows: 2, matchesRq: false });
  });
  it("tác giả, ngày, tên nguồn", () => {
    expect(splitCommaAuthors("Ann Lee, Bo Chen, Cy Do")).toBe("Ann Lee; Bo Chen; Cy Do");
    expect(splitCommaAuthors("Lee, Ann")).toBe("Lee, Ann");
    expect(splitCommaAuthors("A. Lee; B. Chen")).toBe("A. Lee; B. Chen");
    expect(normalizeDate("45658")).toBe("2025-01-01");
    expect(normalizeDate("2026-11-30 14:02:11")).toBe("2026-11-30");
    expect(canonicalDatabase("IEEE Xplore")).toBe("IEEE Xplore");
    expect(canonicalDatabase("Proceedings of ICSE")).toBe("");
  });
});

describe("xóa lượt", () => {
  it("xóa lượt kéo theo bản ghi của lượt, giữ bản ghi lượt khác", () => {
    const run = (id: string) => ({ id, database: "OpenAlex", method: "API", queryOriginal: "", querySent: "", date: "", reportedTotal: 1, fetched: 1, added: 1, note: "" });
    const s = {
      ...EMPTY_SESSION,
      runs: [run("a"), run("b")],
      records: [
        { ...makeRow({ title: "1" }), runId: "a" },
        { ...makeRow({ title: "2" }), runId: "b" },
        { ...makeRow({ title: "3" }), runId: "a" }
      ]
    };
    expect(countRunRecords(s, "a")).toBe(2);
    const t = removeRunFromSession(s, "a");
    expect(t.runs.map((r) => r.id)).toEqual(["b"]);
    expect(t.records.map((r) => r.title)).toEqual(["2"]);
  });
});
