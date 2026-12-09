import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, migrateSettings } from "../sidepanel/store";
import { topBlocks } from "./query";
import { DATASET_TERM, DEFAULT_FROM_YEAR, LEGACY_SEARCH_STRINGS, RQ_SEARCH_STRING, RQ_SEED_DOIS } from "./rq";

describe("đề W3-01", () => {
  it("String A có đủ 3 khối P, I, O; tên dataset nằm trong khối P", () => {
    const b = topBlocks(RQ_SEARCH_STRING);
    expect(b).toHaveLength(3);
    expect(b[0]).toContain(DATASET_TERM);
    expect(b[1]).toEqual(expect.arrayContaining(["SpotBugs", "Semgrep"]));
  });
  it("DOI bài nền không trùng nhau", () => {
    const lower = RQ_SEED_DOIS.map((d) => d.toLowerCase());
    expect(new Set(lower).size).toBe(lower.length);
  });
  it("cài đặt đã lưu của đề trước được đổi sang đề hiện tại, giữ họ tên và key", () => {
    const old = { ...DEFAULT_SETTINGS, person: "Tùng", fromYear: 2023, searchString: LEGACY_SEARCH_STRINGS[0], keys: { openalex: "k", ieee: "", s2: "" } };
    const m = migrateSettings(old);
    expect(m).toMatchObject({ person: "Tùng", fromYear: DEFAULT_FROM_YEAR, searchString: RQ_SEARCH_STRING, keys: { openalex: "k" } });
  });
  it("chuỗi và năm người dùng tự chỉnh thì giữ nguyên", () => {
    const own = { ...DEFAULT_SETTINGS, fromYear: 2020, searchString: `${RQ_SEARCH_STRING} AND "${DATASET_TERM}"` };
    expect(migrateSettings(own)).toEqual(own);
  });
});
