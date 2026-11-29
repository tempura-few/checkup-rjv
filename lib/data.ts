import type { PhysicalExam } from "./pe";
// ============================================================
// Mock data + types — "Assumption" ตามโน้ต requirement
// ข้อมูลทั้งหมดสมมติขึ้นเพื่อทำ prototype (ยังไม่ต่อ MIS จริง)
// ============================================================

export const TODAY = "2026-10-29";
export const MIS_VERSION = "MIS · อ่านสด (read-only)";
export const DOCTOR_SESSION_KEY = "doctor_user"; // sessionStorage: ชื่อแพทย์ที่ login อยู่

export type Step =
  | "registered"
  | "pulled"
  | "summarized"
  | "checklist"
  | "signed"
  | "issued";

export const STEPS: { key: Step; label: string }[] = [
  // การลงทะเบียนเกิดที่ฝั่ง รพ. (MIS) — ระบบเราได้รับคิวเข้ามาทาง sync เท่านั้น
  { key: "registered", label: "รอผลตรวจจาก MIS" },
  { key: "pulled", label: "ผลครบ · รอเริ่มใบประเมิน" },
  { key: "summarized", label: "ใบประเมิน (ดึงผลแล้ว)" },
  { key: "checklist", label: "พิมพ์ Checklist (e-doc)" },
  { key: "signed", label: "หมอเซ็นอนุมัติ" },
  { key: "issued", label: "ออกรายงาน PDF" },
];

export const STEP_ORDER: Step[] = STEPS.map((s) => s.key);

// ขั้นที่ระบบทำเองโดยไม่ต้องมีคนกด: รับคิว → ดึงผล → สร้าง Summary
// ผลจาก MIS มาพร้อมคิว → ถ้ามีผลแล้วเลื่อนไป "summarized" ทันที (รอ checklist จากเจ้าหน้าที่)
// ถ้ายังไม่มีผล → ค้างที่ "registered" (รอผลจาก MIS) จน sync รอบถัดไปได้ผลมา
export const AUTO_STEPS: Step[] = ["registered", "pulled"];

export function autoAdvance(t: Transaction): Transaction {
  if (!AUTO_STEPS.includes(t.step)) return t;
  return t.results.length > 0 ? { ...t, step: "summarized" } : { ...t, step: "registered" };
}

export type Company = { id: string; name: string };

export type PackageDef = {
  id: string;
  name: string;
  short: string;
  groups: string[]; // กลุ่มที่มีรายการอยู่ในแพ็กเกจ (ใช้ทำแถว checklist)
  items?: string[]; // รายการตรวจระดับ item — แพ็กเกจจริงเลือกบางรายการในกลุ่ม (เช่น Lipid แค่ Chol+TG)
  hasEkg: boolean;
  price?: number;
  ageMin?: number;
  ageMax?: number;
  sex?: "ชาย" | "หญิง";
  fasting?: boolean; // ต้องงดน้ำงดอาหาร (All Day = ไม่ต้อง)
};

export type Customer = {
  hn: string;
  name: string;
  gender: "ชาย" | "หญิง";
  age: number;
  phone: string;
  companyId?: string;
  organizeId?: string; // คำถามเปิด: HN พวกนี้มี organize id ไหม — บางรายไม่มี
};

export type LabResult = {
  group: string;
  item: string;
  value: string;
  unit: string;
  ref: string;
  flag: "normal" | "borderline" | "abnormal";
};

export type PendingItem = { item: string; group: string };
export type Addendum = {
  at: string; // ISO เวลาที่แพทย์อนุมัติ
  doctor: string;
  sign: string; // dataURL ลายเซ็น
  note: string;
  results: LabResult[];
};

