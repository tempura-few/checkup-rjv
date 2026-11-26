import type { LabResult, Sex } from "../data";

// ============================================================
// แปลงข้อมูลดิบจากตาราง MISW จริง → รูปแบบที่ระบบเราใช้ (ฟังก์ชันล้วน ไม่แตะ DB — ทดสอบได้)
// ความหมายของแต่ละช่องอ้างอิง docs/misw-data-dictionary.md (IT ยืนยันแล้ว)
// ============================================================

// ---- รหัสรายการย่อยใน lab.lst → ชื่อรายการในระบบเรา (ชื่อเดียวกับหน้า Mapping)
// 🟡 สมมติจากชื่อรายการทั่วไป — ต้องเทียบกับ labx.code จริงเมื่อได้ต่อ DB
// key ใส่ได้ 2 แบบ: "BUN" (ทุกรหัสแลป) หรือ "L01:BUN" (เฉพาะรหัสแลปนั้น — ใช้ก่อน)
// รายการที่ไม่อยู่ในนี้ จะใช้ labx.name (หรือรหัสย่อย) เป็นชื่อแทน
export const MISW_ITEM_MAP: Record<string, string> = {
  BUN: "BUN",
  Cr: "Creatinine",
  CR: "Creatinine",
  LDL: "LDL",
  HDL: "HDL",
  CHOL: "Total Cholesterol",
  TG: "Triglyceride",
  SGOT: "SGOT (AST)",
  AST: "SGOT (AST)",
  SGPT: "SGPT (ALT)",
  ALT: "SGPT (ALT)",
  UA: "Uric Acid",
  URIC: "Uric Acid",
  HBA1C: "HbA1c",
  Hb: "Hemoglobin",
  HB: "Hemoglobin",
  WBC: "WBC",
  PLT: "Platelet",
};

// ---- เพศ: MISW เก็บตัวอักษรไทยตัวเดียว (ช / ญ) — รองรับรูปแบบอื่นไว้ด้วย
export function sexOf(v: unknown): Sex | undefined {
  const s = String(v ?? "").trim();
  if (/^(m|1|ช|ชาย|male)$/i.test(s)) return "ชาย";
  if (/^(f|2|ญ|หญิง|female)$/i.test(s)) return "หญิง";
  return undefined;
}

// ---- lab.lst / lab.rep คั่นด้วย ';' จับคู่ตามลำดับ เช่น "BUN;Cr;LDL" + "10;15;115"
export function splitLab(lst: unknown, rep: unknown): { code: string; value: string }[] {
  const codes = String(lst ?? "").split(";");
  const values = String(rep ?? "").split(";");
  const out: { code: string; value: string }[] = [];
  codes.forEach((c, i) => {
    const code = c.trim();
    if (code) out.push({ code, value: (values[i] ?? "").trim() });
  });
  return out;
}

export type LabxRow = { title: string; code: string; name?: string; unit?: string; normal?: string; mnormal?: string; fnormal?: string };

// ชื่อรายการในระบบเรา จากรหัสแลป (lab.code) + รหัสย่อย (lab.lst)
export function itemName(labCode: string, sub: string, x?: LabxRow): string {
  return MISW_ITEM_MAP[`${labCode}:${sub}`] ?? MISW_ITEM_MAP[sub] ?? (x?.name?.trim() || sub);
}

// ค่าปกติตามเพศ: mnormal / fnormal ก่อน ถ้าว่างใช้ normal
export function refOf(x: LabxRow | undefined, sex?: Sex): string {
  if (!x) return "";
  const bySex = sex === "ชาย" ? x.mnormal : sex === "หญิง" ? x.fnormal : undefined;
  return String(bySex?.trim() || x.normal?.trim() || "");
}

export type LabRow = { txn: number | string; code: string; name: string; lst: string; rep: string; date?: string; time?: string };

// แถว lab ของ visit เดียว → ผลแลป (เฉพาะรายการที่มีค่าแล้ว)
export function labResults(rows: LabRow[], labx: LabxRow[], sex?: Sex): LabResult[] {
  const xIndex = new Map(labx.map((x) => [`${x.title}:${x.code}`, x]));
  const out: LabResult[] = [];
  for (const r of rows) {
    for (const { code, value } of splitLab(r.lst, r.rep)) {
      if (!value) continue; // ยังไม่มีผล
      const x = xIndex.get(`${r.code}:${code}`);
      out.push({
        group: String(r.name ?? "").trim() || "Lab",
        item: itemName(r.code, code, x),
        value,
        unit: String(x?.unit ?? "").trim(),
        ref: refOf(x, sex),
        flag: "normal", // flag คำนวณใหม่ฝั่งเราตาม mapping
      });
    }
  }
  return out;
}

// สรุปสถานะผลแลปของ visit (MISW ไม่มีช่อง "reported" ในตาราง lab — ถือว่าครบเมื่อทุกรายการย่อยมีค่า)
export function labStatus(rows: LabRow[]): { ordered: number; received: string[]; ready: boolean; lastAt?: string } {
  let ordered = 0;
  const received: string[] = [];
  let lastAt: string | undefined;
  for (const r of rows) {
    for (const { code, value } of splitLab(r.lst, r.rep)) {
      ordered++;
      if (value) received.push(itemName(r.code, code));
    }
    const at = r.date ? `${String(r.date).slice(0, 10)} ${r.time ?? "00:00"}` : undefined;
    if (at && (!lastAt || at > lastAt)) lastAt = at;
  }
  return { ordered, received, ready: ordered > 0 && received.length === ordered, lastAt };
}

// ---- Vital signs จากตาราง reg (รอบที่ 2 `*2` ใช้ถ้ามีค่า — วัดซ้ำ)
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
  add("น้ำหนัก", wt, "kg", 1);
  add("ส่วนสูง", ht, "cm");
  if (wt && ht) add("BMI", wt / (ht / 100) ** 2, "kg/m²", 1);
  const bp = /^\s*(\d{2,3})\s*\/\s*(\d{2,3})\s*$/.exec(String((String(r.bp2 ?? "").trim() || r.bp) ?? ""));
  if (bp) {
    add("ความดันตัวบน (SBP)", Number(bp[1]), "mmHg");
    add("ความดันตัวล่าง (DBP)", Number(bp[2]), "mmHg");
  }
  add("ชีพจร", num(r.pulse2) ?? num(r.pulse), "ครั้ง/นาที");
  return out;
}

// MISW reg.vn = ลำดับในวัน ("001") — ใช้เป็นลำดับคิว
export function queueOrder(vn: unknown): number {
  const n = parseInt(String(vn ?? ""), 10);
  return Number.isFinite(n) ? n : 0;
}
