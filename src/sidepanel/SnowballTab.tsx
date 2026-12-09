import { useMemo, useState } from "react";
import { dedupe } from "../core/dedup";
import { normalizeDoi, normalizeTitle } from "../core/normalize";
import { EXAMPLE_DOI } from "../core/rq";
import { RecordRow, todayIso } from "../core/schema";
import { fetchSnowball, SnowDir, SnowVia } from "../sources/snowball";
import { useApp } from "./context";

interface Pending {
  seed: string;
  dir: SnowDir;
  via: string;
  fetched: number;
  tooOld: number;
  dup: number;
  list: RecordRow[];
}

export function SnowballTab() {
  const { settings, session, setSession, busy, run } = useApp();
  const [seed, setSeed] = useState("");
  const [via, setVia] = useState<SnowVia>("s2");
  const [pending, setPending] = useState<Pending | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const current = useMemo(() => dedupe(session.records).rows, [session.records]);

  const go = (dir: SnowDir) =>
    run(async (signal, progress) => {
      const doi = normalizeDoi(seed);
      if (!doi) throw new Error("Nhập DOI của seed (dạng 10.xxxx/... hoặc link doi.org).");
      const res = await fetchSnowball(doi, dir, via, { openalex: settings.keys.openalex, s2: settings.keys.s2 }, todayIso(), signal, progress);
      const dois = new Set(current.map((r) => r.doi).filter(Boolean));
      const titles = new Set(current.map((r) => normalizeTitle(r.title)));
      let tooOld = 0;
      let dup = 0;
      const list: RecordRow[] = [];
      for (const r of res.candidates) {
        if (settings.fromYear && r.year && Number(r.year) < settings.fromYear) {
          tooOld++;
          continue;
        }
        if ((r.doi && dois.has(r.doi)) || titles.has(normalizeTitle(r.title))) {
          dup++;
          continue;
        }
        list.push(r);
      }
      setPending({ seed: doi, dir, via: res.via, fetched: res.candidates.length, tooOld, dup, list });
      setPicked(new Set());
      return `${dir === "back" ? "References" : "Citations"}: lấy ${res.candidates.length}, loại ${tooOld} bài trước ${settings.fromYear} (IC-Y), ${dup} bài đã có (EC-D). Còn ${list.length} bài để lướt tiêu đề.`;
    });

  const commit = () => {
    if (!pending) return;
    const rows = pending.list.filter((_, i) => picked.has(i));
    setSession((s) => ({
      ...s,
      records: [...s.records, ...rows],
      snowball: [
        ...s.snowball,
        { seedDoi: pending.seed, round: 1, direction: pending.dir === "back" ? "Lùi" : "Tiến", screened: pending.list.length, added: rows.length, finalIncluded: "", via: pending.via }
      ]
    }));
    setPending(null);
    setPicked(new Set());
  };

  return (
    <div className="stack">
      <p className="hint">
        Bước 7: chọn 1 seed (INCLUDE vòng 2, khớp ≥ 3/4 P/I/C/O, citation 10–200), chạy <b>một lượt</b> lùi + tiến. Bài trước năm {settings.fromYear} (IC-Y) và bài đã
        có trong bảng (EC-D) bị loại tự động. Lướt tiêu đề, tick bài liên quan rồi bấm Thêm. Dòng thêm vào có source = snowball-back / snowball-fwd và seed = DOI.
      </p>
      <label>
        DOI seed
        <input value={seed} onChange={(e) => setSeed(e.target.value)} placeholder={EXAMPLE_DOI} />
      </label>
      <label>
        Lấy qua
        <select value={via} onChange={(e) => setVia(e.target.value as SnowVia)}>
          <option value="s2">Semantic Scholar (theo hướng dẫn)</option>
          <option value="openalex">OpenAlex (dự phòng khi Semantic Scholar báo 429 mãi)</option>
        </select>
      </label>
      <div className="row">
        <button className="primary" disabled={busy || !!pending} onClick={() => void go("back")}>
          Lùi (References)
        </button>
        <button className="primary" disabled={busy || !!pending} onClick={() => void go("fwd")}>
          Tiến (Citations)
        </button>
      </div>

      {pending && (
        <fieldset>
          <legend>
            {pending.dir === "back" ? "References" : "Citations"} của {pending.seed}: {pending.list.length} bài để lướt
          </legend>
          <div className="row">
            <button className="link" onClick={() => setPicked(new Set(pending.list.map((_, i) => i)))}>
              chọn hết
            </button>
            <button className="link" onClick={() => setPicked(new Set())}>
              bỏ chọn
            </button>
          </div>
          <ul className="picklist">
            {pending.list.map((r, i) => (
              <li key={i}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={picked.has(i)}
                    onChange={(e) =>
                      setPicked((p) => {
                        const n = new Set(p);
                        if (e.target.checked) n.add(i);
                        else n.delete(i);
                        return n;
                      })
                    }
                  />
                  <span>
                    {r.title} <span className="hint">({r.year || "?"}{r.venue ? ` · ${r.venue}` : ""})</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="row">
            <button className="primary" onClick={commit}>
              Thêm {picked.size} bài vào bảng
            </button>
            <button onClick={() => setPending(null)}>Hủy</button>
          </div>
        </fieldset>
      )}

      <h3>Bảng snowballing</h3>
      <table className="runs">
        <thead>
          <tr>
            <th>Seed DOI</th>
            <th>Vòng</th>
            <th>Hướng</th>
            <th>Đã lướt</th>
            <th>Thêm vào 01</th>
            <th>Include cuối</th>
          </tr>
        </thead>
        <tbody>
          {session.snowball.map((s, i) => (
            <tr key={i}>
              <td>{s.seedDoi}</td>
              <td>{s.round}</td>
              <td>{s.direction}</td>
              <td>{s.screened}</td>
              <td>{s.added}</td>
              <td>
                <input
                  className="tiny"
                  value={s.finalIncluded}
                  onChange={(e) =>
                    setSession((x) => ({ ...x, snowball: x.snowball.map((y, j) => (j === i ? { ...y, finalIncluded: e.target.value } : y)) }))
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