export type Transaction = {
  id: string; // 20261029-003-HN0001
  date: string; // yyyy-mm-dd
  txn: number; // ลำดับเข้ามาในวันนั้น
  hn: string;
  packageId: string;
  customerType: "บุคคล" | "บริษัท";
  companyId?: string;
  step: Step;
  stepAt?: string; // ISO เวลาที่เข้าขั้นปัจจุบัน — ใช้คำนวณ "รอมา" ในคิวงาน
  vn?: string; // เลข visit ใน MIS — มีเฉพาะคิวที่เริ่มใบประเมินจาก MIS จริง (ข้อมูลตัวอย่างไม่มี)
  patientName?: string; // ชื่อตามที่ MIS ส่งมาตอนดึง
  sex?: Sex; // ใช้เลือกเกณฑ์ปกติที่ต่างกันตามเพศ
  snapshotHash?: string; // hash ของค่าดิบจาก MIS ตอนดึงมาเก็บ — เทียบก่อนแพทย์เซ็น
  snapshotAt?: string; // ISO เวลาที่ดึงผลจาก MIS มาเก็บ
  pending?: PendingItem[]; // รายการในแพ็กเกจที่ผลยังไม่ออกตอนดึง (ตามมาทีหลัง)
  addenda?: Addendum[]; // ฉบับเพิ่มเติม — ผลที่ตามมาหลังแพทย์เซ็นฉบับแรก
  doctor?: string;
  results: LabResult[];
  checks?: Record<string, boolean>; // e-doc: checkbox ต่อกลุ่มรายการตรวจ (+ "EKG")
  signStaff?: string; // e-sign เจ้าหน้าที่ (dataURL)
  signDoctor?: string; // e-sign แพทย์ (dataURL)
  ekgImage?: string; // ไฟล์ภาพ EKG จากเครื่องตรวจ (dataURL)
  review?: {
    // การรีวิวผลโดยแพทย์ก่อนอนุมัติออกรายงาน
    acks: Record<string, boolean>; // รับทราบรายการผิดปกติรายข้อ (key = ชื่อรายการ)
    note: string; // ความเห็นแพทย์ — พิมพ์ลงรายงาน
    itemNotes?: Record<string, string>; // หมายเหตุแพทย์รายรายการ (key = ชื่อรายการ) — พิมพ์ลงรายงาน
    // แพทย์แก้สถานะรายรายการ (เช่น ผลปัสสาวะคลาดเคลื่อนจากยา) — เก็บค่าเดิมไว้ตรวจย้อนหลัง
    itemOverrides?: Record<string, { from: LabResult["flag"]; to: LabResult["flag"] }>;
    // ผลอ่าน EKG โดยแพทย์ (ภาพจาก PACS ดึงมาไม่ได้ — เจ้าหน้าที่แนบภาพ แพทย์อ่านผลเอง)
    ekg?: { result: "ปกติ" | "ผิดปกติ"; text: string };
    pe?: PhysicalExam; // การตรวจร่างกายโดยแพทย์ (lib/pe.ts)
    reviewedAt?: string;
  };
};

export const COMPANIES: Company[] = [
  { id: "C01", name: "บริษัท สยามพาณิชย์ โลจิสติกส์ จำกัด" },
  { id: "C02", name: "บริษัท ทรัพย์ไพศาล อุตสาหกรรม จำกัด" },
  { id: "C03", name: "โรงแรม ริเวอร์ไซด์ อินน์" },
];

export const CUSTOMERS: Customer[] = [
  { hn: "HN0001", name: "สมชาย ใจดี", gender: "ชาย", age: 42, phone: "081-111-1111", companyId: "C01", organizeId: "ORG-C01-001" },
  { hn: "HN0002", name: "สมหญิง รักงาน", gender: "หญิง", age: 35, phone: "081-222-2222", companyId: "C01", organizeId: "ORG-C01-002" },
  { hn: "HN0003", name: "วิชัย มั่นคง", gender: "ชาย", age: 51, phone: "082-333-3333", companyId: "C01" }, // ไม่มี organize id
  { hn: "HN0004", name: "ปิยะพร สุขใส", gender: "หญิง", age: 28, phone: "082-444-4444", companyId: "C02", organizeId: "ORG-C02-010" },
  { hn: "HN0005", name: "ธนกร บุญมา", gender: "ชาย", age: 38, phone: "083-555-5555", companyId: "C02", organizeId: "ORG-C02-011" },
  { hn: "HN0006", name: "กนกพร แจ่มใส", gender: "หญิง", age: 45, phone: "083-666-6666", companyId: "C02" }, // ไม่มี organize id
  { hn: "HN0007", name: "อนันต์ พัฒนา", gender: "ชาย", age: 55, phone: "084-777-7777", companyId: "C03", organizeId: "ORG-C03-003" },
  { hn: "HN0008", name: "มาลี ขยันขันแข็ง", gender: "หญิง", age: 31, phone: "084-888-8888", companyId: "C03", organizeId: "ORG-C03-004" },
  { hn: "HN0009", name: "ประเสริฐ ศรีสุข", gender: "ชาย", age: 60, phone: "085-999-9999" }, // บุคคล (ไม่มีบริษัท)
  { hn: "HN0010", name: "จันทร์เพ็ญ แสงทอง", gender: "หญิง", age: 49, phone: "086-101-0101" }, // บุคคล
  { hn: "HN0011", name: "ณัฐพล ชื่นบาน", gender: "ชาย", age: 33, phone: "086-202-0202" }, // บุคคล
];

