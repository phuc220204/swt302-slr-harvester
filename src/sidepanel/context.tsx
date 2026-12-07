import { createContext, ReactNode, useCallback, useContext, useRef, useState } from "react";
import { RecordRow, SearchRun, todayIso } from "../core/schema";
import { Session, Settings, newId, useSession, useSettings } from "./store";

type Task = (signal: AbortSignal, progress: (m: string) => void) => Promise<string | void>;

interface Ctx {
  settings: Settings;
  setSettings: (fn: (s: Settings) => Settings) => void;
  session: Session;
  setSession: (fn: (s: Session) => Session) => void;
  ready: boolean;
  busy: boolean;
  progress: string;
  message: { kind: "ok" | "err"; text: string } | null;
  setMessage: (m: { kind: "ok" | "err"; text: string } | null) => void;
  run: (task: Task) => Promise<void>;
  stop: () => void;
  addRun: (run: Omit<SearchRun, "id" | "date" | "added">, rows: RecordRow[], countOnly?: boolean) => void;
}

const C = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error("no ctx");
  return c;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings, r1] = useSettings();
  const [session, setSession, r2] = useSession();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState<Ctx["message"]>(null);
  const ctl = useRef<AbortController | null>(null);

  const run = useCallback(async (task: Task) => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setBusy(true);
    setMessage(null);
    setProgress("Đang chạy…");
    try {
      const done = await task(c.signal, setProgress);
      if (done) setMessage({ kind: "ok", text: done });
    } catch (e) {
      const err = e as Error;
      setMessage({ kind: "err", text: err.name === "AbortError" ? "Đã dừng theo yêu cầu." : `Lỗi: ${err.message}` });
    } finally {
      setBusy(false);
      setProgress("");
    }
  }, []);

  const stop = useCallback(() => ctl.current?.abort(), []);

  const addRun = useCallback<Ctx["addRun"]>(
    (r, rows, countOnly) => {
      setSession((s) => ({
        ...s,
        records: countOnly ? s.records : [...s.records, ...rows],
        runs: [...s.runs, { ...r, id: newId(), date: todayIso(), added: countOnly ? 0 : rows.length, note: countOnly ? `${r.note} Chạy lại để kiểm (không thêm dòng).`.trim() : r.note }]
      }));
    },
    [setSession]
  );

  return (
    <C.Provider value={{ settings, setSettings, session, setSession, ready: r1 && r2, busy, progress, message, setMessage, run, stop, addRun }}>
      {children}
    </C.Provider>
  );
}
