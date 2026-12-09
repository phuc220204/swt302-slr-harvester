import { parseQuery, RQ_SEARCH_STRING } from "../core/query";
import { RQ_CODE, RQ_TITLE } from "../core/rq";
import { DATABASES, DatabaseKey } from "../core/schema";
import { useApp } from "./context";

const OWNERS: Record<DatabaseKey, string> = {
  ieee: "Yến Nhi",
  acm: "Phương",
  openalex: "Tùng",
  s2: "Khoa",
  scholar: "Phúc",
  arxiv: "(tùy chọn)"
};

export function SettingsTab() {
  const { settings: s, setSettings } = useApp();
  let parseError = "";
  try {
    parseQuery(s.searchString);
  } catch (e) {
    parseError = (e as Error).message;
  }
  return (
    <div className="stack">
      <p className="hint">
        Đề: <b>{RQ_CODE}</b> · {RQ_TITLE}
      </p>
      <label>
        Họ tên (ghi vào search-log)
        <input value={s.person} placeholder="vd: Mạc Minh Tùng" onChange={(e) => setSettings((x) => ({ ...x, person: e.target.value }))} />
      </label>
      <label>
        Nguồn phụ trách
        <select value={s.database} onChange={(e) => setSettings((x) => ({ ...x, database: e.target.value as DatabaseKey }))}>
          {(Object.keys(DATABASES) as DatabaseKey[]).map((k) => (
            <option key={k} value={k}>
              {DATABASES[k]} — {OWNERS[k]}
            </option>
          ))}
        </select>
      </label>
      <div className="row">
        <label>
          IC-Y: năm xuất bản từ
          <input type="number" min={1990} max={2100} value={s.fromYear} onChange={(e) => setSettings((x) => ({ ...x, fromYear: Number(e.target.value) || 0 }))} />
        </label>
        <label>
          Giới hạn bản ghi / lượt
          <input type="number" min={50} max={10000} step={50} value={s.maxRecords} onChange={(e) => setSettings((x) => ({ ...x, maxRecords: Number(e.target.value) || 2000 }))} />
        </label>
      </div>
      <label>
        Search string (String A, lấy từ thẻ RQ)
        <textarea rows={6} value={s.searchString} onChange={(e) => setSettings((x) => ({ ...x, searchString: e.target.value }))} />
      </label>
      {parseError && <p className="err">{parseError}</p>}
      {s.searchString !== RQ_SEARCH_STRING && (
        <button className="link" onClick={() => setSettings((x) => ({ ...x, searchString: RQ_SEARCH_STRING }))}>
          Khôi phục search string gốc của thẻ RQ
        </button>
      )}

      <h3>API key (không bắt buộc)</h3>
      <p className="hint">
        Key chỉ lưu trong trình duyệt của bạn (chrome.storage.local). <b>Không</b> dán key vào repo, báo cáo, prompt AI hay ảnh chụp màn hình.
      </p>
      <label>
        OpenAlex API key — lấy miễn phí tại openalex.org/settings/api (không có key vẫn chạy được nhưng dùng chung hạn mức theo IP)
        <input type="password" autoComplete="off" value={s.keys.openalex} onChange={(e) => setSettings((x) => ({ ...x, keys: { ...x.keys, openalex: e.target.value.trim() } }))} />
      </label>
      <label>
        IEEE Xplore API key — đăng ký miễn phí tại developer.ieee.org (không có key thì dùng Export CSV)
        <input type="password" autoComplete="off" value={s.keys.ieee} onChange={(e) => setSettings((x) => ({ ...x, keys: { ...x.keys, ieee: e.target.value.trim() } }))} />
      </label>
      <label>
        Semantic Scholar API key — tùy chọn, xin tại semanticscholar.org/product/api (không có key hay bị 429, công cụ tự chờ rồi thử lại)
        <input type="password" autoComplete="off" value={s.keys.s2} onChange={(e) => setSettings((x) => ({ ...x, keys: { ...x.keys, s2: e.target.value.trim() } }))} />
      </label>
      <label>
        Email cho Unpaywall (tab Full-text) — Unpaywall yêu cầu gửi kèm email của người dùng; không cần đăng ký
        <input type="email" autoComplete="off" value={s.unpaywallEmail} onChange={(e) => setSettings((x) => ({ ...x, unpaywallEmail: e.target.value.trim() }))} />
      </label>
    </div>
  );
}