// ---------- Lab definitions ----------
export type ItemDef = {
  item: string;
  unit: string;
  ref: string;
  normal: [number, number];
  abnormalPool: [number, number][]; // ช่วงค่าผิดปกติ (สุ่มเลือก)
  text?: boolean;
  noFlag?: boolean; // ค่าที่ไม่มีเกณฑ์ปกติ (น้ำหนัก/ส่วนสูง)
  normalText?: string; // ข้อความผลปกติของ text item (ค่าเริ่มต้น "ปกติ")
  // เกณฑ์เฉพาะผู้หญิง (ไม่ระบุ = ใช้เกณฑ์เดียวกับผู้ชาย)
  refF?: string;
  normalF?: [number, number];
  abnormalPoolF?: [number, number][];
  late?: boolean; // ผลมักออกช้า (หลายวัน) — เริ่มใบประเมินได้โดยไม่ต้องรอ
};

export type Sex = "ชาย" | "หญิง";

export const GROUP_ITEMS: Record<string, ItemDef[]> = {
  "Vital Signs": [
    { item: "น้ำหนัก", unit: "kg", ref: "—", normal: [48, 85], abnormalPool: [[48, 85]], noFlag: true },
    { item: "ส่วนสูง", unit: "cm", ref: "—", normal: [150, 180], abnormalPool: [[150, 180]], noFlag: true },
    { item: "BMI", unit: "kg/m²", ref: "18.5–22.9", normal: [19, 22.8], abnormalPool: [[25.1, 31]] },
    { item: "ความดันตัวบน (SBP)", unit: "mmHg", ref: "90–139", normal: [105, 132], abnormalPool: [[142, 165]] },
    { item: "ความดันตัวล่าง (DBP)", unit: "mmHg", ref: "60–89", normal: [65, 85], abnormalPool: [[91, 102]] },
    { item: "ชีพจร", unit: "ครั้ง/นาที", ref: "60–100", normal: [64, 92], abnormalPool: [[102, 115]] },
  ],
  "Physical Exam": [
    { item: "ตรวจร่างกายโดยแพทย์", unit: "", ref: "ปกติ", normal: [0, 0], abnormalPool: [[0, 0]], text: true },
  ],
  // ค่าจากเครื่องวิเคราะห์องค์ประกอบร่างกาย (เช่น InBody) — ต้องยืนยันรุ่นเครื่อง/ช่องข้อมูลกับ รพ.
  "Body Composition": [
    { item: "% ไขมันในร่างกาย", unit: "%", ref: "10–20", normal: [12, 19], abnormalPool: [[23, 30]], refF: "18–28", normalF: [20, 27], abnormalPoolF: [[31, 38]] },
    { item: "มวลกล้ามเนื้อ", unit: "kg", ref: "—", normal: [24, 36], abnormalPool: [[24, 36]], noFlag: true, normalF: [18, 26], abnormalPoolF: [[18, 26]] },
    { item: "ไขมันในช่องท้อง (Visceral Fat)", unit: "ระดับ", ref: "1–9", normal: [3, 8], abnormalPool: [[11, 15]] },
  ],
  CBC: [
    { item: "Hemoglobin", unit: "g/dL", ref: "13.0–17.0", normal: [13.5, 16], abnormalPool: [[10.8, 12.4]], refF: "12.0–15.5", normalF: [12.4, 14.8], abnormalPoolF: [[9.8, 11.4]] },
    { item: "WBC", unit: "/µL", ref: "4,000–10,000", normal: [4800, 8500], abnormalPool: [[11200, 13500]] },
    { item: "Platelet", unit: "/µL", ref: "150,000–450,000", normal: [180000, 380000], abnormalPool: [[128000, 145000]] },
  ],
  FBS: [
    { item: "Fasting Blood Sugar", unit: "mg/dL", ref: "70–100", normal: [82, 98], abnormalPool: [[108, 132]] },
  ],
  HbA1c: [
    { item: "HbA1c", unit: "%", ref: "4.0–5.6", normal: [4.8, 5.4], abnormalPool: [[5.8, 6.8]] },
  ],
  Lipid: [
    { item: "Total Cholesterol", unit: "mg/dL", ref: "< 200", normal: [150, 195], abnormalPool: [[208, 245]] },
    { item: "Triglyceride", unit: "mg/dL", ref: "< 150", normal: [90, 140], abnormalPool: [[165, 240]] },
    { item: "HDL", unit: "mg/dL", ref: "> 40", normal: [45, 65], abnormalPool: [[30, 37]], refF: "> 50", normalF: [53, 72], abnormalPoolF: [[36, 46]] },
    { item: "LDL", unit: "mg/dL", ref: "< 130", normal: [90, 125], abnormalPool: [[140, 175]] },
  ],
  LFT: [
    { item: "SGOT (AST)", unit: "U/L", ref: "5–40", normal: [18, 34], abnormalPool: [[45, 72]] },
    { item: "SGPT (ALT)", unit: "U/L", ref: "5–40", normal: [16, 35], abnormalPool: [[48, 86]] },
    { item: "ALP", unit: "U/L", ref: "40–129", normal: [55, 110], abnormalPool: [[140, 190]] },
    { item: "Total Protein", unit: "g/dL", ref: "6.4–8.3", normal: [6.7, 8.0], abnormalPool: [[5.6, 6.1]] },
    { item: "Albumin", unit: "g/dL", ref: "3.5–5.2", normal: [3.9, 4.9], abnormalPool: [[3.0, 3.3]] },
    { item: "Globulin", unit: "g/dL", ref: "2.0–3.5", normal: [2.4, 3.3], abnormalPool: [[3.7, 4.3]] },
  ],
  Renal: [
    { item: "BUN", unit: "mg/dL", ref: "7–20", normal: [10, 17], abnormalPool: [[22, 30]] },
    { item: "Creatinine", unit: "mg/dL", ref: "0.7–1.3", normal: [0.8, 1.2], abnormalPool: [[1.4, 1.8]], refF: "0.5–1.1", normalF: [0.6, 1.0], abnormalPoolF: [[1.2, 1.6]] },
    { item: "eGFR", unit: "mL/min/1.73m²", ref: "> 90", normal: [92, 118], abnormalPool: [[55, 75]] },
  ],
  Thyroid: [
    { item: "TSH", unit: "µIU/mL", ref: "0.27–4.2", normal: [0.8, 3.5], abnormalPool: [[5.1, 8.4]] },
  ],
  "Tumor Marker": [
    { item: "PSA", unit: "ng/mL", ref: "< 4", normal: [0.4, 2.8], abnormalPool: [[4.6, 9]] },
    { item: "CEA", unit: "ng/mL", ref: "< 5", normal: [0.8, 3.5], abnormalPool: [[5.6, 9]] },
    { item: "AFP", unit: "ng/mL", ref: "< 7", normal: [1, 5], abnormalPool: [[8.5, 15]] },
  ],
  UA: [
    { item: "Uric Acid", unit: "mg/dL", ref: "3.5–7.2", normal: [4.2, 6.5], abnormalPool: [[7.6, 8.9]], refF: "2.6–6.0", normalF: [3.0, 5.4], abnormalPoolF: [[6.4, 8.0]] },
  ],
  Urine: [
    { item: "Urinalysis", unit: "", ref: "ปกติ", normal: [0, 0], abnormalPool: [[0, 0]], text: true },
  ],
  CXR: [
    { item: "Chest X-Ray", unit: "", ref: "ปกติ", normal: [0, 0], abnormalPool: [[0, 0]], text: true },
  ],
  "US Abdomen": [
    { item: "Ultrasound ช่องท้อง", unit: "", ref: "ปกติ", normal: [0, 0], abnormalPool: [[0, 0]], text: true, normalText: "ไม่พบรอยโรคผิดปกติ" },
  ],
  Mammogram: [
    { item: "Mammogram", unit: "", ref: "ปกติ", normal: [0, 0], abnormalPool: [[0, 0]], text: true, normalText: "BI-RADS 1 — ปกติ", late: true },
  ],
  "Pap Smear": [
    { item: "ตรวจคัดกรองมะเร็งปากมดลูก", unit: "", ref: "ปกติ", normal: [0, 0], abnormalPool: [[0, 0]], text: true, normalText: "NILM — ไม่พบเซลล์ผิดปกติ", late: true },
  ],
};

