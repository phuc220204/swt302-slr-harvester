import { RecordRow } from "../core/schema";

export interface HarvestResult {
  rows: RecordRow[];
  reportedTotal: number | null;
  querySent: string; // đúng chuỗi đã gửi
  requestUrl: string; // URL đã gọi (đã ẩn key)
  note: string;
}

export interface HarvestCtx {
  signal?: AbortSignal;
  onProgress?: (msg: string) => void;
  maxRecords: number; // giới hạn an toàn
  retrievedDate: string;
}
