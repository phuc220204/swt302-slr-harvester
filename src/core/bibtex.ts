import { finalizeRow } from "./normalize";
import { makeRow, RecordRow } from "./schema";

export interface BibEntry {
  type: string;
  key: string;
  fields: Record<string, string>;
}

/** Parser BibTeX nhỏ: đủ cho file Export Citations của ACM và nút Cite của Google Scholar. */
export function parseBibtex(text: string): BibEntry[] {
  const entries: BibEntry[] = [];
  let i = 0;
  while (i < text.length) {
    const at = text.indexOf("@", i);
    if (at < 0) break;
    const open = text.slice(at).search(/[{(]/);
    if (open < 0) break;
    const type = text.slice(at + 1, at + open).trim().toLowerCase();
    let j = at + open + 1;
    if (!/^[a-z]+$/.test(type) || type === "comment" || type === "string" || type === "preamble") {
      i = skipBalanced(text, at + open);
      continue;
    }
    const comma = text.indexOf(",", j);
    if (comma < 0) break;
    const key = text.slice(j, comma).trim();
    j = comma + 1;
    const fields: Record<string, string> = {};
    // đọc các cặp name = value
    while (j < text.length) {
      while (j < text.length && /[\s,]/.test(text[j])) j++;
      if (text[j] === "}" || text[j] === ")") {
        j++;
        break;
      }
      const eq = text.indexOf("=", j);
      if (eq < 0) {
        j = text.length;
        break;
      }
      const name = text.slice(j, eq).trim().toLowerCase();
      j = eq + 1;
      while (/\s/.test(text[j])) j++;
      let value = "";
      // giá trị có thể nối bằng #
      for (;;) {
        if (text[j] === "{") {
          const end = skipBalanced(text, j);
          value += text.slice(j + 1, end - 1);
          j = end;
        } else if (text[j] === '"') {
          let k = j + 1;
          let depth = 0;
          while (k < text.length) {
            if (text[k] === "{") depth++;
            else if (text[k] === "}") depth--;
            else if (text[k] === '"' && depth === 0 && text[k - 1] !== "\\") break;
            k++;
          }
          value += text.slice(j + 1, k);
          j = k + 1;
        } else {
          const m = text.slice(j).match(/^[^,}\s#]+/);
          value += m ? m[0] : "";
          j += m ? m[0].length : 0;
        }
        while (/\s/.test(text[j])) j++;
        if (text[j] === "#") {
          j++;
          while (/\s/.test(text[j])) j++;
          continue;
        }
        break;
      }
      if (name) fields[name] = delatex(value);
    }
    entries.push({ type, key, fields });
    i = j;
  }
  return entries;
}

function skipBalanced(text: string, start: number): number {
  const open = text[start];
  const close = open === "(" ? ")" : "}";
  let depth = 0;
  for (let k = start; k < text.length; k++) {
    if (text[k] === open) depth++;
    else if (text[k] === close) {
      depth--;
      if (depth === 0) return k + 1;
    }
  }
  return text.length;
}

const ACCENTS: Record<string, string> = { "'": "́", "`": "̀", "^": "̂", '"': "̈", "~": "̃", "=": "̄", ".": "̇", c: "̧", v: "̌", u: "̆", H: "̋" };

/** Bỏ mã LaTeX thường gặp: {\'e} -> é, \& -> &, bỏ ngoặc nhọn. */
export function delatex(s: string): string {
  let out = s.replace(/\\([`'^"~=.]|[cvuH](?=[\s{]))\s*\{?\s*([A-Za-z])\}?/g, (_m, acc: string, ch: string) => (ch + (ACCENTS[acc] ?? "")).normalize("NFC"));
  out = out
    .replace(/\\(&|%|\$|#|_)/g, "$1")
    .replace(/\\textendash\s*|--/g, "–")
    .replace(/\\(emph|textit|textbf|textsc|mathrm|text)\s*\{([^{}]*)\}/g, "$2")
    .replace(/\\ss\b/g, "ß")
    .replace(/[{}]/g, "")
    .replace(/~/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}

/** "Last, First and Last2, First2" -> "First Last; First2 Last2". */
export function bibAuthors(raw: string): string {
  if (!raw) return "";
  return raw
    .split(/\s+and\s+/i)
    .map((a) => a.trim())
    .filter((a) => a && a.toLowerCase() !== "others")
    .map((a) => {
      const parts = a.split(",").map((p) => p.trim());
      return parts.length === 2 && parts[1] ? `${parts[1]} ${parts[0]}` : a;
    })
    .join("; ");
}

export function bibToRows(text: string, base: Partial<RecordRow>): RecordRow[] {
  return parseBibtex(text)
    .filter((e) => e.fields.title)
    .map((e) => {
      const f = e.fields;
      return finalizeRow(
        makeRow({
          ...base,
          title: f.title,
          authors: bibAuthors(f.author ?? ""),
          year: f.year ?? f.date ?? "",
          venue: f.journal || f.booktitle || f.series || f.publisher || f.howpublished || (f.eprint ? "arXiv preprint" : ""),
          doi: f.doi ?? "",
          abstract: f.abstract ?? "",
          url: f.url ?? (f.eprint && /arxiv/i.test(f.archiveprefix ?? f.journal ?? "") ? `https://arxiv.org/abs/${f.eprint}` : "")
        })
      );
    });
}
