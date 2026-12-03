export type ItemSource = "lab" | "rad" | "etc" | "manual";

export const SOURCE_LABEL: Record<ItemSource, string> = {
  lab: "แล็บ",
  rad: "รังสี",
  etc: "ตรวจอื่น",
  manual: "กรอกเอง",
};

export type ItemInput = {
  source: ItemSource;
  code: string; // lab.code (L03) / rad.code (G04) / etcx.code / คีย์ manual
  ser: number | null; // labx.ser — null = ทั้งกลุ่ม lab.code
  name: string;
};

export type ItemDTO = ItemInput & { id: number };

export type TopicDTO = {
  id: number;
  name: string;
  sort: number;
  active: boolean;
  items: ItemDTO[];
};

export type PreoMapDTO = {
  preoTxn: number;
  preoCode: string;
  preoName: string;
  isCheckup: boolean;
  topicIds: number[];
  updatedBy: string;
  updatedAt: string;
};

export type PreoPackage = {
  preoTxn: number;
  preoCode: string;
  preoName: string;
};

export type PreoEntry = PreoPackage & {
  map: PreoMapDTO | null;
  labItems?: PreoLabItem[];
  missingLabItems?: number;
};

// รายการแล็บย่อยจาก MIS labx (ใช้เลือกเข้าหัวข้อ)
export type LabxOption = {
  code: string; // labx.title = lab.code
  group: string; // labx.name เช่น Chemistry
  ser: number;
  item: string; // labx.item เช่น FBS
  unit: string;
};

export type PreoLabItem = {
  code: string;
  name: string;
  labx: LabxOption | null;
};

export function itemKey(i: Pick<ItemInput, "source" | "code" | "ser">): string {
  return `${i.source}:${i.code.trim()}:${i.ser ?? ""}`;
}

export function itemLabel(i: ItemInput): string {
  if (i.source === "lab") return i.ser == null ? `${i.name} (ทั้งกลุ่ม ${i.code})` : `${i.name} · ${i.code}`;
  if (i.source === "manual") return i.name;
  return `${i.name} · ${i.code}`;
}

// หัวข้อตั้งต้น = หน้าสรุปผลของรายงานเดิม (ต.ย.เล่มเดี่ยว.pdf) · ser จาก lab.ser_lst ของจริง
const lab = (code: string, ser: number | null, name: string): ItemInput => ({ source: "lab", code, ser, name });

export const DEFAULT_TOPICS: { name: string; items: ItemInput[] }[] = [
  { name: "ผลตรวจระดับน้ำตาลในเลือด", items: [lab("L03", 1484, "FBS")] },
  { name: "ผลตรวจการทำงานของไต", items: [lab("L03", 1488, "BUN"), lab("L03", 1489, "Creatinine")] },
  {
    name: "ผลตรวจการทำงานของตับ",
    items: [lab("L03", 1505, "AST (SGOT)"), lab("L03", 1506, "ALT (SGPT)"), lab("L03", 1508, "Alk.phos")],
  },
  {
    name: "ผลตรวจไขมันในเลือด",
    items: [lab("L03", 1494, "Cholesterol"), lab("L03", 1495, "HDL-c"), lab("L03", 1497, "LDL-c"), lab("L03", 1498, "Triglyceride")],
  },
  { name: "ผลตรวจกรดยูริก", items: [lab("L03", 1492, "Uric acid")] },
  { name: "ผลตรวจปัสสาวะ", items: [lab("L14", null, "Urine exam.")] },
  { name: "ผลตรวจอุจจาระ", items: [lab("L15", null, "Stool exam.")] },
  { name: "ผลเอกซเรย์ปอด", items: [{ source: "rad", code: "G04", ser: null, name: "CHEST PA" }] },
  { name: "ผลตรวจไวรัสตับอักเสบบี (HBsAg)", items: [lab("L13", 1726, "HBsAg")] },
  { name: "ผลตรวจสายตา", items: [{ source: "manual", code: "vision", ser: null, name: "ตรวจสายตา" }] },
];
