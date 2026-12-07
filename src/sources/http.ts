export class HttpError extends Error {
  constructor(
    message: string,
    public status: number,
    public url: string
  ) {
    super(message);
  }
}

export interface FetchOpts {
  headers?: Record<string, string>;
  method?: string;
  body?: string;
  timeoutMs?: number; // mặc định 20 giây như hướng dẫn
  maxRetries?: number; // số lần thử lại khi 429/5xx, có giới hạn
  signal?: AbortSignal;
  onWait?: (seconds: number, reason: string) => void;
}

export const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Đã dừng", "AbortError"));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new DOMException("Đã dừng", "AbortError"));
      },
      { once: true }
    );
  });

/** Ẩn API key trong URL khi hiện lỗi / ghi log. */
export function redactUrl(url: string): string {
  return url.replace(/([?&](api_key|apikey|key)=)[^&]+/gi, "$1***");
}

/**
 * fetch có timeout, thử lại có giới hạn khi 429 (đọc Retry-After) hoặc 5xx.
 * Lỗi khác dừng ngay và báo rõ: không bao giờ bỏ qua im lặng.
 */
export async function fetchText(url: string, o: FetchOpts = {}): Promise<string> {
  const timeoutMs = o.timeoutMs ?? 20000;
  const maxRetries = o.maxRetries ?? 5;
  for (let attempt = 0; ; attempt++) {
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    o.signal?.addEventListener("abort", onAbort, { once: true });
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(url, { method: o.method ?? "GET", headers: o.headers, body: o.body, signal: ctl.signal });
    } catch (e) {
      clearTimeout(timer);
      o.signal?.removeEventListener("abort", onAbort);
      if (o.signal?.aborted) throw new DOMException("Đã dừng", "AbortError");
      if (attempt < maxRetries) {
        const wait = 2 ** attempt * 2;
        o.onWait?.(wait, ctl.signal.aborted ? "quá 20 giây không phản hồi" : "lỗi mạng");
        await sleep(wait * 1000, o.signal);
        continue;
      }
      throw new HttpError(`Không kết nối được (${ctl.signal.aborted ? "timeout" : (e as Error).message})`, 0, redactUrl(url));
    }
    clearTimeout(timer);
    o.signal?.removeEventListener("abort", onAbort);
    if (res.ok) return res.text();
    const retriable = res.status === 429 || res.status >= 500;
    if (retriable && attempt < maxRetries) {
      const ra = Number(res.headers.get("retry-after"));
      const wait = Number.isFinite(ra) && ra > 0 ? Math.min(ra, 120) : Math.min(60, 2 ** attempt * 3) + Math.round(Math.random() * 3);
      o.onWait?.(wait, res.status === 429 ? "nguồn báo quá giới hạn tốc độ (429)" : `lỗi máy chủ ${res.status}`);
      await sleep(wait * 1000, o.signal);
      continue;
    }
    let body = "";
    try {
      body = (await res.text()).slice(0, 300);
    } catch {
      /* bỏ qua */
    }
    throw new HttpError(`HTTP ${res.status}${body ? `: ${body}` : ""}`, res.status, redactUrl(url));
  }
}

export async function fetchJson<T = unknown>(url: string, o: FetchOpts = {}): Promise<T> {
  const text = await fetchText(url, o);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(`Phản hồi không phải JSON: ${text.slice(0, 200)}`, 200, redactUrl(url));
  }
}

export interface Progress {
  (msg: string): void;
}
