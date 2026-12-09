import { describe, expect, it } from "vitest";
import { bibAuthors, bibToRows, delatex, parseBibtex } from "./bibtex";
import { assignRecordIds, parseCsv, toCsv } from "./csv";
import { dedupe, emptyStats } from "./dedup";
import { importCsv } from "./importCsv";
import { arxivIdToDoi, finalizeRow, findDoi, normalizeDoi, normalizeTitle, rebuildAbstract } from "./normalize";
import { parseTotal } from "./pageRows";
import { dropLastBlock, parseQuery, RQ_SEARCH_STRING, shortStringGroups, shortStrings, toArxiv, toBoolean, toSemanticScholar, topBlocks } from "./query";
import { COLUMNS, makeRow } from "./schema";
import { buildSearchLog } from "./searchLog";

describe("normalize", () => {
  it("DOI: bỏ tiền tố, chữ thường", () => {
    expect(normalizeDoi("https://doi.org/10.1145/3793302.3793618")).toBe("10.1145/3793302.3793618");
    expect(normalizeDoi("DOI: 10.1109/ICSME64153.2025.00085")).toBe("10.1109/icsme64153.2025.00085");
    expect(normalizeDoi("https://dx.doi.org/10.48550/arXiv.2610.35297")).toBe("10.48550/arxiv.2610.35297");
    expect(normalizeDoi("not a doi")).toBe("");
    expect(findDoi("https://dl.acm.org/doi/pdf/10.1145/3597503.3608138?x=1")).toBe("10.1145/3597503.3608138");
  });
  it("tiêu đề chuẩn hóa", () => {
    expect(normalizeTitle("HITS: High-coverage LLM-based  Unit Test Generation!")).toBe("hits high coverage llm based unit test generation");
    expect(normalizeTitle("Café — Naïve")).toBe("cafe naive");
  });
  it("dựng abstract OpenAlex", () => {
    expect(rebuildAbstract({ AI: [0], agents: [1, 4], write: [2], tests: [3] })).toBe("AI agents write tests agents");
  });
  it("arXiv id -> DOI", () => {
    expect(arxivIdToDoi("2408.11324v2")).toBe("10.48550/arxiv.2408.11324");
  });
  it("finalizeRow tạo URL từ DOI", () => {
    const r = finalizeRow(makeRow({ title: " A  title ", doi: "https://doi.org/10.1234/ABC", year: "2025-03-01" }));
    expect(r.url).toBe("https://doi.org/10.1234/abc");
    expect(r.year).toBe("2025");
    expect(r.title).toBe("A title");
  });
});

describe("csv", () => {
  it("có BOM, CRLF, đúng 13 cột chuẩn, escape", () => {
    const rows = assignRecordIds([makeRow({ title: 'He said "hi", ok', abstract: "dòng 1\ndòng 2" }), makeRow({ title: "B" })]);
    const csv = toCsv(rows);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.split("\r\n")[0]).toBe("﻿" + COLUMNS.join(","));
    expect(csv).toContain('"He said ""hi"", ok"');
    const back = parseCsv(csv);
    expect(back.header).toEqual([...COLUMNS]);
    expect(back.rows[0].record_id).toBe("R001");
    expect(back.rows[0].abstract).toBe("dòng 1\ndòng 2");
    expect(back.rows[1].record_id).toBe("R002");
  });
  it("record_id đủ chữ số khi > 999", () => {
    const rows = assignRecordIds(Array.from({ length: 1200 }, () => makeRow({})));
    expect(rows[0].record_id).toBe("R0001");
  });
});

describe("dedup", () => {
  it("DOI trước, tiêu đề (+ năm) sau; giữ bản đầy đủ hơn; điền ô trống", () => {
    const rows = [
      makeRow({ title: "Analyzing Message-Code Inconsistency", doi: "10.48550/arxiv.2601.04886", venue: "arXiv preprint", database: "OpenAlex" }),
      makeRow({ title: "Analyzing message-code inconsistency.", doi: "10.1145/3793302.3793583", venue: "MSR 2026", abstract: "abs" }),
      makeRow({ title: "Other paper", doi: "10.1/x" }),
      makeRow({ title: "Other paper (dup DOI)", doi: "10.1/x" }),
      makeRow({ title: "No DOI paper" }),
      makeRow({ title: "no doi PAPER" })
    ];
    const d = dedupe(rows);
    expect(d.before).toBe(6);
    expect(d.after).toBe(3);
    expect(d.byDoi).toBe(1);
    expect(d.byTitle).toBe(2);
    expect(d.rows[0].doi).toBe("10.1145/3793302.3793583");
    expect(d.rows[0].venue).toBe("MSR 2026");
    expect(d.rows[0].abstract).toBe("abs");
  });
  it("gộp nhóm ghi nhiều nguồn", () => {
    const d = dedupe([makeRow({ title: "T", doi: "10.1/a", database: "IEEE Xplore" }), makeRow({ title: "T", doi: "10.1/a", database: "ACM DL" })], { mergeDatabase: true });
    expect(d.rows[0].database).toBe("IEEE Xplore; ACM DL");
  });
  it("đếm ô trống", () => {
    expect(emptyStats([makeRow({ doi: "10.1/a" }), makeRow({ abstract: "x", year: "2024" })])).toEqual({ total: 2, doi: 1, abstract: 1, year: 1 });
  });
});

