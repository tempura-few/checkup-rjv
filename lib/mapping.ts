import { COMPANIES, DOCTORS, GROUP_ITEMS, PACKAGES, mockSignature, type LabResult, type Sex } from "./data";

// ============================================================
// MIS Mapping — "โครงสร้างการดึงค่าต่าง ๆ จาก MIS"
// หน้าตั้งค่ากำหนดว่าแต่ละช่องในใบตรวจสุขภาพดึงจากไหนของ MIS,
// เกณฑ์ปกติอะไร, อยู่ package ไหน → sync + รายงานอ่านจาก config นี้
// ทำให้ต่อ รพ. กี่แห่งตั้งค่าหน้าเดียว ไม่ต้องแก้โค้ด
// ============================================================

export type MappingItem = {
  key: string; // ชื่อรายการในรายงาน เช่น "Hemoglobin"
  group: string; // กลุ่มในรายงาน เช่น "CBC"
  unit: string;
  lo: number | null; // เกณฑ์ต่ำสุด (null = ไม่จำกัด)
  hi: number | null; // เกณฑ์สูงสุด
  // เกณฑ์เฉพาะผู้หญิง — ไม่ระบุ (null/undefined ทั้งคู่) = ใช้ lo/hi เดียวกัน
  loF?: number | null;
  hiF?: number | null;
  late?: boolean; // ผลตามมาทีหลังได้ (เช่น Pap smear) — ไม่ต้องรอก่อนเริ่มใบประเมิน
  textItem: boolean; // ผลเป็นข้อความ (X-ray, คำอ่าน EKG…)
  // ตำแหน่งใน MISW (ดู MIS_SOURCES): reg + ช่อง · lab + รหัสย่อย ("BUN" หรือ "L01:BUN") ·
  // radlbl + รหัส X-ray · ours = บันทึกในระบบเรา · pending = ยังไม่รู้ว่าอยู่ไหน
  misTable: string;
  misColumn: string;
  transform: "raw" | "code_text" | "div10" | "mul10";
  enabled: boolean;
  custom?: boolean; // รายการที่ผู้ใช้เพิ่มเอง (แก้ชื่อ/ลบได้ — รายการตั้งต้นปิดได้อย่างเดียว)
};

// Master data หน่วยวัด — คอลัมน์ "หน่วย" ในตาราง mapping เลือกจากที่นี่เท่านั้น
export type UnitDef = { code: string; th: string };

export const DEFAULT_UNITS: UnitDef[] = [
  { code: "", th: "ไม่มีหน่วย (ผลข้อความ/คะแนน)" },
  { code: "mg/dL", th: "มิลลิกรัมต่อเดซิลิตร" },
  { code: "g/dL", th: "กรัมต่อเดซิลิตร" },
  { code: "U/L", th: "ยูนิตต่อลิตร" },
  { code: "%", th: "เปอร์เซ็นต์" },
  { code: "/µL", th: "ต่อไมโครลิตร" },
  { code: "x10³/µL", th: "พันต่อไมโครลิตร" },
  { code: "ng/mL", th: "นาโนกรัมต่อมิลลิลิตร" },
  { code: "µIU/mL", th: "ไมโครยูนิตต่อมิลลิลิตร" },
  { code: "mmol/L", th: "มิลลิโมลต่อลิตร" },
  { code: "mm/hr", th: "มิลลิเมตรต่อชั่วโมง" },
  { code: "kg", th: "กิโลกรัม" },
  { code: "cm", th: "เซนติเมตร" },
  { code: "kg/m²", th: "กิโลกรัมต่อตารางเมตร (BMI)" },
  { code: "mmHg", th: "มิลลิเมตรปรอท" },
  { code: "ครั้ง/นาที", th: "ครั้งต่อนาที" },
  { code: "mL/min/1.73m²", th: "มิลลิลิตร/นาที/1.73 ตร.ม. (eGFR)" },
  { code: "ระดับ", th: "ระดับ (เช่น Visceral Fat)" },
];

// ---- master data ตัวอื่น ๆ (จัดการที่หน้า /master) ----
export type DoctorDef = {
  name: string;
  license: string;
  sign?: string; // dataURL ลายเซ็น e-sign
  username?: string; // บัญชี login ของแพทย์ (prototype: password เก็บตรงนี้เป็น mock)
  password?: string;
};
export type CompanyDef = { id: string; name: string };
export type PackageMeta = { code: string; name: string; price: number; hasEkg: boolean };

