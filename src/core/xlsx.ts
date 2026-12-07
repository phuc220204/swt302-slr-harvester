import { strFromU8, unzipSync } from "fflate";

// Đọc file Excel (.xlsx) mà không cần thư viện lớn: giải nén bằng fflate, đọc XML bằng DOMParser.
// Chỉ lấy giá trị ô (chuỗi / số / công thức đã tính), bỏ định dạng.

export interface XlsxSheet {
  name: string;
  rows: string[][];
}

const NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

function parseXml(text: string): Document {
  return new DOMParser().parseFromString(text, "application/xml");
}

function byTag(root: Document | Element, tag: string): Element[] {
  const ns = Array.from(root.getElementsByTagNameNS(NS_MAIN, tag));
  return ns.length ? ns : Array.from(root.getElementsByTagName(tag));
}

/** "AB12" -> 27 (chỉ số cột tính từ 0). */
export function colIndex(ref: string): number {
  const letters = (ref.match(/^[A-Z]+/i)?.[0] ?? "A").toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Ghép mọi <t> trong một <si> / <is> (chuỗi có nhiều đoạn định dạng). */
function textOf(el: Element): string {
  return byTag(el, "t")
    .map((t) => t.textContent ?? "")
    .join("");
}

export function readXlsx(data: Uint8Array): XlsxSheet[] {
  const files = unzipSync(data);
  const get = (path: string) => (files[path] ? strFromU8(files[path]) : "");
  if (!files["xl/workbook.xml"]) throw new Error("Không phải file .xlsx hợp lệ (thiếu xl/workbook.xml).");

  const shared = get("xl/sharedStrings.xml") ? byTag(parseXml(get("xl/sharedStrings.xml")), "si").map(textOf) : [];

  const rels = new Map<string, string>();
  const relsXml = get("xl/_rels/workbook.xml.rels");
  if (relsXml) {
    for (const r of Array.from(parseXml(relsXml).getElementsByTagName("Relationship"))) {
      const target = r.getAttribute("Target") ?? "";
      rels.set(r.getAttribute("Id") ?? "", target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`);
    }
  }

  const wb = parseXml(get("xl/workbook.xml"));
  const sheets = byTag(wb, "sheet");
  return sheets.map((s, i) => {
    const rid = s.getAttribute("r:id") ?? s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? "";
    const path = rels.get(rid) ?? `xl/worksheets/sheet${i + 1}.xml`;
    const xml = get(path);
    const rows: string[][] = [];
    if (xml) {
      for (const row of byTag(parseXml(xml), "row")) {
        const out: string[] = [];
        let next = 0;
        for (const c of byTag(row, "c")) {
          const ref = c.getAttribute("r");
          const idx = ref ? colIndex(ref) : next;
          next = idx + 1;
          const t = c.getAttribute("t");
          const v = byTag(c, "v")[0]?.textContent ?? "";
          let val: string;
          if (t === "s") val = shared[Number(v)] ?? "";
          else if (t === "inlineStr") val = byTag(c, "is")[0] ? textOf(byTag(c, "is")[0]) : "";
          else if (t === "b") val = v === "1" ? "TRUE" : "FALSE";
          else val = v;
          while (out.length < idx) out.push("");
          out[idx] = val;
        }
        rows.push(out);
      }
    }
    return { name: s.getAttribute("name") ?? `Sheet${i + 1}`, rows };
  });
}

/** Bảng (dòng đầu = tiêu đề) -> header + các dòng dạng object, bỏ dòng trống. */
export function sheetToTable(rows: string[][]): { header: string[]; rows: Record<string, string>[] } {
  const nonEmpty = rows.filter((r) => r.some((c) => (c ?? "").trim() !== ""));
  const header = (nonEmpty.shift() ?? []).map((h) => (h ?? "").trim());
  return {
    header,
    rows: nonEmpty.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])))
  };
}
