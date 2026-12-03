import type { LabResult, Sex } from "../data";
import type { LabxOption, PreoLabItem } from "../report-template";

// ============================================================
// แปลงข้อมูลดิบจากตาราง MISW จริง → รูปแบบที่ระบบเราใช้ (ฟังก์ชันล้วน ไม่แตะ DB — ทดสอบได้)
// ความหมายของแต่ละช่องอ้างอิง docs/misw-data-dictionary.md (IT ยืนยันแล้ว)
// ============================================================

// ---- ชื่อรายการที่ส่งออกไป = "ตำแหน่งต้นทางใน MISW" ไม่ใช่ชื่อในรายงาน
//   lab.<รหัสแลป>:<รหัสย่อย>  เช่น lab.L01:BUN   (lab.code + รายการใน lab.lst)
//   reg.<ช่อง>               เช่น reg.wt, reg.bp_sys
// หน้าเว็บแปลงเป็นชื่อในรายงานตาม "ตั้งค่า Mapping MIS" (lib/mapping.ts → resolveMisItems)
// ⇒ แอดมินแก้รหัสในหน้า Mapping ได้เอง ไม่ต้องแก้โค้ด
export const labSource = (labCode: string, sub: string) => `lab.${labCode.trim()}:${sub.trim()}`;

// ---- เพศ: MISW เก็บตัวอักษรไทยตัวเดียว (ช / ญ) — รองรับรูปแบบอื่นไว้ด้วย
export function sexOf(v: unknown): Sex | undefined {
  const s = String(v ?? "").trim();
  if (/^(m|1|ช|ชาย|male)$/i.test(s)) return "ชาย";
  if (/^(f|2|ญ|หญิง|female)$/i.test(s)) return "หญิง";
  return undefined;
}

