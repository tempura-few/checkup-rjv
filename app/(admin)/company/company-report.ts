import { customerOf, type LabResult, type Transaction } from "@/lib/data";

const sectionNames: Record<string, string> = {
  "Vital Signs": "การตรวจร่างกายทั่วไป",
  "Physical Exam": "การตรวจร่างกายทั่วไป",
  CXR: "เอกซเรย์ทรวงอกและตรวจสายตา",
  Vision: "เอกซเรย์ทรวงอกและตรวจสายตา",
  Urine: "ตรวจปัสสาวะและความสมบูรณ์ของเม็ดเลือด",
  CBC: "ตรวจปัสสาวะและความสมบูรณ์ของเม็ดเลือด",
  FBS: "ตรวจระดับน้ำตาลและกรดยูริก",
  HbA1c: "ตรวจระดับน้ำตาลและกรดยูริก",
  UA: "ตรวจระดับน้ำตาลและกรดยูริก",
  Lipid: "ตรวจระดับไขมันในเลือด",
  Renal: "ตรวจการทำงานของไต",
  LFT: "ตรวจการทำงานของตับ",
  "Tumor Marker": "ตรวจสารบ่งชี้มะเร็ง",
  "US Abdomen": "ตรวจอัลตราซาวด์ช่องท้อง",
  EKG: "ตรวจคลื่นไฟฟ้าหัวใจ",
};
const sectionOrder = [...new Set(Object.values(sectionNames))];
const bloodPressureItems = ["ความดันตัวบน (SBP)", "ความดันตัวล่าง (DBP)"];
const descriptiveItems = new Set(["น้ำหนัก", "ส่วนสูง"]);
const noResult = /^(?:[-–—]+|n\/?a|ไม่ได้ตรวจ|รอผล|ไม่มีผล)$/i;

type Column = { key: string; label: string; group: string; section: string; unit: string };
type Cell = { value: string; flag: LabResult["flag"]; unit: string };

function resultEntries(visit: Transaction) {
  const results = new Map<string, LabResult>();
  for (const result of [...visit.results, ...(visit.addenda ?? []).flatMap(({ results }) => results)]) {
    const value = result.value.trim();
    if (!value || noResult.test(value)) continue;
    results.set(JSON.stringify([result.group, result.item]), { ...result, value });
  }
  if (visit.review?.ekg) {
    const { result, text } = visit.review.ekg;
    results.set(JSON.stringify(["EKG", "EKG"]), {
      group: "EKG", item: "EKG", value: text.trim() ? `${result} · ${text.trim()}` : result, unit: "", ref: "",
      flag: result === "ปกติ" ? "normal" : "abnormal",
    });
  }
  return results;
}

export function buildCompanyReport(visits: Transaction[]) {
  const columns = new Map<string, Column>();
  const people = visits.map((visit) => {
    const results = resultEntries(visit);
    const cells = new Map<string, Cell>();
    const pressure = bloodPressureItems.map((item) => results.get(JSON.stringify(["Vital Signs", item])));
    const [systolic, diastolic] = pressure;
    if (systolic && diastolic) {
      for (const item of bloodPressureItems) results.delete(JSON.stringify(["Vital Signs", item]));
      const flags = [systolic.flag, diastolic.flag];
      results.set(JSON.stringify(["Vital Signs", "ความดันโลหิต"]), {
        group: "Vital Signs", item: "ความดันโลหิต", value: `${systolic.value}/${diastolic.value}`, ref: "",
        unit: systolic.unit === diastolic.unit ? systolic.unit : "",
        flag: flags.includes("abnormal") ? "abnormal" : flags.includes("borderline") ? "borderline" : "normal",
      });
    }
    for (const [key, result] of results) {
      if (!columns.has(key)) {
        columns.set(key, { key, label: result.item, group: result.group, section: sectionNames[result.group] ?? (result.group || "รายการตรวจอื่น"), unit: result.unit });
      } else {
        const column = columns.get(key);
        if (column && column.unit !== result.unit) column.unit = "";
      }
      cells.set(key, result);
    }
    return { visit, name: visit.patientName?.trim() || customerOf(visit.hn).name, cells };
  });

  const bySection = new Map<string, Column[]>();
  for (const column of columns.values()) {
    const section = bySection.get(column.section) ?? [];
    section.push(column);
    bySection.set(column.section, section);
  }
  const sections = [...new Set([...sectionOrder, ...bySection.keys()])].flatMap((title) => {
    const fields = bySection.get(title);
    if (!fields) return [];
    const pages: { title: string; columns: Column[] }[] = [];
    for (let start = 0; start < fields.length; start += 5) {
      pages.push({ title, columns: fields.slice(start, start + 5) });
    }
    return pages;
  });
  const fields = sections.flatMap(({ columns }) => columns);
  const cbcFields = fields.filter(({ group }) => group === "CBC");
  const metrics = fields.flatMap((column) => {
    if (descriptiveItems.has(column.label)) return [];
    if (column.group !== "CBC") return [{ key: column.key, label: column.label, keys: [column.key] }];
    return column === cbcFields[0]
      ? [{ key: "cbc", label: "ความสมบูรณ์ของเม็ดเลือด (CBC)", keys: cbcFields.map(({ key }) => key) }]
      : [];
  });
  const summary = metrics.map(({ key, label, keys }) => {
    let tested = 0;
    let abnormal = 0;
    for (const { cells } of people) {
      if (keys.some((field) => cells.has(field))) tested++;
      if (keys.some((field) => {
        const cell = cells.get(field);
        return cell && cell.flag !== "normal";
      })) abnormal++;
    }
    return { key, label, tested, normal: tested - abnormal, abnormal, percent: tested ? abnormal / tested * 100 : 0 };
  });
  return { people, sections, fields, summary };
}

export function cellText(cell: Cell | undefined, column: Column) {
  if (!cell) return "—";
  return !column.unit && cell.unit ? `${cell.value} ${cell.unit}` : cell.value;
}

export function columnLabel(column: Column) {
  return column.unit ? `${column.label} (${column.unit})` : column.label;
}
