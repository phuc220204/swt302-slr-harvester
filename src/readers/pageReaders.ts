// Hai hàm dưới đây được chrome.scripting.executeScript chạy TRONG trang đang mở,
// chỉ khi người dùng bấm nút "Đọc trang đang xem". Chúng chỉ đọc DOM của trang hiện tại:
// không tự chuyển trang, không gửi request, không đụng tới captcha.
// Hai hàm phải tự chứa (không dùng biến/hàm ở ngoài) vì Chrome tuần tự hóa mã nguồn của hàm.

export interface RawItem {
  title: string;
  url: string;
  authors: string;
  venue: string;
  year: string;
  doi: string;
  abstract: string;
}

export interface PageReadResult {
  site: "scholar" | "acm" | "other";
  pageUrl: string;
  query: string;
  start: number;
  totalText: string;
  items: RawItem[];
  blocked: boolean; // trang captcha / chặn truy cập
  noResults: boolean; // trang kết quả hợp lệ nhưng nguồn báo 0 kết quả
  filters: string; // trường tìm + bộ lọc năm đọc từ URL trang (để ghi search-log)
}

export function readScholarPage(): PageReadResult {
  const txt = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
  const u = new URL(location.href);
  const blocked = !!document.querySelector("#gs_captcha_ccl, #recaptcha, form#captcha-form") || /sorry\/index/.test(location.pathname);
  const items: RawItem[] = [];
  document.querySelectorAll("#gs_res_ccl_mid .gs_ri, .gs_r .gs_ri").forEach((root) => {
    const h3 = root.querySelector("h3.gs_rt");
    if (!h3) return;
    const a = h3.querySelector("a");
    const clone = h3.cloneNode(true) as Element;
    clone.querySelectorAll(".gs_ctc, .gs_ctu, .gs_ct1, .gs_ct2").forEach((s) => s.remove());
    const title = txt(a) || txt(clone).replace(/^\[[^\]]+\]\s*/g, "");
    const meta = txt(root.querySelector(".gs_a"));
    const parts = meta.split(/\s+-\s+/);
    const authors = (parts[0] ?? "").replace(/…$/, "").trim();
    const mid = parts.length >= 3 ? parts[1] : parts.length === 2 && /\d{4}/.test(parts[1]) && /,/.test(parts[1]) ? parts[1] : "";
    const ym = (parts.slice(1).join(" - ").match(/\b(19|20)\d{2}\b/g) ?? []).pop() ?? "";
    const venue = mid.replace(/,?\s*\b(19|20)\d{2}\b\s*$/, "").replace(/…$/, "").trim();
    const href = a?.getAttribute("href") ?? "";
    const doiM = href.match(/10\.\d{4,9}\/[^\s?#&]+/);
    items.push({
      title,
      url: href ? new URL(href, location.href).href : "",
      authors,
      venue: /^\d{4}$/.test(venue) ? "" : venue,
      year: ym,
      doi: doiM ? doiM[0] : "",
      abstract: ""
    });
  });
  return {
    site: "scholar",
    pageUrl: location.href,
    query: u.searchParams.get("q") ?? "",
    start: Number(u.searchParams.get("start") ?? "0"),
    totalText: txt(document.querySelector("#gs_ab_md .gs_ab_mdw, #gs_ab_md")),
    items,
    blocked,
    filters: [
      u.searchParams.get("as_ylo") ? `năm ≥ ${u.searchParams.get("as_ylo")}` : "không lọc năm",
      u.searchParams.get("as_yhi") ? `năm ≤ ${u.searchParams.get("as_yhi")}` : "",
      u.searchParams.get("as_occt") === "title" ? "chỉ tìm trong tiêu đề" : ""
    ]
      .filter(Boolean)
      .join("; "),
    noResults:
      !blocked &&
      items.length === 0 &&
      (/did not match any articles|không phù hợp với bất kỳ bài viết nào|ne correspond à aucun article/i.test(txt(document.body)) ||
        !!document.querySelector("#gs_res_ccl, #gs_res_ccl_mid"))
  };
}

export function readAcmPage(): PageReadResult {
  const txt = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
  const u = new URL(location.href);
  const blocked = /just a moment|attention required/i.test(document.title) || !!document.querySelector("#challenge-form, .cf-challenge");
  const items: RawItem[] = [];
  const nodes = document.querySelectorAll("li.search__item, .issue-item-container, div.issue-item");
  const seen = new Set<string>();
  nodes.forEach((node) => {
    const a = node.querySelector(".issue-item__title a, h5 a[href*='/doi/'], h3 a[href*='/doi/']") as HTMLAnchorElement | null;
    if (!a) return;
    const href = a.getAttribute("href") ?? "";
    const doiM = href.match(/10\.\d{4,9}\/[^\s?#&]+/);
    const key = doiM ? doiM[0] : txt(a);
    if (seen.has(key)) return;
    seen.add(key);
    const authors = Array.from(node.querySelectorAll("ul[aria-label='authors'] li, .rlist--inline.loa li"))
      .map((li) => txt(li).replace(/,\s*$/, ""))
      .filter((s) => s && !/^\+?\s*\d+\s*$/.test(s) && !/^and$/i.test(s));
    const dateText = txt(node.querySelector(".bookPubDate, .dot-separator, .issue-item__detail"));
    const year = (dateText.match(/\b(19|20)\d{2}\b/) ?? [""])[0];
    items.push({
      title: txt(a),
      url: new URL(href, location.href).href,
      authors: authors.join("; "),
      venue: txt(node.querySelector(".epub-section__title, .issue-item__detail a")),
      year,
      doi: doiM ? doiM[0] : "",
      abstract: txt(node.querySelector(".issue-item__abstract"))
    });
  });
  return {
    site: "acm",
    pageUrl: location.href,
    query: u.searchParams.get("AllField") ?? u.searchParams.get("text1") ?? u.searchParams.get("fillQuickSearch") ?? "",
    start: Number(u.searchParams.get("startPage") ?? "0"),
    totalText: txt(document.querySelector(".hitsLength, .result__count")),
    items,
    blocked,
    filters: [
      u.searchParams.get("AllField") !== null
        ? `trường: AllField (Anywhere)${/\b(Title|Abstract|Keyword)\s*:/i.test(u.searchParams.get("AllField") ?? "") ? " có giới hạn trường trong chuỗi" : ""}`
        : u.searchParams.get("field1")
          ? `trường: ${u.searchParams.get("field1")}`
          : "",
      u.searchParams.get("AfterYear") ? `năm ≥ ${u.searchParams.get("AfterYear")}` : "không lọc năm",
      u.searchParams.get("BeforeYear") ? `năm ≤ ${u.searchParams.get("BeforeYear")}` : ""
    ]
      .filter(Boolean)
      .join("; "),
    noResults:
      !blocked &&
      items.length === 0 &&
      (/^0$/.test(txt(document.querySelector(".hitsLength"))) || /no results|returned no results|did not return any/i.test(txt(document.querySelector(".search-result, main, body"))))
  };
}
