import { CUSTOMERS, PACKAGES, generateResults, type LabResult } from "../data";
import type { MisQueueRow, MisSource } from "./types";

// ============================================================
// MIS จำลอง — ทำตัวเหมือน DB view จริง:
//   • คิววันนี้ 14 ราย · TXN 1–10 ผลครบ · TXN 11–14 ผลทยอยออก (ครบทีละรายทุก 2 นาที)
//   • จำลอง "LIS แก้ค่า" ได้ผ่าน amendMock() (ใช้ทดสอบการเทียบค่าก่อนแพทย์เซ็น)
// state เก็บบน globalThis — กัน dev hot-reload รีเซ็ต
// ============================================================

type MockState = { startedAt: number; amend: Record<string, Record<string, string>>; amendedAt: Record<string, string> };
const g = globalThis as unknown as { __misMock?: MockState };
const state: MockState = (g.__misMock ??= { startedAt: Date.now(), amend: {}, amendedAt: {} });

const VISITS_PER_DAY = 14;
const READY_UPFRONT = 10;
const READY_EVERY_MS = 2 * 60 * 1000;
const PKG_CYCLE = ["PKG-B", "PKG-A", "PKG-C", "PKG-B", "PKG-A"];

function vnOf(date: string, txn: number) {
  return `VN${date.replaceAll("-", "")}${String(txn).padStart(3, "0")}`;
}
function parseVn(vn: string): { date: string; txn: number } | null {
  const m = /^VN(\d{4})(\d{2})(\d{2})(\d{3})$/.exec(vn);
  return m ? { date: `${m[1]}-${m[2]}-${m[3]}`, txn: Number(m[4]) } : null;
}
function visit(date: string, txn: number) {
  const c = CUSTOMERS[(txn - 1) % CUSTOMERS.length];
  return { c, pkg: PKG_CYCLE[(txn - 1) % PKG_CYCLE.length] };
}
function isReady(txn: number) {
  if (txn <= READY_UPFRONT) return true;
  return Date.now() - state.startedAt >= (txn - READY_UPFRONT) * READY_EVERY_MS;
}
function rawResults(date: string, txn: number): LabResult[] {
  const { c, pkg } = visit(date, txn);
  const base = generateResults(`mis:${date}:${txn}:${c.hn}`, pkg);
  const over = state.amend[vnOf(date, txn)] ?? {};
  // ค่าดิบจาก MIS ยังไม่มี flag — ระบบเราคำนวณเองจาก mapping
  return base.map((r) => ({ ...r, value: over[r.item] ?? r.value, flag: "normal" as const }));
}

export const mockSource: MisSource = {
  name: "MIS (mock · จำลอง DB view)",
  async listQueue(date) {
    const rows: MisQueueRow[] = [];
    for (let txn = 1; txn <= VISITS_PER_DAY; txn++) {
      const { c, pkg } = visit(date, txn);
      const ready = isReady(txn);
      const total = PACKAGES.find((p) => p.id === pkg)?.groups.length ?? 0;
      const vn = vnOf(date, txn);
      rows.push({
        vn,
        date,
        txn,
        hn: c.hn,
        name: c.name,
        packageCode: pkg,
        companyId: c.companyId,
        resultsReady: ready,
        resultCount: ready ? total : Math.floor(total / 2),
        updatedAt: state.amendedAt[vn] ?? new Date(state.startedAt + (txn - 1) * 60000).toISOString(),
      });
    }
    return rows;
  },
  async getResults(vn) {
    const p = parseVn(vn);
    if (!p || p.txn < 1 || p.txn > VISITS_PER_DAY) return null;
    return { vn, items: rawResults(p.date, p.txn) };
  },
};

// จำลองว่า LIS แก้ค่าผลหลังเราดึงไปแล้ว — คืนรายการที่ถูกแก้
export function amendMock(vn: string): { item: string; from: string; to: string } | null {
  const p = parseVn(vn);
  if (!p) return null;
  const first = rawResults(p.date, p.txn).find((r) => /^[\d.,]+$/.test(r.value));
  if (!first) return null;
  const num = parseFloat(first.value.replace(/,/g, ""));
  const to = String(Math.round(num * 1.15 * 10) / 10);
  state.amend[vn] = { ...(state.amend[vn] ?? {}), [first.item]: to };
  state.amendedAt[vn] = new Date().toISOString();
  return { item: first.item, from: first.value, to };
}
