import { createHash } from "node:crypto";
import type { LabResult } from "../data";
import { mockSource } from "./mock";
import { mysqlSource } from "./mysql";
import type { MisQueueRow, MisResults } from "./types";
import { listCheckupPreoIds } from "../templates-db";

// ============================================================
// จุดเดียวที่ระบบอ่าน MIS (ฝั่ง server เท่านั้น)
// MIS_SOURCE=mysql → view จริงใน LAN · อย่างอื่น → mock
// คิวมี cache สั้น ๆ: เจ้าหน้าที่หลายคนเปิดหน้าคิวพร้อมกันก็ยิง DB รพ. แค่ครั้งเดียว/ช่วง
// ============================================================

export const QUEUE_CACHE_MS = 30_000;

export const mis = process.env.MIS_SOURCE === "mysql" ? mysqlSource : mockSource;

type Cache = Map<string, { at: number; rows: MisQueueRow[] }>;
const g = globalThis as unknown as { __misQueueCache?: Cache };
const cache: Cache = (g.__misQueueCache ??= new Map());

export async function getQueue(date: string, fresh = false): Promise<{ rows: MisQueueRow[]; at: number }> {
  const hit = cache.get(date);
  if (!fresh && hit && Date.now() - hit.at < QUEUE_CACHE_MS) return hit;
  const rows = await mis.listQueue(date, await listCheckupPreoIds());
  const entry = { at: Date.now(), rows };
  cache.set(date, entry);
  return entry;
}

// การจับคู่ชุดตรวจเปลี่ยน → คิวที่ cache ไว้ใช้ไม่ได้แล้ว
export function clearQueueCache() {
  cache.clear();
}

// hash เฉพาะค่าที่มีความหมายทางคลินิก (รายการ+ค่า+หน่วย) เรียงตามชื่อ — ลำดับแถวจาก DB ไม่มีผล
export function hashResults(items: LabResult[]): string {
  const norm = items
    .map((r) => [r.item, r.value.trim(), r.unit])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return createHash("sha256").update(JSON.stringify(norm)).digest("hex");
}

export async function getResults(vn: string): Promise<MisResults | null> {
  const r = await mis.getResults(vn);
  if (!r) return null;
  return { ...r, hash: hashResults(r.items), fetchedAt: new Date().toISOString() };
}

// วันที่ปัจจุบันตามเวลาไทย (yyyy-mm-dd)
export function todayTH(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}