describe("query", () => {
  it("phân tích search string của thẻ RQ thành 3 khối", () => {
    const b = topBlocks(RQ_SEARCH_STRING);
    expect(b).toHaveLength(3);
    expect(b[0]).toEqual(["OWASP Benchmark", "static application security testing", "SAST", "vulnerability detection"]);
    expect(b[1]).toEqual(["SpotBugs", "Find Security Bugs", "FindSecBugs", "Semgrep"]);
    expect(b[2]).toContain("false positive");
  });
  it("Boolean giữ nguyên", () => {
    expect(toBoolean(RQ_SEARCH_STRING)).toBe(RQ_SEARCH_STRING);
  });
  it("Semantic Scholar: + và |", () => {
    expect(toSemanticScholar('(a OR "b c") AND d')).toBe('(a | "b c") + d');
    expect(toSemanticScholar('"x y" "z w"')).toBe('"x y" + "z w"');
  });
  it("arXiv: all:", () => {
    expect(toArxiv('(AIDev OR "coding agents") AND "code churn"')).toBe('(all:AIDev OR all:"coding agents") AND all:"code churn"');
    expect(toArxiv("a AND NOT b")).toBe("all:a ANDNOT all:b");
  });
  it("chuỗi rút gọn: mỗi khối 1 từ khóa, không ngoặc", () => {
    const s = shortStrings(RQ_SEARCH_STRING);
    expect(s).toHaveLength(4);
    expect(s[0]).toBe('"OWASP Benchmark" "SpotBugs" "precision"');
    expect(s.every((x) => !x.includes("("))).toBe(true);
  });
  it("2 nhóm chuỗi rút gọn: đủ khối và bỏ khối O", () => {
    const g = shortStringGroups(RQ_SEARCH_STRING);
    expect(g).toHaveLength(2);
    expect(g[0].strings).toEqual(shortStrings(RQ_SEARCH_STRING));
    expect(g[1].strings[0]).toBe('"OWASP Benchmark" "SpotBugs"');
    const oTerms = topBlocks(RQ_SEARCH_STRING)[2];
    expect(g[1].strings.every((s) => oTerms.every((t) => !s.includes(t)))).toBe(true);
    expect(shortStringGroups("(a OR b) AND c")).toHaveLength(1);
  });
  it("bỏ khối O", () => {
    expect(dropLastBlock("(a OR b) AND (c OR d) AND (e OR f)")).toBe("(a OR b) AND (c OR d)");
  });
  it("báo lỗi ngoặc", () => {
    expect(() => parseQuery("(a OR b AND c")).toThrow(/ngoặc/);
  });
});

const ACM_BIB = `@inproceedings{10.1145/3597503.3608138,
author = {Gruber, Martin and Roslan, Muhammad Firhard and Parry, Owain and Scharnb\\"{o}ck, Fabian},
title = {Do Automatic Test Generation Tools Generate Flaky Tests?},
year = {2024},
isbn = {9798400702174},
publisher = {Association for Computing Machinery},
url = {https://doi.org/10.1145/3597503.3608138},
doi = {10.1145/3597503.3608138},
abstract = {Non-deterministic test behavior, or flakiness, is common \\& costly.},
booktitle = {Proceedings of the IEEE/ACM 46th International Conference on Software Engineering},
articleno = {47},
numpages = {12},
series = {ICSE '24}
}

@article{10.1145/3771727,
author = {Doe, Jane and Roe, Richard},
title = {Requirements-Based Test Generation: {A} Comprehensive Survey},
year = {2025},
journal = {ACM Trans. Softw. Eng. Methodol.},
doi = {10.1145/3771727}
}`;

const SCHOLAR_BIB = `@article{wang2024hits,
  title={HITS: High-coverage LLM-based Unit Test Generation via Method Slicing},
  author={Wang, Zejun and Liu, Kaibo and Li, Ge and Jin, Zhi},
  journal={arXiv preprint arXiv:2408.11324},
  year={2024}
}`;