// ---- lab.lst / lab.rep คั่นด้วย ';' จับคู่ตามตำแหน่ง (ตรวจกับข้อมูลจริง txn 6615124)
//   lab.rep = "ผล;ผล;…|ช่วงปกติ;ช่วงปกติ;…" — ช่วงปกติหลัง '|' คือเกณฑ์ของ รพ. (เลือกตามเพศผู้ป่วยแล้ว)
//   รายการควบคุมใน lst ไม่ใช่ผลตรวจ: @Comment, @Approved, "<< ชื่อกลุ่ม >>...", "# REMARK"
//   @Approved มีค่า (OK/ok) = แล็บอนุมัติผลแถวนั้นแล้ว · rep = "Report PICTURE" = ผลเป็นรูป
const CONTROL = /^(@|<<|#)/;

export type LabCell = { code: string; value: string; ref: string };

export function splitLab(lst: unknown, rep: unknown): LabCell[] {
  const repS = String(rep ?? "");
  const bar = repS.indexOf("|");
  const values = (bar < 0 ? repS : repS.slice(0, bar)).split(";");
  const refs = bar < 0 ? [] : repS.slice(bar + 1).split(";");
  const out: LabCell[] = [];
  String(lst ?? "")
    .split(";")
    .forEach((c, i) => {
      const code = c.trim();
      if (code && !CONTROL.test(code)) out.push({ code, value: (values[i] ?? "").trim(), ref: (refs[i] ?? "").trim() });
    });
  return out;
}

// แถวที่ถูกยกเลิก (ทั้งแถวสั่งเดิมและแถวยกเลิก amt -1) ชื่อขึ้นต้น "*Cancel*"
export const isCancelled = (r: { name?: unknown }) => /^\*cancel\*/i.test(String(r.name ?? "").trim());

export type PreordLabRow = { txn: number; code: string; name: string | null; lst: string | null };

export function preoLabItems(rows: PreordLabRow[], labx: LabxOption[]): Map<number, PreoLabItem[]> {
  const keyOf = (code: string, item: string) => `${code.trim().toLowerCase()}:${item.trim().toLowerCase()}`;
  const byItem = new Map<string, LabxOption | null>();
  for (const entry of labx) {
    const key = keyOf(entry.code, entry.item);
    if (entry.ser > 0) byItem.set(key, byItem.has(key) ? null : entry);
  }

  const packages = new Map<number, Map<string, PreoLabItem>>();
  for (const row of rows) {
    const code = row.code.trim();
    if (!code || isCancelled(row)) continue;
    const items = packages.get(row.txn) ?? new Map<string, PreoLabItem>();
    packages.set(row.txn, items);
    for (const { code: name } of splitLab(row.lst, "")) {
      const key = keyOf(code, name);
      if (!items.has(key)) items.set(key, { code, name, labx: byItem.get(key) ?? null });
    }
  }

  return new Map([...packages].map(([txn, items]) => [txn, [...items.values()]]));
}

// สถานะอนุมัติของแถว: true/false ตาม @Approved · null = แถวนี้ไม่มีช่อง @Approved
export function labApproved(r: { lst?: unknown; rep?: unknown }): boolean | null {
  const repS = String(r.rep ?? "").trim();
  if (/^report picture$/i.test(repS)) return true;
  const names = String(r.lst ?? "").split(";");
  const i = names.findIndex((n) => /^@ap+r?oved/i.test(n.trim())); // MIS สะกด "@Appoved" ในบางกลุ่ม
  if (i < 0) return null;
  const bar = repS.indexOf("|");
  return !!(bar < 0 ? repS : repS.slice(0, bar)).split(";")[i]?.trim();
}

export type LabxRow = { title: string; item: string; name?: string; unit?: string; normal?: string; mnormal?: string; fnormal?: string };

// ค่าปกติจาก labx ตามเพศ: mnormal / fnormal ก่อน ถ้าว่างใช้ normal (ใช้เมื่อ lab.rep ไม่มีช่วงปกติ)
export function refOf(x: LabxRow | undefined, sex?: Sex): string {
  if (!x) return "";
  const bySex = sex === "ชาย" ? x.mnormal : sex === "หญิง" ? x.fnormal : undefined;
  return String(bySex?.trim() || x.normal?.trim() || "");
}

export type LabRow = { txn: number | string; code: string; name: string; lst: string; rep: string; date?: string; time?: string };

// แถว lab ของ visit เดียว → ผลแลป (เฉพาะรายการที่มีค่าแล้ว)
// labx จับคู่ด้วย title (= lab.code) + item (labx.code ว่างทุกแถวในข้อมูลจริง)
export function labResults(rows: LabRow[], labx: LabxRow[], sex?: Sex): LabResult[] {
  const xIndex = new Map(labx.map((x) => [`${String(x.title).trim()}:${String(x.item ?? "").trim()}`, x]));
  const out: LabResult[] = [];
  for (const r of rows) {
    if (isCancelled(r)) continue;
    for (const { code, value, ref } of splitLab(r.lst, r.rep)) {
      if (!value) continue; // ยังไม่มีผล
      const x = xIndex.get(`${String(r.code).trim()}:${code}`);
      out.push({
        group: String(r.name ?? "").trim() || "Lab",
        item: labSource(r.code, code),
        value,
        unit: String(x?.unit ?? "").replace(/\s*\*?\s*$/, "").trim(),
        ref: ref || refOf(x, sex), // เกณฑ์ของ รพ. ก่อน
        flag: "normal", // flag คำนวณใหม่ฝั่งเรา
      });
    }
  }
  return out;
}

// สรุปสถานะผลแลปของ visit — ครบเมื่อทุกแถว (ที่ไม่ถูกยกเลิก) แล็บอนุมัติแล้ว
// แถวที่ไม่มีช่อง @Approved ถือว่าครบเมื่อทุกรายการมีค่า
export function labStatus(rows: LabRow[]): { ordered: number; received: string[]; ready: boolean; lastAt?: string } {
  let ordered = 0;
  let allDone = true;
  const received: string[] = [];
  let lastAt: string | undefined;
  for (const r of rows) {
    if (isCancelled(r)) continue;
    const cells = splitLab(r.lst, r.rep);
    let filled = 0;
    for (const { code, value } of cells) {
      ordered++;
      if (value) {
        filled++;
        received.push(labSource(r.code, code));
      }
    }
    const approved = labApproved(r);
    if (approved === false || (approved === null && filled < cells.length)) allDone = false;
    const at = r.date ? `${String(r.date).slice(0, 10)} ${r.time ?? "00:00"}` : undefined;
    if (at && (!lastAt || at > lastAt)) lastAt = at;
  }
  return { ordered, received, ready: rows.some((r) => !isCancelled(r)) && allDone, lastAt };
}

// ---- Vital signs จากตาราง reg (รอบที่ 2 `*2` ใช้ถ้ามีค่า — วัดซ้ำ)
//   reg.bmi คำนวณจาก wt/under · reg.bp_sys / reg.bp_dia แยกจาก bp ("120/80")
export type RegVitals = { wt?: unknown; under?: unknown; bp?: unknown; bp2?: unknown; pulse?: unknown; pulse2?: unknown };

function num(v: unknown): number | undefined {
  const n = Number(String(v ?? "").trim());
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function vitalsFromReg(r: RegVitals): LabResult[] {
  const g = "Vital Signs";
  const out: LabResult[] = [];
  const add = (item: string, value: number | undefined, unit: string, digits = 0) => {
    if (value !== undefined) out.push({ group: g, item, value: value.toFixed(digits), unit, ref: "", flag: "normal" });
  };
  const wt = num(r.wt);
  const ht = num(r.under); // reg.under = ส่วนสูง (ซม.)
  add("reg.wt", wt, "kg", 1);
  add("reg.under", ht, "cm");
  if (wt && ht) add("reg.bmi", wt / (ht / 100) ** 2, "kg/m²", 1);
  const bp = /^\s*(\d{2,3})\s*\/\s*(\d{2,3})\s*$/.exec(String((String(r.bp2 ?? "").trim() || r.bp) ?? ""));
  if (bp) {
    add("reg.bp_sys", Number(bp[1]), "mmHg");
    add("reg.bp_dia", Number(bp[2]), "mmHg");
  }
  add("reg.pulse", num(r.pulse2) ?? num(r.pulse), "ครั้ง/นาที");
  return out;
}

// MISW reg.vn = ลำดับในวัน ("001") — ใช้เป็นลำดับคิว
export function queueOrder(vn: unknown): number {
  const n = parseInt(String(vn ?? ""), 10);
  return Number.isFinite(n) ? n : 0;
}