// ============================================================
// แพ็กเกจตรวจสุขภาพประจำปี 2569 — จากเว็บไซต์ รพ.ราชเวช เชียงใหม่
// รหัส (CU-…) ตั้งขึ้นเอง — ต้องเปลี่ยนเป็นรหัสแพ็กเกจจริงใน MIS
// "ค่าบ่งชี้มะเร็งลำไส้ใหญ่/ตับ" สันนิษฐานว่าเป็น CEA/AFP — ต้องยืนยันกับแลป
// ============================================================
const BODY_COMP = ["% ไขมันในร่างกาย", "มวลกล้ามเนื้อ", "ไขมันในช่องท้อง (Visceral Fat)"];
const VITALS = ["น้ำหนัก", "ส่วนสูง", "BMI", "ความดันตัวบน (SBP)", "ความดันตัวล่าง (DBP)", "ชีพจร"];
const PKG_STANDARD = [
  "ตรวจร่างกายโดยแพทย์", ...VITALS, "Chest X-Ray", "Urinalysis",
  "Hemoglobin", "WBC", "Platelet", "Fasting Blood Sugar", "Total Cholesterol", "Triglyceride",
  "Creatinine", "SGPT (ALT)",
];
const PKG_SILVER = [
  ...PKG_STANDARD, ...BODY_COMP, "HDL", "LDL", "Uric Acid", "BUN", "SGOT (AST)", "ALP",
];
const LIVER_PROTEIN = ["Total Protein", "Albumin", "Globulin"];
const PKG_GOLD = [...PKG_SILVER, ...LIVER_PROTEIN, "PSA", "CEA", "AFP"];
const PKG_PLATINUM = [...PKG_GOLD, "Ultrasound ช่องท้อง"];
const PKG_ROSE_GOLD = [...PKG_SILVER, ...LIVER_PROTEIN, "Ultrasound ช่องท้อง", "ตรวจคัดกรองมะเร็งปากมดลูก", "CEA", "AFP"];
const PKG_DIAMOND = [...PKG_ROSE_GOLD, "Mammogram"];
const PKG_ALL_DAY = [
  "ตรวจร่างกายโดยแพทย์", ...VITALS, "Chest X-Ray", "Urinalysis", "Uric Acid",
  "Hemoglobin", "WBC", "Platelet", "HbA1c", "Total Cholesterol", "LDL", "HDL", "TSH",
  "SGOT (AST)", "SGPT (ALT)", "Creatinine", "eGFR", ...BODY_COMP,
];

