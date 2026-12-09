import { useState } from "react";
import { DATABASES } from "../core/schema";
import { CleanTab } from "./CleanTab";
import { CollectTab } from "./CollectTab";
import { AppProvider, useApp } from "./context";
import { ExportTab } from "./ExportTab";
import { FulltextTab } from "./FulltextTab";
import { MergeTab } from "./MergeTab";
import { SettingsTab } from "./SettingsTab";
import { SnowballTab } from "./SnowballTab";

const TABS = [
  ["setup", "1. Thiết lập"],
  ["collect", "2. Thu thập"],
  ["clean", "3. Làm sạch"],
  ["export", "4. Xuất"],
  ["full", "5. Full-text"],
  ["snow", "6. Snowball"],
  ["merge", "Gộp nhóm"]
] as const;

type TabKey = (typeof TABS)[number][0];

function Shell() {
  const { ready, busy, progress, message, setMessage, stop, settings, session } = useApp();
  const [tab, setTab] = useState<TabKey>(() => (settings.person ? "collect" : "setup"));
  if (!ready) return <p className="pad">Đang tải…</p>;
  return (
    <div className="app">
      <header>
        <div className="title">
          SLR Harvester <span className="hint">· {DATABASES[settings.database]} · {session.records.length} bản ghi</span>
        </div>
        <nav>
          {TABS.map(([k, label]) => (
            <button key={k} className={tab === k ? "tab active" : "tab"} onClick={() => {
                setTab(k);
                if (!busy) setMessage(null);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      {(busy || message) && (
        <div className={`status ${message?.kind === "err" ? "err" : ""}`}>
          {busy ? (
            <>
              <span className="spin" /> {progress}{" "}
              <button className="link" onClick={stop}>
                Dừng
              </button>
            </>
          ) : (
            <>
              {message?.text}{" "}
              <button className="link" onClick={() => setMessage(null)}>
                ×
              </button>
            </>
          )}
        </div>
      )}
      <main className="pad">
        {tab === "setup" && <SettingsTab />}
        {tab === "collect" && <CollectTab />}
        {tab === "clean" && <CleanTab />}
        {tab === "snow" && <SnowballTab />}
        {tab === "export" && <ExportTab />}
        {tab === "full" && <FulltextTab />}
        {tab === "merge" && <MergeTab />}
      </main>
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
