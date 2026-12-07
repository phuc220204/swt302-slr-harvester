import { describe, expect, it } from "vitest";
import { readAcmPage, readScholarPage } from "../readers/pageReaders";
import { parseArxivAtom } from "./arxiv";
import { oaToRow } from "./openalex";
import { s2ToRow } from "./semanticScholar";

describe("mappers", () => {
  it("OpenAlex work -> dòng chuẩn", () => {
    const r = oaToRow(
      {
        id: "https://openalex.org/W1",
        doi: "https://doi.org/10.48550/arXiv.2610.35297",
        display_name: "Testing with Coding Agents",
        publication_year: 2026,
        authorships: [{ author: { display_name: "A" } }, { author: { display_name: "B" } }],
        primary_location: { source: null },
        abstract_inverted_index: { Coding: [0], agents: [1] }
      },
      { database: "OpenAlex", source: "search" }
    );
    expect(r).toMatchObject({ doi: "10.48550/arxiv.2610.35297", venue: "arXiv preprint", authors: "A; B", abstract: "Coding agents", year: "2026", url: "https://doi.org/10.48550/arxiv.2610.35297" });
  });
  it("Semantic Scholar paper -> dòng chuẩn (arXiv không DOI)", () => {
    const r = s2ToRow({ title: "T", year: 2025, venue: "arXiv.org", externalIds: { ArXiv: "2503.08182" }, authors: [{ name: "X" }] }, { database: "Semantic Scholar" });
    expect(r).toMatchObject({ doi: "10.48550/arxiv.2503.08182", venue: "arXiv preprint", authors: "X" });
  });
  it("arXiv Atom", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/" xmlns:arxiv="http://arxiv.org/schemas/atom">
  <opensearch:totalResults>6</opensearch:totalResults>
  <entry>
    <id>http://arxiv.org/abs/2610.35297v1</id>
    <published>2026-10-20T10:00:00Z</published>
    <title>Testing with Coding Agents:
      A Large-Scale Comparison</title>
    <summary>  We compare agent PRs. </summary>
    <author><name>Ann Lee</name></author>
    <author><name>Bo Chen</name></author>
  </entry>
</feed>`;
    const { rows, total } = parseArxivAtom(xml, { database: "arXiv", source: "search" });
    expect(total).toBe(6);
    expect(rows[0]).toMatchObject({
      title: "Testing with Coding Agents: A Large-Scale Comparison",
      authors: "Ann Lee; Bo Chen",
      year: "2026",
      venue: "arXiv preprint",
      doi: "10.48550/arxiv.2610.35297",
      url: "https://arxiv.org/abs/2610.35297",
      abstract: "We compare agent PRs."
    });
  });
});

describe("đọc trang đang xem (DOM mẫu)", () => {
  it("Google Scholar", () => {
    document.body.innerHTML = `
      <div id="gs_ab_md"><div class="gs_ab_mdw">About 1,230 results (0.05 sec)</div></div>
      <div id="gs_res_ccl_mid">
        <div class="gs_r gs_or gs_scl"><div class="gs_ri">
          <h3 class="gs_rt"><span class="gs_ctc"><span class="gs_ct1">[PDF]</span></span> <a href="https://dl.acm.org/doi/pdf/10.1145/3793302.3793618">Test Coverage of Code Changes in AI-Generated Pull Requests</a></h3>
          <div class="gs_a">A Author, B Author - Proceedings of MSR, 2026 - dl.acm.org</div>
          <div class="gs_rs">snippet</div>
        </div></div>
        <div class="gs_r gs_or gs_scl"><div class="gs_ri">
          <h3 class="gs_rt"><span class="gs_ctu"><span class="gs_ct1">[CITATION]</span></span> Some cited-only title</h3>
          <div class="gs_a">C Author - 2024</div>
        </div></div>
      </div>`;
    const p = readScholarPage();
    expect(p.items).toHaveLength(2);
    expect(p.items[0]).toMatchObject({ title: "Test Coverage of Code Changes in AI-Generated Pull Requests", authors: "A Author, B Author", venue: "Proceedings of MSR", year: "2026", doi: "10.1145/3793302.3793618" });
    expect(p.items[1]).toMatchObject({ title: "Some cited-only title", year: "2024", venue: "" });
    expect(p.totalText).toContain("1,230");
    expect(p.blocked).toBe(false);
  });
  it("Google Scholar báo 0 kết quả -> noResults, không phải lỗi", () => {
    document.body.innerHTML = `
      <div id="gs_res_ccl"><div id="gs_res_ccl_mid">
        <div class="gs_med"><p>Tìm kiếm - <b>"agentic pull requests" "code churn" "test co-change"</b> - không phù hợp với bất kỳ bài viết nào được công bố kể từ năm <b>2023</b>.</p></div>
      </div></div>`;
    const p = readScholarPage();
    expect(p.items).toHaveLength(0);
    expect(p.noResults).toBe(true);
    expect(p.blocked).toBe(false);
  });
  it("Trang lạ không có kết quả cũng không có dấu hiệu 0 kết quả -> noResults = false", () => {
    document.body.innerHTML = `<div class="something-else">Hello</div>`;
    expect(readScholarPage().noResults).toBe(false);
  });
  it("ACM DL", () => {
    document.body.innerHTML = `
      <span class="hitsLength">37</span>
      <ul><li class="search__item issue-item-container">
        <div class="issue-item">
          <h5 class="issue-item__title"><a href="/doi/10.1145/3696630.3728544">Mutation-Guided LLM-based Test Generation at Meta</a></h5>
          <ul class="rlist--inline loa" aria-label="authors"><li><a><span>Christopher Foster</span></a>, </li><li><a><span>Abhishek Gulati</span></a></li></ul>
          <div class="issue-item__detail"><a class="epub-section__title">FSE Companion '25</a><span class="dot-separator"><span>June 2025</span></span></div>
          <div class="issue-item__abstract"><p>We present ACH.</p></div>
        </div>
      </li></ul>`;
    const p = readAcmPage();
    expect(p.items).toHaveLength(1);
    expect(p.items[0]).toMatchObject({ doi: "10.1145/3696630.3728544", authors: "Christopher Foster; Abhishek Gulati", year: "2025", abstract: "We present ACH.", venue: "FSE Companion '25" });
    expect(p.totalText).toBe("37");
  });
});
