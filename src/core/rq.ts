// Mọi thông tin gắn với RQ đã đăng ký nằm ở file này. Đổi đề thì chỉ sửa file này (và README/hướng dẫn).

/** Mã thẻ RQ trong tab Đăng ký RQ. */
export const RQ_CODE = "SP27-W3-01";

/** Tên đề rút gọn (hiện trên giao diện). */
export const RQ_TITLE = "SpotBugs + Find Security Bugs so với Semgrep trên OWASP Benchmark";

/** String A của thẻ RQ: (P) AND (I) AND (O). C (Semgrep) nằm trong khối I bằng OR vì RQ so sánh X với Y. */
export const RQ_SEARCH_STRING =
  '("OWASP Benchmark" OR "static application security testing" OR SAST OR "vulnerability detection") AND (SpotBugs OR "Find Security Bugs" OR FindSecBugs OR Semgrep) AND (precision OR recall OR "F1" OR "false positive")';

/** Tên dataset: thêm làm khối thứ 4 khi nguồn báo > 500 kết quả (RBL-1 Bước 2). */
export const DATASET_TERM = "OWASP Benchmark";

/**
 * IC-Y đã chốt trong team-synthesis/ie_criteria.md: 2018 (SpotBugs thay FindBugs cuối 2017;
 * prior work SAST trên OWASP Benchmark từ 2018; OpenAlex ≥ 2018 ra 701 so với 680 khi ≥ 2020).
 */
export const DEFAULT_FROM_YEAR = 2018;

/** DOI các bài nền trên thẻ RQ (19/20 bài có DOI; bài "Vulnerability Localization Benchmark" chỉ có link Semantic Scholar). */
export const RQ_SEED_DOIS = [
  "10.1145/3727967.3756838",
  "10.1109/icdca69396.2026.11620226",
  "10.48550/arXiv.2308.14434",
  "10.48550/arxiv.2405.17238",
  "10.1145/3832100",
  "10.1109/icccbda69573.2026.11676517",
  "10.1109/icitri67507.2025.11232802",
  "10.48550/arxiv.2610.28802",
  "10.1109/icsme67971.2026.00058",
  "10.48550/arxiv.2611.17123",
  "10.1609/aaaiss.v10i1.43533",
  "10.1109/access.2026.3676577",
  "10.4230/oasics.icpec.2025.4",
  "10.5753/sast.2026.31302",
  "10.48175/ijarsct-40460",
  "10.1109/svcc65277.2025.11133632",
  "10.21203/rs.3.rs-10897881/v1",
  "10.28925/2663-4023.2026.32.1165",
  "10.51583/ijltemas.2026.150600175"
] as const;

/** DOI ví dụ cho ô nhập (một bài nền trên thẻ RQ). */
export const EXAMPLE_DOI = "10.48550/arxiv.2308.14434";

/** Chuỗi và năm của đề trước: dùng để đổi cài đặt cũ đã lưu trong trình duyệt sang đề hiện tại. */
export const LEGACY_SEARCH_STRINGS = [
  '("AI-generated pull requests" OR "agentic pull requests" OR AIDev OR "coding agents") AND ("risk-based testing" OR "code churn" OR "change size" OR "test prioritization") AND ("test changes" OR "test co-change" OR "test frequency" OR "untested changes")'
];
export const LEGACY_FROM_YEARS = [2023];
