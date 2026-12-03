import { CUSTOMERS, PACKAGES, generateResults, suggestPackage, type LabResult } from "../data";
import type { MisQueueRow, MisSource } from "./types";
import { DEFAULT_TOPICS } from "../report-template";

// ============================================================
// MIS จำลอง — ทำตัวเหมือน DB view จริง:
//   • คิววันนี้ 14 ราย · TXN 1–10 ผลแลปครบ · TXN 11–14 ผลทยอยออก (ครบทีละรายทุก 2 นาที)
//   • ผลที่ออกช้า (Pap smear / Mammogram) ยังไม่มา จนกว่าจะสั่ง arriveMock()
//     — MIS ถือว่าเคสนั้น "ยังไม่ครบ" แต่ระบบเราเริ่มงานได้ถ้าขาดแค่รายการที่ตามมาทีหลังได้
//   • TXN 13: MIS แจ้งว่าครบ แต่ไม่มี Uric Acid (จำลองข้อมูลผิดพลาดฝั่ง MIS)
//   • amendMock() จำลอง "LIS แก้ค่า" หลังเราดึงไปแล้ว
// state เก็บบน globalThis — กัน dev hot-reload รีเซ็ต
// ============================================================

type MockState = {
  startedAt: number;
  amend: Record<string, Record<string, string>>;
  amendedAt: Record<string, string>;
  arrived: Record<string, boolean>; // vn ที่ผลออกช้ามาแล้ว
};
const g = globalThis as unknown as { __misMock?: MockState };
const state: MockState = (g.__misMock ??= { startedAt: Date.now(), amend: {}, amendedAt: {}, arrived: {} });
state.arrived ??= {};

const VISITS_PER_DAY = 14;
const READY_UPFRONT = 10;
const READY_EVERY_MS = 2 * 60 * 1000;
const LATE_ITEMS = ["ตรวจคัดกรองมะเร็งปากมดลูก", "Mammogram"];
const MIS_BUG: Record<number, string> = { 13: "Uric Acid" };

function vnOf(date: string, txn: number) {
  return `VN${date.replaceAll("-", "")}${String(txn).padStart(3, "0")}`;
}
function parseVn(vn: string): { date: string; txn: number } | null {
  const m = /^VN(\d{4})(\d{2})(\d{2})(\d{3})$/.exec(vn);
  return m ? { date: `${m[1]}-${m[2]}-${m[3]}`, txn: Number(m[4]) } : null;
}
function visit(date: string, txn: number) {
  const c = CUSTOMERS[(txn - 1) % CUSTOMERS.length];
  // ทุกคิวที่ 5 เลือก All Day (ไม่งดอาหาร) — ที่เหลือตามอายุ/เพศ
  return { c, pkg: txn % 5 === 0 ? "CU-ALLDAY" : suggestPackage(c) };
}
function labDone(txn: number) {
  if (txn <= READY_UPFRONT) return true;
  return Date.now() - state.startedAt >= (txn - READY_UPFRONT) * READY_EVERY_MS;
}
// ผลที่มีใน MIS ตอนนี้ (ตัดรายการที่ยังไม่ออก)
function rawResults(date: string, txn: number): LabResult[] {
  const { c, pkg } = visit(date, txn);
  const vn = vnOf(date, txn);
  const all = generateResults(`mis:${date}:${txn}:${c.hn}`, pkg, undefined, c.gender);
  const over = state.amend[vn] ?? {};
  const groups = [...new Set(all.map((r) => r.group))];
  const lateGroups = new Set(groups.slice(Math.ceil(groups.length / 2))); // แลปยังไม่เสร็จ = ครึ่งหลังยังไม่มา
  return all
    .filter((r) => labDone(txn) || !lateGroups.has(r.group))
    .filter((r) => state.arrived[vn] || !LATE_ITEMS.includes(r.item))
    .filter((r) => MIS_BUG[txn] !== r.item)
    .map((r) => ({ ...r, value: over[r.item] ?? r.value, flag: "normal" as const })); // flag คำนวณฝั่งเรา
}
function expectedCount(pkg: string) {
  return PACKAGES.find((p) => p.id === pkg)?.items?.length ?? 0;
}

// labx จำลอง = รายการแล็บในหัวข้อตั้งต้น
const MOCK_LABX = DEFAULT_TOPICS.flatMap((t) => t.items)
  .filter((i) => i.source === "lab" && i.ser != null)
  .map((i) => ({ code: i.code, group: i.code === "L03" ? "Chemistry" : "Serology 1", ser: i.ser as number, item: i.name, unit: "" }));

// แพ็กเกจจำลองทำตัวเป็นชุดตรวจ preo: preo.txn = 9000 + ลำดับใน PACKAGES
const mockPreoTxn = (pkg: string) => 9000 + PACKAGES.findIndex((p) => p.id === pkg);

export const mockSource: MisSource = {
  name: "MIS (mock · จำลอง)",
  async findPreosByCode(code) {
    return PACKAGES.filter((p) => p.id.toLowerCase() === code.toLowerCase())
      .map((p) => ({ preoTxn: mockPreoTxn(p.id), preoCode: p.id, preoName: p.name }));
  },
  async listPreoLabItems() {
    return new Map();
  },
  async listLabx() {
    return MOCK_LABX;
  },
  async listQueue(date, checkupPreos) {
    const rows: MisQueueRow[] = [];
    const ok = new Set(checkupPreos);
    for (let txn = 1; txn <= VISITS_PER_DAY; txn++) {
      const { c, pkg } = visit(date, txn);
      if (!ok.has(mockPreoTxn(pkg))) continue; // ชุดที่ยังไม่จับคู่เป็นตรวจสุขภาพ ไม่เข้าคิว
      const vn = vnOf(date, txn);
      const items = rawResults(date, txn).map((r) => r.item);
      rows.push({
        vn,
        date,
        txn,
        hn: c.hn,
        name: c.name,
        sex: c.gender,
        packageCode: pkg,
        preoTxns: [mockPreoTxn(pkg)],
        companyId: c.companyId,
        // MIS ถือว่าครบเมื่อผลออกครบตามที่สั่ง (TXN 13 คือ bug: แจ้งครบทั้งที่ขาด)
        resultsReady: MIS_BUG[txn] ? true : items.length >= expectedCount(pkg),
        resultCount: items.length,
        receivedItems: items,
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
  async receivedItems(vns) {
    const out: Record<string, string[]> = {};
    for (const vn of vns) {
      const p = parseVn(vn);
      out[vn] = p ? rawResults(p.date, p.txn).map((r) => r.item) : [];
    }
    return out;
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

// จำลองว่าผลที่ออกช้า (Pap smear / Mammogram) มาถึง MIS แล้ว
export function arriveMock(vn: string): boolean {
  if (!parseVn(vn)) return false;
  state.arrived[vn] = true;
  state.amendedAt[vn] = new Date().toISOString();
  return true;
}
