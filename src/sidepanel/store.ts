import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_FROM_YEAR, LEGACY_FROM_YEARS, LEGACY_SEARCH_STRINGS, RQ_SEARCH_STRING } from "../core/rq";
import { DatabaseKey, SearchRun, SnowballEntry, StoredRow } from "../core/schema";

export interface Settings {
  person: string;
  database: DatabaseKey;
  fromYear: number;
  searchString: string;
  maxRecords: number;
  keys: { openalex: string; ieee: string; s2: string };
  /** Email gửi kèm khi gọi Unpaywall (bắt buộc theo điều khoản của Unpaywall); chỉ lưu trong trình duyệt. */
  unpaywallEmail: string;
}

export interface Session {
  records: StoredRow[]; // mọi bản ghi đã lấy (chưa bỏ trùng, có runId nội bộ); bỏ trùng làm lúc xem/xuất
  runs: SearchRun[];
  snowball: SnowballEntry[];
  enriched: number;
}

export const DEFAULT_SETTINGS: Settings = {
  person: "",
  database: "openalex",
  fromYear: DEFAULT_FROM_YEAR,
  searchString: RQ_SEARCH_STRING,
  maxRecords: 2000,
  keys: { openalex: "", ieee: "", s2: "" },
  unpaywallEmail: ""
};

export const EMPTY_SESSION: Session = { records: [], runs: [], snowball: [], enriched: 0 };

// chrome.storage.local trong extension; localStorage khi mở thử trang ngoài extension.
const hasChrome = typeof chrome !== "undefined" && !!chrome.storage?.local;

async function load<T>(key: string, fallback: T): Promise<T> {
  if (hasChrome) {
    const v = await chrome.storage.local.get(key);
    return (v[key] as T) ?? fallback;
  }
  const raw = localStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T) : fallback;
}

async function save<T>(key: string, value: T): Promise<void> {
  if (hasChrome) await chrome.storage.local.set({ [key]: value });
  else localStorage.setItem(key, JSON.stringify(value));
}

function usePersisted<T>(key: string, fallback: T): [T, (fn: (prev: T) => T) => void, boolean] {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);
  const latest = useRef(value);
  useEffect(() => {
    void load(key, fallback).then((v) => {
      const merged = (typeof fallback === "object" && !Array.isArray(fallback) ? { ...fallback, ...v } : v) as T;
      latest.current = merged;
      setValue(merged);
      setReady(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = useCallback(
    (fn: (prev: T) => T) => {
      const next = fn(latest.current);
      latest.current = next;
      setValue(next);
      void save(key, next);
    },
    [key]
  );
  return [value, update, ready];
}

/** Cài đặt lưu từ bản dùng cho đề trước: đổi chuỗi và IC-Y cũ sang đề hiện tại (giữ họ tên, nguồn, key). */
export function migrateSettings(s: Settings): Settings {
  const out = { ...s };
  if (LEGACY_SEARCH_STRINGS.includes(out.searchString)) out.searchString = RQ_SEARCH_STRING;
  if (LEGACY_FROM_YEARS.includes(out.fromYear)) out.fromYear = DEFAULT_FROM_YEAR;
  return out;
}

export function useSettings() {
  const [s, update, ready] = usePersisted<Settings>("slr_settings", DEFAULT_SETTINGS);
  const migrated = migrateSettings(s);
  useEffect(() => {
    if (ready && (migrated.searchString !== s.searchString || migrated.fromYear !== s.fromYear)) update(migrateSettings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  return [migrated, update, ready] as const;
}

export function useSession() {
  return usePersisted<Session>("slr_session", EMPTY_SESSION);
}

export function downloadText(filename: string, text: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function readFileText(file: File): Promise<string> {
  return file.text();
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** Xóa một lượt cùng mọi bản ghi lấy về trong lượt đó (bản ghi có runId của lượt). */
export function removeRunFromSession(s: Session, runId: string): Session {
  return { ...s, runs: s.runs.filter((r) => r.id !== runId), records: s.records.filter((r) => r.runId !== runId) };
}

/** Số bản ghi của một lượt còn trong phiên. */
export function countRunRecords(s: Session, runId: string): number {
  return s.records.reduce((n, r) => n + (r.runId === runId ? 1 : 0), 0);
}