describe("bibtex", () => {
  it("ACM Export Citations", () => {
    const rows = bibToRows(ACM_BIB, { database: "ACM DL", source: "search" });
    expect(rows).toHaveLength(2);
    expect(rows[0].authors).toBe("Martin Gruber; Muhammad Firhard Roslan; Owain Parry; Fabian Scharnböck");
    expect(rows[0].venue).toMatch(/^Proceedings of the IEEE\/ACM 46th/);
    expect(rows[0].abstract).toContain("common & costly");
    expect(rows[0].doi).toBe("10.1145/3597503.3608138");
    expect(rows[1].title).toBe("Requirements-Based Test Generation: A Comprehensive Survey");
    expect(rows[1].url).toBe("https://doi.org/10.1145/3771727");
  });
  it("Google Scholar Cite", () => {
    const [r] = bibToRows(SCHOLAR_BIB, { database: "Google Scholar" });
    expect(r.title).toMatch(/^HITS/);
    expect(r.venue).toBe("arXiv preprint arXiv:2408.11324");
    expect(r.doi).toBe("");
    expect(r.year).toBe("2024");
  });
  it("delatex & tác giả", () => {
    expect(delatex("Andr{\\'e} \\& {B}ob")).toBe("André & Bob");
    expect(bibAuthors("Smith, John and others")).toBe("John Smith");
    expect(parseBibtex("@comment{x}\n" + SCHOLAR_BIB)).toHaveLength(1);
  });
});

describe("importCsv", () => {
  it("file CSV của IEEE Xplore", () => {
    const ieee =
      '"Document Title","Authors","Author Affiliations","Publication Title","Date Added To Xplore","Publication Year","Volume","Issue","Start Page","End Page","Abstract","ISSN","ISBNs","DOI","Funding Information","PDF Link"\n' +
      '"Prioritizing Test Smells","A. Author; B. Author","X","2025 IEEE ICSME","2025","2025","","","1","12","We study test smells, quality.","","","10.1109/ICSME64153.2025.00085","","https://ieeexplore.ieee.org/stamp/stamp.jsp?arnumber=1"\n';
    const r = importCsv(ieee, { database: "IEEE Xplore", source: "search" });
    expect(r.format).toBe("khac");
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ title: "Prioritizing Test Smells", authors: "A. Author; B. Author", year: "2025", venue: "2025 IEEE ICSME", doi: "10.1109/icsme64153.2025.00085", database: "IEEE Xplore" });
  });
  it("file CSV của OpenAlex (abstract_inverted_index)", () => {
    const oa =
      "id,doi,display_name,publication_year,authorships.author.display_name,primary_location.source.display_name,abstract_inverted_index\n" +
      'https://openalex.org/W1,https://doi.org/10.1234/A,Some Title,2026,Ann|Bob,MSR,"{""hello"":[0],""world"":[1]}"\n';
    const r = importCsv(oa, { database: "OpenAlex" });
    expect(r.rows[0]).toMatchObject({ title: "Some Title", authors: "Ann; Bob", abstract: "hello world", doi: "10.1234/a", venue: "MSR" });
  });
  it("file cột chuẩn giữ nguyên database/source/seed", () => {
    const csv = toCsv(assignRecordIds([makeRow({ title: "T", database: "ACM DL", source: "snowball-back", seed: "10.1/s" })]));
    const r = importCsv(csv, { database: "OpenAlex" });
    expect(r.format).toBe("chuan");
    expect(r.rows[0]).toMatchObject({ database: "ACM DL", source: "snowball-back", seed: "10.1/s" });
  });
});

describe("search-log & trang", () => {
  it("sinh đoạn Markdown", () => {
    const md = buildSearchLog({
      person: "Tùng",
      database: "OpenAlex",
      originalString: "a AND b",
      runs: [{ id: "1", database: "OpenAlex", method: "API", queryOriginal: "a AND b", querySent: "a AND b", date: "2026-12-08", reportedTotal: 37, fetched: 37, added: 37, note: "" }],
      dedup: { before: 40, after: 37, byDoi: 2, byTitle: 1 },
      empty: { total: 37, doi: 3, abstract: 20, year: 0 },
      enrichedAbstracts: 5,
      snowball: [{ seedDoi: "10.1/s", round: 1, direction: "Lùi", screened: 50, added: 4, finalIncluded: "", via: "Semantic Scholar" }],
      generatedAt: "2026-12-08"
    });
    expect(md).toContain("| 1 | 2026-12-08 | OpenAlex | API | `a AND b` | 2 khối (1·2) | — | 37 | 37 |");
    expect(md).toContain("trước **40**, sau **37**");
    expect(md).toContain("| 10.1/s | 1 | Lùi | 50 | 4 |");
  });
  it("đọc số kết quả", () => {
    expect(parseTotal("About 1,230 results (0.05 sec)")).toBe(1230);
    expect(parseTotal("Khoảng 1.230 kết quả (0,05 giây)")).toBe(1230);
    expect(parseTotal("37 Results for: ...")).toBe(37);
  });
});
