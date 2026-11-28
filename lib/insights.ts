// ตัวช่วยวิเคราะห์สถิติผลตรวจ (ฝ่ายการตลาด / เก็บสถิติ)
// หมายเหตุ: "กลุ่มความเสี่ยง" จัดจากชื่อรายการตรวจที่ผิดปกติ ไม่ใช่การวินิจฉัยโรค

export const AGE_BANDS = [
  { key: "<30", label: "ต่ำกว่า 30 ปี", min: 0, max: 29 },
  { key: "30-39", label: "30–39 ปี", min: 30, max: 39 },
  { key: "40-49", label: "40–49 ปี", min: 40, max: 49 },
  { key: "50-59", label: "50–59 ปี", min: 50, max: 59 },
  { key: "60+", label: "60 ปีขึ้นไป", min: 60, max: 200 },
] as const;

export function ageBandOf(age: number): string {
  return (AGE_BANDS.find((b) => age >= b.min && age <= b.max) ?? AGE_BANDS[AGE_BANDS.length - 1]).key;
}

const CAT_BY_ITEM: Record<string, string> = {
  "Total Cholesterol": "ไขมันในเลือด",
  Triglyceride: "ไขมันในเลือด",
  HDL: "ไขมันในเลือด",
  LDL: "ไขมันในเลือด",
  "Fasting Blood Sugar": "น้ำตาลในเลือด / เบาหวาน",
  HbA1c: "น้ำตาลในเลือด / เบาหวาน",
  "ความดันตัวบน (SBP)": "ความดันโลหิต",
  "ความดันตัวล่าง (DBP)": "ความดันโลหิต",
  ชีพจร: "หัวใจ / ชีพจร",
  EKG: "หัวใจ / ชีพจร",
  น้ำหนัก: "น้ำหนัก / ไขมันส่วนเกิน",
  BMI: "น้ำหนัก / ไขมันส่วนเกิน",
  "% ไขมันในร่างกาย": "น้ำหนัก / ไขมันส่วนเกิน",
  "ไขมันในช่องท้อง (Visceral Fat)": "น้ำหนัก / ไขมันส่วนเกิน",
  "SGOT (AST)": "ตับ",
  "SGPT (ALT)": "ตับ",
  ALP: "ตับ",
  "Total Protein": "ตับ",
  Albumin: "ตับ",
  Globulin: "ตับ",
  "Ultrasound ช่องท้อง": "ช่องท้อง (อัลตราซาวด์)",
  BUN: "ไต",
  Creatinine: "ไต",
  eGFR: "ไต",
  "Uric Acid": "กรดยูริก / เก๊าต์",
  Urinalysis: "ปัสสาวะ",
  Hemoglobin: "เลือด (CBC)",
  WBC: "เลือด (CBC)",
  Platelet: "เลือด (CBC)",
  TSH: "ไทรอยด์",
  PSA: "สารบ่งชี้มะเร็ง",
  CEA: "สารบ่งชี้มะเร็ง",
  AFP: "สารบ่งชี้มะเร็ง",
  "Chest X-Ray": "ปอด / ทรวงอก",
  Mammogram: "เต้านม / ปากมดลูก",
  "ตรวจคัดกรองมะเร็งปากมดลูก": "เต้านม / ปากมดลูก",
  "ตรวจร่างกายโดยแพทย์": "ตรวจร่างกายโดยแพทย์",
};

export function riskCategoryOf(item: string, group?: string): string {
  return CAT_BY_ITEM[item] ?? group ?? "อื่นๆ";
}

export function csvEscape(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const body = rows.map((r) => r.map(csvEscape).join(",")).join("\r\n");
  const blob = new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" }); // BOM ให้ Excel อ่านไทยถูก
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
