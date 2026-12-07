import { useCallback, useEffect, useRef, useState } from "react";
import { RQ_SEARCH_STRING } from "../core/query";
import { DatabaseKey, SearchRun, SnowballEntry, StoredRow } from "../core/schema";

export interface Settings {
  person: string;
  database: DatabaseKey;
  fromYear: number;
  searchString: string;
  maxRecords: number;
  keys: { openalex: string; ieee: string; s2: string };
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
  fromYear: 2023,
  searchString: RQ_SEARCH_STRING,
  maxRecords: 2000,
  keys: { openalex: "", ieee: "", s2: "" }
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

export function useSettings() {
  return usePersisted<Settings>("slr_settings", DEFAULT_SETTINGS);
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