export type MappingConfig = {
  connection: {
    type: "mysql" | "api" | "file";
    host: string;
    database: string;
    note: string;
  };
  items: MappingItem[];
  packages: Record<string, string[]>; // packageCode -> item keys
  units: UnitDef[]; // master data หน่วยวัด
  groups: string[]; // master data กลุ่มการตรวจ
  doctors: DoctorDef[]; // master data แพทย์
  companies: CompanyDef[]; // master data บริษัท/องค์กร
  packageMeta: PackageMeta[]; // master data แพ็กเกจ (ชื่อ/ราคา/มี EKG)
};

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

// แปลงข้อความค่าอ้างอิง ("12.5–17.0", "< 200", "> 40", "ปกติ") เป็นตัวเลขเกณฑ์
export function parseRef(ref: string): { lo: number | null; hi: number | null; text: boolean } {
  const clean = ref.replace(/,/g, "").trim();
  if (clean === "—" || clean === "-") return { lo: null, hi: null, text: false }; // ค่าตัวเลขที่ไม่มีเกณฑ์
  const m = clean.split(/[–-]/);
  if (m.length === 2 && m[0] !== "" && m[1] !== "") {
    return { lo: parseFloat(m[0]), hi: parseFloat(m[1]), text: false };
  }
  if (clean.startsWith("<")) return { lo: null, hi: parseFloat(clean.slice(1)), text: false };
  if (clean.startsWith(">")) return { lo: parseFloat(clean.slice(1)), hi: null, text: false };
  return { lo: null, hi: null, text: true };
}

export function hasFemaleRange(it: MappingItem): boolean {
  return it.loF != null || it.hiF != null;
}
// เกณฑ์ที่ใช้กับคนไข้คนนี้ (ผู้หญิงใช้ loF/hiF ถ้ากำหนดไว้)
export function rangeFor(it: MappingItem, sex?: Sex): { lo: number | null; hi: number | null } {
  if (sex === "หญิง" && hasFemaleRange(it)) return { lo: it.loF ?? null, hi: it.hiF ?? null };
  return { lo: it.lo, hi: it.hi };
}

export function refTextOf(it: MappingItem, sex?: Sex): string {
  if (it.textItem) return "ปกติ";
  const { lo, hi } = rangeFor(it, sex);
  const f = (n: number) => (n >= 10000 ? n.toLocaleString("en-US") : String(n));
  if (lo == null && hi != null) return `< ${f(hi)}`;
  if (hi == null && lo != null) return `> ${f(lo)}`;
  if (lo != null && hi != null) return `${f(lo)}–${f(hi)}`;
  return "—";
}

// ============================================================
// แหล่งข้อมูลใน MISW (ตามที่ IT ของ รพ. กรอก data dictionary — docs/misw-data-dictionary.md)
// ============================================================
export const MIS_SOURCES: { table: string; label: string; hint: string; columns?: { value: string; label: string }[] }[] = [
  {
    table: "reg",
    label: "reg — ลงทะเบียน (vital signs)",
    hint: "ช่องในตาราง reg",
    columns: [
      { value: "wt", label: "wt — น้ำหนัก" },
      { value: "under", label: "under — ส่วนสูง" },
      { value: "bmi", label: "bmi — คำนวณจาก wt / under" },
      { value: "bp_sys", label: "bp_sys — ความดันตัวบน (จาก bp / bp2)" },
      { value: "bp_dia", label: "bp_dia — ความดันตัวล่าง (จาก bp / bp2)" },
      { value: "pulse", label: "pulse — ชีพจร (pulse2 ถ้ามี)" },
    ],
  },
  { table: "lab", label: "lab — ผลแลป (lst/rep)", hint: "รหัสย่อยใน lab.lst = labx.code เช่น BUN หรือ L01:BUN" },
  { table: "radlbl", label: "radlbl — ผลอ่าน X-ray (รอโครงสร้าง)", hint: "รหัส X-ray (radx.code)" },
  { table: "ours", label: "บันทึกในระบบเรา", hint: "ไม่ดึงจาก MIS" },
  { table: "pending", label: "ยังไม่รู้ว่าอยู่ไหน", hint: "รอ IT แจ้ง" },
];
// แหล่งที่ตัวเชื่อม MIS อ่านได้แล้ว
export const MIS_READABLE = new Set(["reg", "lab"]);