// กลุ่มของแพ็กเกจ = กลุ่มที่มีรายการอยู่ (เรียงตามลำดับใน GROUP_ITEMS)
function groupsOfItems(items: string[]): string[] {
  return Object.keys(GROUP_ITEMS).filter((g) => GROUP_ITEMS[g].some((d) => items.includes(d.item)));
}
function pkg(def: Omit<PackageDef, "groups"> & { items: string[] }): PackageDef {
  return { ...def, groups: groupsOfItems(def.items) };
}

export const PACKAGES: PackageDef[] = [
  pkg({ id: "CU-STANDARD", name: "Standard (12 รายการ)", short: "Standard", items: PKG_STANDARD, hasEkg: false, price: 1290, ageMin: 18, ageMax: 30, fasting: true }),
  pkg({ id: "CU-SILVER", name: "Silver (20 รายการ)", short: "Silver", items: PKG_SILVER, hasEkg: true, price: 1790, ageMin: 31, ageMax: 40, fasting: true }),
  pkg({ id: "CU-GOLD", name: "Gold (26 รายการ) — ชาย 40+", short: "Gold", items: PKG_GOLD, hasEkg: true, price: 3290, ageMin: 40, sex: "ชาย", fasting: true }),
  pkg({ id: "CU-PLATINUM", name: "Platinum (27 รายการ) — ชาย 40+", short: "Platinum", items: PKG_PLATINUM, hasEkg: true, price: 5790, ageMin: 40, sex: "ชาย", fasting: true }),
  pkg({ id: "CU-ROSEGOLD", name: "Rose Gold (27 รายการ) — หญิง 40+", short: "Rose Gold", items: PKG_ROSE_GOLD, hasEkg: true, price: 5990, ageMin: 40, sex: "หญิง", fasting: true }),
  pkg({ id: "CU-DIAMOND", name: "Diamond (28 รายการ) — หญิง 40+", short: "Diamond", items: PKG_DIAMOND, hasEkg: true, price: 7590, ageMin: 40, sex: "หญิง", fasting: true }),
  pkg({ id: "CU-ALLDAY", name: "All Day (17 รายการ) — ไม่ต้องงดอาหาร", short: "All Day", items: PKG_ALL_DAY, hasEkg: true, price: 2450, fasting: false }),
];

// แพ็กเกจที่เหมาะกับอายุ/เพศ — ใช้สร้างข้อมูลตัวอย่าง
export function suggestPackage(c: { age: number; gender: "ชาย" | "หญิง" }): string {
  if (c.age <= 30) return "CU-STANDARD";
  if (c.age <= 40) return "CU-SILVER";
  if (c.gender === "ชาย") return c.age >= 55 ? "CU-PLATINUM" : "CU-GOLD";
  return c.age >= 48 ? "CU-DIAMOND" : "CU-ROSEGOLD";
}


