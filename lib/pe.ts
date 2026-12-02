import type { LabResult } from "./data";

// ============================================================
// การตรวจร่างกายโดยแพทย์ — แพทย์บันทึกในระบบเรา (ไม่ได้มาจาก MIS)
// แต่ละระบบ: ปกติ / ผิดปกติ (+ สิ่งที่พบ) · มีปุ่ม "ปกติทั้งหมด" · การวินิจฉัย
// ============================================================

export const PE_ITEM = "ตรวจร่างกายโดยแพทย์";

export const PE_SYSTEMS = [
  "ลักษณะทั่วไป",
  "ผิวหนัง",
  "ศีรษะ ตา หู คอ จมูก",
  "ต่อมน้ำเหลือง / ต่อมไทรอยด์",
  "หัวใจ",
  "ปอด",
  "ช่องท้อง",
  "แขนขา / กล้ามเนื้อ / กระดูก",
  "ระบบประสาท",
] as const;

export type PeFinding = { normal: boolean; note: string };
export type PhysicalExam = {
  systems: Record<string, PeFinding>; // key = ชื่อระบบใน PE_SYSTEMS
  diagnosis: string;
};

export function emptyPe(): PhysicalExam {
  return { systems: {}, diagnosis: "" };
}

export function allNormalPe(pe: PhysicalExam): PhysicalExam {
  return { ...pe, systems: Object.fromEntries(PE_SYSTEMS.map((s) => [s, { normal: true, note: pe.systems[s]?.normal ? pe.systems[s].note : "" }])) };
}

export function peAbnormal(pe: PhysicalExam): { system: string; note: string }[] {
  return PE_SYSTEMS.filter((s) => pe.systems[s] && !pe.systems[s].normal).map((s) => ({
    system: s,
    note: pe.systems[s].note.trim(),
  }));
}

// ยังขาดอะไร — ทุกระบบต้องเลือก และข้อผิดปกติต้องระบุสิ่งที่พบ
export function peMissing(pe: PhysicalExam): string[] {
  return PE_SYSTEMS.filter((s) => {
    const f = pe.systems[s];
    return !f || (!f.normal && !f.note.trim());
  });
}

// สรุปเป็นแถวผลตรวจ (ใช้ในตารางผล + นับรายการผิดปกติในสรุปรายงาน)
export function peResult(pe: PhysicalExam, group: string): LabResult {
  const abn = peAbnormal(pe);
  return {
    group,
    item: PE_ITEM,
    value: abn.length ? `ผิดปกติ: ${abn.map((a) => `${a.system} (${a.note})`).join("; ")}` : "ปกติ",
    unit: "",
    ref: "ปกติ",
    flag: abn.length ? "abnormal" : "normal",
  };
}

// ใส่ / แทนแถว "ตรวจร่างกายโดยแพทย์" ในผลตรวจด้วยผลจากฟอร์ม
export function withPeResult(results: LabResult[], pe: PhysicalExam): LabResult[] {
  const old = results.find((r) => r.item === PE_ITEM);
  const row = peResult(pe, old?.group ?? "Physical Exam");
  return old ? results.map((r) => (r.item === PE_ITEM ? row : r)) : [row, ...results];
}