// ค่าตั้งต้นตำแหน่งใน MISW ของแต่ละรายการ
// 🟢 reg ยืนยันจาก IT · 🟡 รหัสย่อยแลป / X-ray เดาจากชื่อทั่วไป — ต้องเทียบกับ labx.code จริง
const MISW_DEFAULTS: Record<string, [string, string]> = {
  "น้ำหนัก": ["reg", "wt"],
  "ส่วนสูง": ["reg", "under"],
  BMI: ["reg", "bmi"],
  "ความดันตัวบน (SBP)": ["reg", "bp_sys"],
  "ความดันตัวล่าง (DBP)": ["reg", "bp_dia"],
  "ชีพจร": ["reg", "pulse"],
  "ตรวจร่างกายโดยแพทย์": ["ours", "physical_exam"],
  "% ไขมันในร่างกาย": ["pending", "body_fat_pct"],
  "มวลกล้ามเนื้อ": ["pending", "muscle_mass"],
  "ไขมันในช่องท้อง (Visceral Fat)": ["pending", "visceral_fat"],
  Hemoglobin: ["lab", "Hb"],
  WBC: ["lab", "WBC"],
  Platelet: ["lab", "PLT"],
  "Fasting Blood Sugar": ["lab", "FBS"],
  HbA1c: ["lab", "HbA1c"],
  "Total Cholesterol": ["lab", "CHOL"],
  Triglyceride: ["lab", "TG"],
  HDL: ["lab", "HDL"],
  LDL: ["lab", "LDL"],
  "SGOT (AST)": ["lab", "SGOT"],
  "SGPT (ALT)": ["lab", "SGPT"],
  ALP: ["lab", "ALP"],
  "Total Protein": ["lab", "TP"],
  Albumin: ["lab", "ALB"],
  Globulin: ["lab", "GLOB"],
  BUN: ["lab", "BUN"],
  Creatinine: ["lab", "Cr"],
  eGFR: ["lab", "eGFR"],
  TSH: ["lab", "TSH"],
  PSA: ["lab", "PSA"],
  CEA: ["lab", "CEA"],
  AFP: ["lab", "AFP"],
  "Uric Acid": ["lab", "URIC"],
  Urinalysis: ["lab", "UA"],
  "Chest X-Ray": ["radlbl", "CXR"],
  "Ultrasound ช่องท้อง": ["radlbl", "US_ABD"],
  Mammogram: ["radlbl", "MAMMO"],
  "ตรวจคัดกรองมะเร็งปากมดลูก": ["pending", "pap_smear"],
};

// key ต้นทางของรายการ เช่น "reg.wt", "lab.BUN", "lab.L01:BUN"
export function misSourceKey(i: Pick<MappingItem, "misTable" | "misColumn">): string {
  return `${i.misTable}.${i.misColumn.trim()}`;
}

// ตำแหน่งที่ตั้งในหน้า Mapping ตรงกับค่าที่ MIS ส่งมาไหม
//   lab.BUN ตรงกับ lab.<รหัสแลปใดก็ได้>:BUN · lab.L01:BUN ต้องตรงทั้งคู่ · ไม่สนตัวพิมพ์เล็กใหญ่
export function misSourceMatches(i: Pick<MappingItem, "misTable" | "misColumn">, got: string): boolean {
  const want = misSourceKey(i).toLowerCase();
  const g = got.toLowerCase();
  if (want === g) return true;
  return i.misTable === "lab" && !i.misColumn.includes(":") && g.startsWith("lab.") && g.endsWith(`:${i.misColumn.trim().toLowerCase()}`);
}

// ชื่อที่ MIS ส่งมา → ชื่อรายการในรายงาน (ไม่ตรงกับรายการไหน = คืนชื่อเดิม เช่น MIS จำลองที่ส่งชื่อมาตรง ๆ)
export function resolveMisName(got: string, cfg: MappingConfig): string {
  if (!got.includes(".")) return got;
  return cfg.items.find((i) => misSourceMatches(i, got))?.key ?? got;
}
export function resolveMisItems<T extends { item: string }>(items: T[], cfg: MappingConfig): T[] {
  return items.map((r) => ({ ...r, item: resolveMisName(r.item, cfg) }));
}

// mapping ที่หน้าเว็บใช้อยู่ — store ตั้งให้ทุกครั้งที่ config เปลี่ยน (ใช้ตอนแปลงชื่อจาก MIS)
let activeMapping: MappingConfig | null = null;
export function setActiveMapping(c: MappingConfig) {
  activeMapping = c;
}
export function getActiveMapping(): MappingConfig {
  return (activeMapping ??= defaultMapping());
}

