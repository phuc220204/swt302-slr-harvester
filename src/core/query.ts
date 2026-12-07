// Phân tích search string dạng Boolean (AND / OR / NOT, ngoặc, "cụm từ") và chuyển cú pháp theo nguồn.

export type QNode =
  | { kind: "term"; text: string; phrase: boolean }
  | { kind: "and" | "or"; children: QNode[] }
  | { kind: "not"; child: QNode };

type Tok = { t: "(" | ")" | "AND" | "OR" | "NOT" } | { t: "TERM"; text: string; phrase: boolean };

export const RQ_SEARCH_STRING =
  '("AI-generated pull requests" OR "agentic pull requests" OR AIDev OR "coding agents") AND ("risk-based testing" OR "code churn" OR "change size" OR "test prioritization") AND ("test changes" OR "test co-change" OR "test frequency" OR "untested changes")';

function tokenize(s: string): Tok[] {
  const toks: Tok[] = [];
  const re = /\s*(?:(\()|(\))|"([^"]*)"|([^\s()"]+))/gy;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    if (m[0].trim() === "" && m.index >= s.length) break;
    if (m[1]) toks.push({ t: "(" });
    else if (m[2]) toks.push({ t: ")" });
    else if (m[3] !== undefined) toks.push({ t: "TERM", text: m[3].trim(), phrase: true });
    else if (m[4]) {
      const w = m[4];
      if (w === "AND" || w === "&&") toks.push({ t: "AND" });
      else if (w === "OR" || w === "||") toks.push({ t: "OR" });
      else if (w === "NOT" || w === "ANDNOT") {
        if (w === "ANDNOT") toks.push({ t: "AND" });
        toks.push({ t: "NOT" });
      } else toks.push({ t: "TERM", text: w, phrase: false });
    }
    if (re.lastIndex >= s.length) break;
  }
  return toks;
}

export function parseQuery(s: string): QNode {
  const toks = tokenize(s);
  let i = 0;
  const peek = () => toks[i];
  function parseOr(): QNode {
    const kids = [parseAnd()];
    while (peek()?.t === "OR") {
      i++;
      kids.push(parseAnd());
    }
    return kids.length === 1 ? kids[0] : { kind: "or", children: kids };
  }
  function parseAnd(): QNode {
    const kids = [parseNot()];
    for (;;) {
      const p = peek();
      if (!p || p.t === ")" || p.t === "OR") break;
      if (p.t === "AND") i++;
      kids.push(parseNot());
    }
    return kids.length === 1 ? kids[0] : { kind: "and", children: kids };
  }
  function parseNot(): QNode {
    if (peek()?.t === "NOT") {
      i++;
      return { kind: "not", child: parseNot() };
    }
    return parsePrimary();
  }
  function parsePrimary(): QNode {
    const p = peek();
    if (!p) throw new Error("Search string bị thiếu vế sau toán tử.");
    if (p.t === "(") {
      i++;
      const n = parseOr();
      if (peek()?.t !== ")") throw new Error("Search string thiếu dấu ngoặc đóng ).");
      i++;
      return n;
    }
    if (p.t === "TERM") {
      i++;
      return { kind: "term", text: p.text, phrase: p.phrase };
    }
    throw new Error(`Search string có toán tử đặt sai chỗ (${p.t}).`);
  }
  const root = parseOr();
  if (i < toks.length) throw new Error("Search string thừa dấu ngoặc đóng ) hoặc sai cú pháp.");
  return root;
}

interface Style {
  term: (t: { text: string; phrase: boolean }) => string;
  and: string;
  or: string;
  not: (inner: string) => string;
}

function render(n: QNode, st: Style, parent?: QNode["kind"]): string {
  if (n.kind === "term") return st.term(n);
  if (n.kind === "not") return st.not(render(n.child, st, "not"));
  const s = n.children.map((c) => render(c, st, n.kind)).join(n.kind === "and" ? st.and : st.or);
  return parent && parent !== n.kind ? `(${s})` : s;
}

const quote = (t: { text: string; phrase: boolean }) => (t.phrase || /[\s-]/.test(t.text) ? `"${t.text}"` : t.text);

/** Boolean chuẩn (IEEE Xplore, OpenAlex, ACM): giữ nguyên cấu trúc. */
export function toBoolean(s: string): string {
  return render(parseQuery(s), { term: quote, and: " AND ", or: " OR ", not: (x) => `NOT ${x}` });
}

/** Semantic Scholar /paper/search/bulk: + là AND, | là OR, - là NOT. */
export function toSemanticScholar(s: string): string {
  return render(parseQuery(s), { term: quote, and: " + ", or: " | ", not: (x) => `-${x}` });
}

/** arXiv API: all:"cụm từ", AND / OR / ANDNOT. */
export function toArxiv(s: string, field = "all"): string {
  const out = render(parseQuery(s), {
    term: (t) => `${field}:${quote(t)}`,
    and: " AND ",
    or: " OR ",
    not: (x) => `ANDNOT ${x}`
  });
  return out.replace(/ AND ANDNOT /g, " ANDNOT ");
}

/** Các khối OR ở cấp cao nhất (A AND B AND C -> [[a1,a2..],[b1..],[c1..]]). */
export function topBlocks(s: string): string[][] {
  const root = parseQuery(s);
  const blocks = root.kind === "and" ? root.children : [root];
  return blocks.map((b) => {
    if (b.kind === "term") return [b.text];
    if (b.kind === "or") return b.children.filter((c): c is Extract<QNode, { kind: "term" }> => c.kind === "term").map((c) => c.text);
    return [];
  });
}

