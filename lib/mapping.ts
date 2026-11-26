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
  misTable: string; // ตารางฝั่ง MIS
  misColumn: string; // คอลัมน์/ฟิลด์ฝั่ง MIS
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

// ค่าตั้งต้น: สร้างจากโครงสร้างรายการตรวจที่มีอยู่ + ชื่อตาราง/คอลัมน์สมมติฝั่ง MIS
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
        misTable: d.mis?.table ?? (d.text ? "order_result_text" : "lab_result"),
        misColumn: d.mis?.column ?? slug(d.item),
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
      database: "mis_hosp",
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
  const cols = cfg.items
    .filter((i) => i.enabled)
    .map((i) => `  l.${i.misColumn}${i.transform !== "raw" ? ` /* transform: ${i.transform} */` : ""} AS ${slug(i.key)}`)
    .join(",\n");
  if (cfg.connection.type === "mysql") {
    return [
      `-- ดึงคิวตรวจสุขภาพ + ผลแลป จาก MIS (${cfg.connection.host}/${cfg.connection.database})`,
      `SELECT v.hn,`,
      `       v.vn AS txn_seq,`,
      `       v.visit_date AS tx_date,`,
      `       v.pkg_code AS package_code,`,
      cols + ",",
      `FROM visit v`,
      `  JOIN lab_result l ON l.vn = v.vn`,
      `WHERE v.clinic_code = 'CHKUP'`,
      `  AND v.visit_date = :sync_date;`,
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
  const got = new Set(receivedItems);
  const keys = new Set(cfg.packages[packageId] ?? []);
  const expected = cfg.items.filter((i) => i.enabled && keys.has(i.key));
  const missing = expected.filter((i) => !got.has(i.key));
  return {
    expected: expected.length,
    received: expected.length - missing.length,
    missingRequired: missing.filter((i) => !i.late),
    missingLate: missing.filter((i) => i.late),
  };
}