// ค่าตั้งต้น: สร้างจากโครงสร้างรายการตรวจที่มีอยู่ + ตำแหน่งใน MISW (MISW_DEFAULTS)
export function defaultMapping(): MappingConfig {
  const items: MappingItem[] = [];
  for (const [group, defs] of Object.entries(GROUP_ITEMS)) {
    for (const d of defs) {
      const p = parseRef(d.ref);
      const pf = d.refF ? parseRef(d.refF) : null;
      items.push({
        key: d.item,
        group,
        unit: d.unit,
        lo: p.lo,
        hi: p.hi,
        loF: pf?.lo ?? null,
        hiF: pf?.hi ?? null,
        late: !!d.late,
        textItem: p.text || !!d.text,
        misTable: MISW_DEFAULTS[d.item]?.[0] ?? "lab",
        misColumn: MISW_DEFAULTS[d.item]?.[1] ?? slug(d.item),
        transform: d.text ? "code_text" : "raw",
        enabled: true,
      });
    }
  }
  const packages: Record<string, string[]> = {};
  for (const p of PACKAGES) {
    packages[p.id] = p.items ?? p.groups.flatMap((g) => GROUP_ITEMS[g].map((d) => d.item));
  }
  return {
    connection: {
      type: "mysql",
      host: "10.0.20.15",
      database: "mis",
      note: "read-only user สำหรับ sync เท่านั้น",
    },
    items,
    packages,
    units: DEFAULT_UNITS.map((u) => ({ ...u })),
    groups: Object.keys(GROUP_ITEMS),
    // แพทย์ seed มีลายเซ็น + บัญชี login ตัวอย่าง — สาธิต flow "หมอ login → ลายเซ็นลงอัตโนมัติ"
    doctors: DOCTORS.map((d, i) => ({
      ...d,
      sign: d.sign ?? mockSignature(d.name),
      username: d.username ?? (i === 0 ? "sakda" : "prasert"),
      password: d.password ?? "1234",
    })),
    companies: COMPANIES.map((c) => ({ ...c })),
    packageMeta: PACKAGES.map((p) => ({
      code: p.id,
      name: p.name,
      price: p.price ?? 0,
      hasEkg: p.hasEkg,
    })),
  };
}

// ใช้ config ทับลงบนผลที่ดึงมา: ตัดรายการที่ปิด, แก้ group/unit/ref, คำนวณ flag ใหม่จากเกณฑ์ใน config
export function applyMapping(results: LabResult[], cfg: MappingConfig, sex?: Sex): LabResult[] {
  const byKey = new Map(cfg.items.map((i) => [i.key, i]));
  const out: LabResult[] = [];
  for (const r of results) {
    const m = byKey.get(r.item);
    if (!m || !m.enabled) continue;
    if (m.textItem) {
      out.push({ ...r, group: m.group, unit: m.unit, ref: refTextOf(m, sex) });
      continue;
    }
    const v = parseFloat(r.value.replace(/,/g, ""));
    const { lo, hi } = rangeFor(m, sex);
    let flag: LabResult["flag"] = "normal";
    if (!Number.isNaN(v) && (lo != null || hi != null)) {
      if (lo != null && v < lo) flag = "abnormal";
      else if (hi != null && v > hi) flag = "abnormal";
      else if (lo != null && v < lo * 1.05) flag = "borderline";
      else if (hi != null && v > hi * 0.95) flag = "borderline";
    }
    out.push({ ...r, group: m.group, unit: m.unit, ref: refTextOf(m, sex), flag });
  }
  return out;
}

