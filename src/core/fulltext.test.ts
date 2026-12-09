import { describe, expect, it } from "vitest";
import { arxivPdfFromDoi, fulltextLogLine, mergeLinks, needsFulltext, openAlexOaLinks, pdfFileName, titleKeyword, unpaywallLinks } from "./fulltext";

describe("full-text (Bước 5)", () => {
  it("chỉ lấy dòng INCLUDE / Unsure ở vòng 1", () => {
    expect(needsFulltext({ v1_decision: "INCLUDE" })).toBe(true);
    expect(needsFulltext({ v1_decision: " Unsure " })).toBe(true);
    expect(needsFulltext({ v1_decision: "EXCLUDE" })).toBe(false);
    expect(needsFulltext({ v1_decision: "" })).toBe(false);
  });
  it("tên file Author_Year_Keyword.pdf", () => {
    expect(pdfFileName({ authors: "Atieh Bakhshandeh; Abdalsamad Keramatfar", year: "2023", title: "Using ChatGPT as a Static Application Security Testing Tool" })).toBe(
      "Bakhshandeh_2023_ChatGPT.pdf"
    );
    expect(pdfFileName({ authors: "Nguyễn Đức", year: "", title: "A study of SAST" })).toBe("Duc_n.d_Study.pdf");
    expect(pdfFileName({ authors: "", year: "2024", title: "" })).toBe("Unknown_2024_Paper.pdf");
    expect(titleKeyword("On the Effectiveness of SpotBugs")).toBe("Effectiveness");
  });
  it("link bản mở: arXiv, OpenAlex, Unpaywall; bỏ trùng, PDF lên trước", () => {
    expect(arxivPdfFromDoi("10.48550/arXiv.2308.14434")).toEqual({ via: "arXiv", url: "https://arxiv.org/pdf/2308.14434", pdf: true });
    expect(arxivPdfFromDoi("10.1145/3832100")).toBeNull();
    const oa = openAlexOaLinks({ open_access: { is_oa: true, oa_url: "https://x.org/a" }, best_oa_location: { pdf_url: "https://x.org/a.pdf" } });
    expect(oa.map((l) => l.url)).toEqual(["https://x.org/a.pdf", "https://x.org/a"]);
    expect(openAlexOaLinks({ open_access: { is_oa: false, oa_url: null } })).toEqual([]);
    const up = unpaywallLinks({ is_oa: true, best_oa_location: { url_for_pdf: "https://x.org/a.pdf", url: "https://x.org/landing" } });
    expect(mergeLinks([...up, ...oa]).map((l) => [l.via, l.url])).toEqual([
      ["Unpaywall", "https://x.org/a.pdf"],
      ["Unpaywall", "https://x.org/landing"],
      ["OpenAlex", "https://x.org/a"]
    ]);
    expect(unpaywallLinks({ is_oa: false })).toEqual([]);
  });
  it("dòng log DOI | các cách đã thử | ngày", () => {
    expect(fulltextLogLine("10.1145/3832100", ["OpenAlex OA", "Unpaywall"], "2026-12-10")).toBe("10.1145/3832100 | OpenAlex OA; Unpaywall | 2026-12-10");
  });
});