// ข้อความผลผิดปกติตัวอย่าง (key = กลุ่ม)
const ABNORMAL_TEXT: Record<string, string> = {
  Urine: "พบโปรตีนในปัสสาวะเล็กน้อย",
  CXR: "พบเงาหินปูนที่ขั้วปอดขวา ไม่มีนัยสำคัญ",
  "US Abdomen": "พบไขมันเกาะตับระดับเล็กน้อย (Fatty liver stage I)",
  "Physical Exam": "ต่อมทอนซิลโตเล็กน้อย",
  Mammogram: "BI-RADS 3 — น่าจะไม่ร้ายแรง แนะนำติดตาม 6 เดือน",
  "Pap Smear": "ASC-US — แนะนำตรวจ HPV เพิ่มเติม",
};

// seeded pseudo-random จาก string (ค่าคงที่ตาม HN+TXN — ไม่เปลี่ยนทุกครั้งที่ render)
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateResults(
  seedKey: string,
  packageId: string,
  groupsOverride?: string[],
  sex?: Sex
): LabResult[] {
  const pkg = PACKAGES.find((p) => p.id === packageId);
  const groups = groupsOverride ?? pkg?.groups ?? [];
  const only = groupsOverride ? null : pkg?.items ? new Set(pkg.items) : null;
  const rnd = mulberry32(hashSeed(seedKey));
  const out: LabResult[] = [];
  for (const group of groups) {
    for (const def of GROUP_ITEMS[group] ?? []) {
      if (only && !only.has(def.item)) continue;
      const f = sex === "หญิง";
      const normal = (f && def.normalF) || def.normal;
      const pool = (f && def.abnormalPoolF) || def.abnormalPool;
      const ref = (f && def.refF) || def.ref;
      // โอกาสผิดปกติ ~12% ต่อรายการ (text item บางกลุ่มเจาะจง)
      let flag: LabResult["flag"] = "normal";
      if (def.text) {
        flag = group === "US Abdomen" && rnd() < 0.5 ? "abnormal" : rnd() < 0.08 ? "abnormal" : "normal";
      } else if (def.noFlag) {
        flag = "normal";
      } else if (rnd() < 0.12) {
        flag = "abnormal";
      } else if (rnd() < 0.06) {
        flag = "borderline";
      }

      let value: string;
      if (def.text) {
        value = flag === "abnormal" ? ABNORMAL_TEXT[group] ?? "ผิดปกติ" : def.normalText ?? "ปกติ";
      } else if (flag === "abnormal") {
        const [lo, hi] = pool[Math.floor(rnd() * pool.length)];
        value = fmtNum(lo + rnd() * (hi - lo), def);
      } else if (flag === "borderline") {
        const v = normal[1] * 1.03;
        value = fmtNum(v, def);
      } else {
        const [lo, hi] = normal;
        value = fmtNum(lo + rnd() * (hi - lo), def);
      }
      out.push({ group, item: def.item, value, unit: def.unit, ref, flag });
    }
  }
  return out;
}

function fmtNum(v: number, def: ItemDef): string {
  if (v >= 10000) return Math.round(v).toLocaleString("en-US");
  if (def.item === "HbA1c") return v.toFixed(1);
  if (v >= 100) return Math.round(v).toString();
  return v.toFixed(1);
}

export function summarize(results: LabResult[]): string[] {
  const abn = results.filter((r) => r.flag === "abnormal");
  const lines: string[] = [];
  if (abn.length === 0) {
    lines.push("ผลตรวจอยู่ในเกณฑ์ปกติทั้งหมด ควรตรวจสุขภาพประจำปีตามนัด");
  } else {
    lines.push(`พบรายการผิดปกติ ${abn.length} รายการ ได้แก่ ${abn.map((r) => r.item).join(", ")}`);
    const sugar = abn.find((r) => r.item.includes("Sugar") || r.item === "HbA1c");
    const lipid = abn.find((r) => ["Triglyceride", "LDL", "Total Cholesterol"].includes(r.item));
    const liver = abn.find((r) => r.item.startsWith("SGP"));
    if (sugar) lines.push("ระดับน้ำตาลในเลือดสูงกว่าเกณฑ์ — แนะนำลดหวาน/แป้ง และพบแพทย์เพื่อประเมินเบาหวาน");
    if (lipid) lines.push("ไขมันในเลือดสูง — แนะนำลดอาหารทอด/ไขมัน ออกกำลังกาย 30 นาที/วัน");
    if (liver) lines.push("เอนไซม์ตับสูง — แนะนำงดเครื่องดื่มแอลกอฮอล์ และติดตามผลซ้ำ");
  }
  return lines;
}