/**
 * Chuỗi rút gọn cho Google Scholar / Semantic Scholar web: mỗi khối lấy 1 từ khóa, không ngoặc.
 * Lượt k lấy từ khóa thứ k của mỗi khối (vòng lại nếu khối ngắn hơn). Mặc định 5 lượt như hướng dẫn (4–5 lượt).
 */
export function shortStrings(s: string, runs = 5): string[] {
  const blocks = topBlocks(s).filter((b) => b.length);
  if (!blocks.length) return [];
  const n = Math.min(runs, Math.max(...blocks.map((b) => b.length)));
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    out.push(blocks.map((b) => `"${b[k % b.length]}"`).join(" "));
  }
  return [...new Set(out)];
}

export interface ShortGroup {
  label: string;
  strings: string[];
}

/**
 * Hai nhóm chuỗi rút gọn cho Google Scholar / Semantic Scholar:
 * "Đủ 3 khối" (P + I + O) và "Bỏ khối O" (dùng khi < 20 kết quả, theo hướng dẫn).
 */
export function shortStringGroups(s: string, runs = 5): ShortGroup[] {
  const groups: ShortGroup[] = [{ label: "Đủ các khối", strings: shortStrings(s, runs) }];
  const root = parseQuery(s);
  if (root.kind === "and" && root.children.length >= 3) {
    groups.push({ label: "Bỏ khối O (dùng khi < 20 kết quả)", strings: shortStrings(dropLastBlock(s), runs) });
  }
  return groups.filter((g) => g.strings.length);
}

/** Đưa chuỗi theo cú pháp riêng của nguồn (Semantic Scholar + | -, arXiv all:/ANDNOT) về Boolean để phân tích. */
export function toGenericBoolean(s: string): string {
  return s
    .replace(/\b(all|ti|abs|au):/g, "")
    .replace(/\bANDNOT\b/g, "AND NOT")
    .replace(/\s\+\s/g, " AND ")
    .replace(/\s\|\s/g, " OR ")
    .replace(/(^|[\s(])-(?=["\w(])/g, "$1NOT ");
}

/**
 * Mô tả số khối của chuỗi đã gửi so với search string của thẻ RQ (để ghi cột "Số khối" của search-log),
 * vd "3 khối (P·I·O)", "2 khối (bỏ khối O)", "4 khối (thêm: AIDev)", "2 khối, KHÔNG khớp thẻ RQ (thiếu khối P)".
 * Một khối của chuỗi gửi khớp khối j của thẻ RQ nếu mọi từ khóa của nó nằm trong khối j.
 */
export function describeBlocks(sent: string, original: string): { count: number | null; label: string; matchesRq: boolean } {
  let sentBlocks: string[][];
  let origBlocks: string[][];
  try {
    const root = parseQuery(toGenericBoolean(sent));
    if (root.kind === "or") {
      return { count: null, label: "Không chia khối AND (chuỗi dạng A OR B ở cấp ngoài cùng), KHÔNG khớp thẻ RQ", matchesRq: false };
    }
    sentBlocks = topBlocks(toGenericBoolean(sent));
    origBlocks = topBlocks(original);
  } catch {
    return { count: null, label: "?", matchesRq: false };
  }
  const names = origBlocks.length === 3 ? ["P", "I", "O"] : origBlocks.map((_, i) => String(i + 1));
  const lower = (a: string[]) => a.map((x) => x.toLowerCase());
  const used = new Set<number>();
  const extra: string[] = [];
  const widened: string[] = [];
  for (const b of sentBlocks) {
    const terms = lower(b);
    let j = origBlocks.findIndex((ob, k) => !used.has(k) && terms.length > 0 && terms.every((t) => lower(ob).includes(t)));
    if (j < 0) {
      j = origBlocks.findIndex((ob, k) => !used.has(k) && terms.some((t) => lower(ob).includes(t)));
      if (j >= 0) widened.push(names[j]);
    }
    if (j >= 0) used.add(j);
    else extra.push(b.join(" OR ") || "?");
  }
  const missing = names.filter((_, k) => !used.has(k));
  const n = sentBlocks.length;
  // Hướng dẫn cho phép: bỏ khối O (< 20 kết quả) và thêm khối tên dataset (> 500 kết quả).
  const onlyLastMissing = !missing.length || (missing.length === 1 && missing[0] === names[names.length - 1] && names.length > 1);
  if (!widened.length && onlyLastMissing) {
    const notes: string[] = [];
    if (missing.length) notes.push(`bỏ khối ${missing[0]}`);
    if (extra.length) notes.push(`thêm: ${extra.join("; ")}`);
    return { count: n, label: `${n} khối (${notes.length ? notes.join("; ") : names.join("·")})`, matchesRq: true };
  }
  const parts: string[] = [];
  if (missing.length) parts.push(`thiếu khối ${missing.join(", ")}`);
  if (widened.length) parts.push(`khối ${widened.join(", ")} có từ khóa ngoài thẻ`);
  if (extra.length) parts.push(`khối ngoài thẻ: ${extra.join("; ")}`);
  return { count: n, label: `${n} khối, KHÔNG khớp thẻ RQ (${parts.join("; ")})`, matchesRq: false };
}

/** Chuỗi bỏ khối cuối (gợi ý khi < 20 kết quả: bỏ khối O). */
export function dropLastBlock(s: string): string {
  const root = parseQuery(s);
  if (root.kind !== "and" || root.children.length < 2) return toBoolean(s);
  return render({ kind: "and", children: root.children.slice(0, -1) }, { term: quote, and: " AND ", or: " OR ", not: (x) => `NOT ${x}` });
}
