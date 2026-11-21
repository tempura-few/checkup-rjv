import { COMPANIES, DOCTORS, GROUP_ITEMS, PACKAGES, mockSignature, type LabResult } from "./data";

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
  const m = clean.split(/[–-]/);
  if (m.length === 2 && m[0] !== "" && m[1] !== "") {
    return { lo: parseFloat(m[0]), hi: parseFloat(m[1]), text: false };
  }
  if (clean.startsWith("<")) return { lo: null, hi: parseFloat(clean.slice(1)), text: false };
  if (clean.startsWith(">")) return { lo: parseFloat(clean.slice(1)), hi: null, text: false };
  return { lo: null, hi: null, text: true };
}

export function refTextOf(it: MappingItem): string {
  if (it.textItem) return "ปกติ";
  const f = (n: number) => (n >= 10000 ? n.toLocaleString("en-US") : String(n));
  if (it.lo == null && it.hi != null) return `< ${f(it.hi)}`;
  if (it.hi == null && it.lo != null) return `> ${f(it.lo)}`;
  if (it.lo != null && it.hi != null) return `${f(it.lo)}–${f(it.hi)}`;
  return "—";
}

// ค่าตั้งต้น: สร้างจากโครงสร้างรายการตรวจที่มีอยู่ + ชื่อตาราง/คอลัมน์สมมติฝั่ง MIS
export function defaultMapping(): MappingConfig {
  const items: MappingItem[] = [];
  for (const [group, defs] of Object.entries(GROUP_ITEMS)) {
    for (const d of defs) {
      const p = parseRef(d.ref);
      items.push({
        key: d.item,
        group,
        unit: d.unit,
        lo: p.lo,
        hi: p.hi,
        textItem: p.text || !!d.text,
        misTable: d.text ? "order_result_text" : "lab_result",
        misColumn: slug(d.item),
        transform: d.text ? "code_text" : "raw",
        enabled: true,
      });
    }
  }
  const packages: Record<string, string[]> = {};
  for (const p of PACKAGES) {
    packages[p.id] = p.groups.flatMap((g) => GROUP_ITEMS[g].map((d) => d.item));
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
      price: p.id === "PKG-A" ? 1500 : p.id === "PKG-B" ? 3500 : 6500,
      hasEkg: p.hasEkg,
    })),
  };
}

// ใช้ config ทับลงบนผลที่ดึงมา: ตัดรายการที่ปิด, แก้ group/unit/ref, คำนวณ flag ใหม่จากเกณฑ์ใน config
export function applyMapping(results: LabResult[], cfg: MappingConfig): LabResult[] {
  const byKey = new Map(cfg.items.map((i) => [i.key, i]));
  const out: LabResult[] = [];
  for (const r of results) {
    const m = byKey.get(r.item);
    if (!m || !m.enabled) continue;
    if (m.textItem) {
      out.push({ ...r, group: m.group, unit: m.unit, ref: refTextOf(m) });
      continue;
    }
    const v = parseFloat(r.value.replace(/,/g, ""));
    let flag: LabResult["flag"] = "normal";
    if (!Number.isNaN(v) && (m.lo != null || m.hi != null)) {
      if (m.lo != null && v < m.lo) flag = "abnormal";
      else if (m.hi != null && v > m.hi) flag = "abnormal";
      else if (m.lo != null && v < m.lo * 1.05) flag = "borderline";
      else if (m.hi != null && v > m.hi * 0.95) flag = "borderline";
    }
    out.push({ ...r, group: m.group, unit: m.unit, ref: refTextOf(m), flag });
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