export function txnId(date: string, txn: number, hn: string): string {
  return `${date.replaceAll("-", "")}-${String(txn).padStart(3, "0")}-${hn}`;
}

// ---------- Seed transactions ----------
// e-sign จำลอง (สำหรับรายการที่ออกรายงานไปแล้ว): เส้นลายมือ + ชื่อ ในรูป SVG data URI
export function mockSignature(name: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='260' height='84'>
    <path d='M12,52 C38,14 58,66 88,38 S142,12 162,44 S224,58 248,32' fill='none' stroke='#1e3a5f' stroke-width='2.2' stroke-linecap='round'/>
    <path d='M26,60 C70,52 180,54 236,48' fill='none' stroke='#1e3a5f' stroke-width='1' stroke-linecap='round' opacity='0.5'/>
    <text x='130' y='78' font-family='Snell Roundhand, Thonburi, cursive' font-size='15' fill='#374151' text-anchor='middle'>${name}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function seed(
  date: string,
  txn: number,
  hn: string,
  packageId: string,
  step: Step,
  doctor?: string
): Transaction {
  const c = CUSTOMERS.find((x) => x.hn === hn)!;
  return {
    id: txnId(date, txn, hn),
    date,
    txn,
    hn,
    packageId,
    customerType: c.companyId ? "บริษัท" : "บุคคล",
    companyId: c.companyId,
    step,
    doctor,
    sex: c.gender,
    results: generateResults(txnId(date, txn, hn), packageId, undefined, c.gender),
    signDoctor: doctor ? mockSignature(doctor) : undefined,
  };
}

const pkgFor = (hn: string) => suggestPackage(CUSTOMERS.find((c) => c.hn === hn)!);

export const SEED_TRANSACTIONS: Transaction[] = [
  // วันนี้ — คิวเข้ามาตามลำดับ TXN
  seed(TODAY, 1, "HN0001", pkgFor("HN0001"), "issued", "นพ. ศักดา เรืองฤทธิ์"),
  seed(TODAY, 2, "HN0002", pkgFor("HN0002"), "signed", "นพ. ศักดา เรืองฤทธิ์"),
  // ตัวอย่าง "รอหมอ e-sign": เจ้าหน้าที่เช็ค e-doc และเซ็นแล้ว รอแพทย์
  {
    ...seed(TODAY, 3, "HN0009", pkgFor("HN0009"), "checklist"),
    checks: { CBC: true, FBS: true, HbA1c: true, Lipid: true, LFT: true, Renal: true, EKG: true },
    signStaff: mockSignature("สมศรี เจ้าหน้าที่ LAB"),
  },
  seed(TODAY, 4, "HN0003", pkgFor("HN0003"), "summarized"),
  seed(TODAY, 5, "HN0004", pkgFor("HN0004"), "summarized"),
  seed(TODAY, 6, "HN0010", pkgFor("HN0010"), "pulled"),
  seed(TODAY, 7, "HN0005", pkgFor("HN0005"), "registered"),
  seed(TODAY, 8, "HN0011", pkgFor("HN0011"), "registered"),
  // ย้อนหลัง — บริษัท C01 (report ย้อนหลัง)
  seed("2026-09-15", 1, "HN0001", pkgFor("HN0001"), "issued", "นพ. ประเสริฐ วงศ์ดี"),
  seed("2026-09-15", 2, "HN0002", pkgFor("HN0002"), "issued", "นพ. ประเสริฐ วงศ์ดี"),
  seed("2026-09-15", 3, "HN0003", pkgFor("HN0003"), "issued", "นพ. ประเสริฐ วงศ์ดี"),
  // ย้อนหลัง — บริษัท C02
  seed("2026-09-22", 1, "HN0004", pkgFor("HN0004"), "issued", "นพ. ศักดา เรืองฤทธิ์"),
  seed("2026-09-22", 2, "HN0005", pkgFor("HN0005"), "issued", "นพ. ศักดา เรืองฤทธิ์"),
  seed("2026-09-22", 3, "HN0006", pkgFor("HN0006"), "issued", "นพ. ศักดา เรืองฤทธิ์"),
  // ย้อนหลัง — โรงแรม C03 + บุคคล
  seed("2026-10-08", 1, "HN0007", pkgFor("HN0007"), "issued", "นพ. ประเสริฐ วงศ์ดี"),
  seed("2026-10-08", 2, "HN0008", pkgFor("HN0008"), "issued", "นพ. ประเสริฐ วงศ์ดี"),
  seed("2026-08-20", 1, "HN0009", pkgFor("HN0009"), "issued", "นพ. ศักดา เรืองฤทธิ์"),
  seed("2026-08-20", 2, "HN0010", pkgFor("HN0010"), "issued", "นพ. ศักดา เรืองฤทธิ์"),
];

export function customerOf(hn: string): Customer {
  return CUSTOMERS.find((c) => c.hn === hn)!;
}

// ---- master registry: หน้า /master แก้ master แล้ว store จะpush รายการ merged เข้ามาที่นี่
// ทำให้ทุกหน้าที่เรียก packageOf/companyOf/getAll* เห็นค่าล่าสุดโดยไม่ต้องแก้รายไฟล์ ----
let registry: {
  packages?: PackageDef[];
  companies?: Company[];
  doctors?: { name: string; license: string }[];
} = {};

export function setMasterRegistry(r: typeof registry) {
  registry = r;
}

export function companyOf(id?: string): Company | undefined {
  return (registry.companies ?? COMPANIES).find((c) => c.id === id);
}
// ============================================================
// Checklist พร้อมส่งแพทย์หรือยัง — ใช้ทั้งหน้า checklist และปุ่มส่งเป็นชุดในหน้าคิว
//   ต้อง: เช็คครบทุกกลุ่ม (+ EKG ถ้าแพ็กเกจมี) · แนบภาพ EKG (ถ้ามี) · เจ้าหน้าที่ e-sign
// ============================================================
export function checklistStatus(t: Transaction) {
  const pkg = packageOf(t.packageId);
  const groups = [...new Set(t.results.map((r) => r.group))];
  const rows = [...groups, ...(pkg.hasEkg ? ["EKG"] : [])];
  const checked = rows.filter((k) => t.checks?.[k]).length;
  const missing: string[] = [];
  if (checked < rows.length) missing.push(`เช็คครบ (${checked}/${rows.length})`);
  if (pkg.hasEkg && !t.ekgImage) missing.push("แนบภาพ EKG");
  if (!t.signStaff) missing.push("เจ้าหน้าที่ e-sign");
  const atChecklist = t.step === "pulled" || t.step === "summarized";
  return { rows, checked, allChecked: checked === rows.length, missing, atChecklist, ready: atChecklist && missing.length === 0 };
}

export function packageOf(id: string): PackageDef {
  return (
    (registry.packages ?? PACKAGES).find((p) => p.id === id) ??
    PACKAGES.find((p) => p.id === id)!
  );
}
export function getAllPackages(): PackageDef[] {
  return registry.packages ?? PACKAGES;
}
export function getAllCompanies(): Company[] {
  return registry.companies ?? COMPANIES;
}
export function getAllDoctors(): { name: string; license: string; sign?: string }[] {
  return registry.doctors ?? DOCTORS;
}

// แพทย์ seed มีลายเซ็น + บัญชี login ตัวอย่างฝังมาเลย
// สาธิต flow: หมอ login → ระบบรู้ตัวตน → ดึงลายเซ็นจาก master มาลงอัตโนมัติ
export const DOCTORS: {
  name: string;
  license: string;
  sign?: string;
  username?: string;
  password?: string;
}[] = [
  {
    name: "นพ. ศักดา เรืองฤทธิ์",
    license: "ว.12345",
    sign: mockSignature("นพ. ศักดา เรืองฤทธิ์"),
    username: "sakda",
    password: "1234",
  },
  {
    name: "นพ. ประเสริฐ วงศ์ดี",
    license: "ว.45231",
    sign: mockSignature("นพ. ประเสริฐ วงศ์ดี"),
    username: "prasert",
    password: "1234",
  },
];

// EKG จำลอง (SVG path) — แทน "EKG ไฟล์ภาพ" จากเครื่องตรวจจริง
export function ecgPath(width = 560, height = 120): string {
  const beat = 90; // ระยะ 1 ครั้งเต้นหัวใจ
  const beats = Math.floor(width / beat);
  const mid = height / 2;
  let d = `M 0 ${mid}`;
  for (let i = 0; i < beats; i++) {
    const x = i * beat;
    d += ` L ${x + 18} ${mid}`; // baseline
    d += ` Q ${x + 24} ${mid - 12} ${x + 30} ${mid}`; // P wave
    d += ` L ${x + 38} ${mid}`;
    d += ` L ${x + 42} ${mid - 8}`; // Q
    d += ` L ${x + 46} ${mid + 34}`; // R
    d += ` L ${x + 50} ${mid - 14}`; // S
    d += ` L ${x + 56} ${mid}`;
    d += ` L ${x + 68} ${mid}`;
    d += ` Q ${x + 76} ${mid + 16} ${x + 84} ${mid}`; // T wave
    d += ` L ${x + beat} ${mid}`;
  }
  return d;
}