// สร้าง "โครงสร้างการดึง" จาก config — ให้เห็นชัดว่าจะยิงอะไรไปที่ MIS จริง
export function buildQueryPreview(cfg: MappingConfig): string {
  const on = cfg.items.filter((i) => i.enabled);
  if (cfg.connection.type === "mysql") {
    const regCols = on.filter((i) => i.misTable === "reg");
    const labs = on.filter((i) => i.misTable === "lab");
    const other = on.filter((i) => !MIS_READABLE.has(i.misTable));
    const raw: Record<string, string> = { wt: "wt", under: "under", bmi: "wt, under", bp_sys: "bp, bp2", bp_dia: "bp, bp2", pulse: "pulse, pulse2" };
    const need = [...new Set(regCols.flatMap((i) => (raw[i.misColumn] ?? i.misColumn).split(", ")))];
    const subs = labs.map((i) => `'${i.misColumn.split(":").pop()}'`);
    return [
      `-- MISW @ ${cfg.connection.host}/${cfg.connection.database} (อ่านอย่างเดียว · lib/mis/mysql.ts)`,
      `-- 1) คิวรายวัน: visit ที่มีชุด order (preord_ad → preo.code = แพ็กเกจ)`,
      `SELECT r.txn, r.vn, r.date, r.hn, r.ttl, r.name, r.lname, r.sex, m.comp,`,
      `       ${need.map((c) => `r.${c}`).join(", ") || "/* ไม่มี vital */ NULL"},`,
      `       (SELECT p.code FROM preord_ad a JOIN preo p ON p.txn = a.ord_ser`,
      `         WHERE a.txn = r.txn ORDER BY a.date_ord LIMIT 1) AS package_code`,
      `  FROM reg r LEFT JOIN mis m ON m.hn = r.hn`,
      ` WHERE r.date = :sync_date AND EXISTS (SELECT 1 FROM preord_ad a WHERE a.txn = r.txn);`,
      ``,
      `-- 2) vital signs (${regCols.length} รายการ):`,
      ...regCols.map((i) => `--    reg.${i.misColumn.padEnd(8)} → ${i.key}`),
      ``,
      `-- 3) ผลแลป (${labs.length} รายการ): lst / rep คั่นด้วย ';' จับคู่ตามลำดับ`,
      `SELECT txn, code, name, lst, rep FROM lab WHERE txn IN (:txns);`,
      `SELECT title, code, unit, normal, mnormal, fnormal FROM labx`,
      ` WHERE cancel = 0 AND code IN (${subs.join(", ") || "''"});`,
      ...labs.map((i) => `--    ${i.misColumn.padEnd(10)} → ${i.key}`),
      ...(other.length
        ? [``, `-- ยังไม่ดึงจาก MIS (${other.length} รายการ):`, ...other.map((i) => `--    [${i.misTable}] ${i.key}${i.misTable === "radlbl" ? " — รอโครงสร้าง radlbl" : i.misTable === "ours" ? " — บันทึกในระบบเรา" : " — รอ IT แจ้งตำแหน่ง"}`)]
        : []),
    ].join("\n");
  }
  if (cfg.connection.type === "api") {
    return [
      `GET http://${cfg.connection.host}/mis/api/checkup?date=:sync_date`,
      ``,
      `# map ฟิลด์กลับเข้ารายงาน:`,
      ...cfg.items
        .filter((i) => i.enabled)
        .map((i) => `$.transactions[*].${i.misColumn}  ->  ${i.group} / ${i.key} (${i.unit})`),
    ].join("\n");
  }
  return [
    `อ่านไฟล์: \\\\${cfg.connection.host}\\mis_export\\checkup_:sync_date.csv`,
    `คอลัมน์ที่ต้องมี: hn, txn_seq, ` +
      cfg.items.filter((i) => i.enabled).map((i) => i.misColumn).join(", "),
  ].join("\n");
}

// ============================================================
// ผลครบหรือยัง — เทียบรายการที่แพ็กเกจกำหนดกับรายการที่ MIS มีผลแล้ว
//   missingRequired = ยังไม่มาและต้องรอ → ยังเริ่มใบประเมินไม่ได้
//   missingLate     = ยังไม่มาแต่ตามมาทีหลังได้ → เริ่มได้ ออกฉบับเพิ่มเติมภายหลัง
// ============================================================
export type Completeness = {
  expected: number;
  received: number;
  missingRequired: MappingItem[];
  missingLate: MappingItem[];
};

export function completenessOf(packageId: string, receivedItems: string[], cfg: MappingConfig): Completeness {
  const got = new Set(receivedItems.map((n) => resolveMisName(n, cfg)));
  const keys = new Set(cfg.packages[packageId] ?? []);
  // รายการที่บันทึกในระบบเรา (ตรวจร่างกายโดยแพทย์) ไม่ได้มาจาก MIS — ไม่ต้องรอ
  const expected = cfg.items.filter((i) => i.enabled && keys.has(i.key) && i.misTable !== "ours");
  const missing = expected.filter((i) => !got.has(i.key));
  return {
    expected: expected.length,
    received: expected.length - missing.length,
    missingRequired: missing.filter((i) => !i.late),
    missingLate: missing.filter((i) => i.late),
  };
}
