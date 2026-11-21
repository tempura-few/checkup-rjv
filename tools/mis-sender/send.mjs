#!/usr/bin/env node
// ============================================================
// mis-sender — ตัวส่งข้อมูลตรวจสุขภาพ "ออก" จากระบบ รพ. (ราชเวช)
// วางสคริปต์นี้บนเครื่องใน LAN ของ รพ. แล้วตั้ง cron ให้รันเป็นรอบ
//
//   SOURCE=mock  → ใช้ข้อมูลตัวอย่าง (ทดสอบระบบปลายทาง)
//   SOURCE=mysql → ดึงจาก MIS (DataSoft) ตรง ๆ ผ่าน read-only user
//
// วิธีรัน:  node send.mjs
// ตั้งค่า:  TARGET_URL, INGEST_TOKEN, SOURCE, DB_HOST, DB_USER, DB_PASS, DB_NAME
// cron ตัวอย่าง (ทุก 5 นาที):  */5 * * * * cd /opt/mis-sender && /usr/bin/node send.mjs >> send.log 2>&1
// ============================================================

const TARGET_URL = process.env.TARGET_URL ?? "http://localhost:3000/api/ingest";
const TOKEN = process.env.INGEST_TOKEN ?? "RAJAVEJ-DEMO-TOKEN";
const SOURCE = process.env.SOURCE ?? "mock";
const HOSPITAL = process.env.HOSPITAL_NAME ?? "รพ.ราชเวช เชียงใหม่";

// ---------- ดึงข้อมูลจาก MIS ----------
async function pullFromMis() {
  if (SOURCE === "mysql") {
    // ต้อง npm install mysql2 ในโฟลเดอร์นี้ก่อน
    const mysql = await import("mysql2/promise");
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST ?? "10.0.20.15",
      user: process.env.DB_USER ?? "report_ro", // read-only เท่านั้น
      password: process.env.DB_PASS ?? "",
      database: process.env.DB_NAME ?? "mis_hosp",
    });
    // ตัวอย่าง query โครง DataSoft-like — ปรับชื่อตาราง/คอลัมน์ตาม schema จริงที่ได้จาก รพ.
    const [rows] = await conn.execute(`
      SELECT v.visit_date AS tx_date, v.vn AS txn_seq, v.hn, p.name AS patient_name,
             v.pkg_code AS package_code
      FROM visit v JOIN patient p ON p.hn = v.hn
      WHERE v.clinic_code = 'CHKUP'
        AND v.visit_date = CURDATE()
        AND v.exported_at IS NULL
      ORDER BY v.vn
    `);
    const [labs] = await conn.execute(`
      SELECT l.vn, l.item_code, l.result_value, l.result_unit, l.ref_range
      FROM lab_result l WHERE l.vn IN (${rows.map(() => "?").join(",")})
    `, rows.map((r) => r.txn_seq));
    await conn.execute(`UPDATE visit SET exported_at = NOW() WHERE vn IN (?)`, [
      rows.map((r) => r.txn_seq),
    ]); // กันส่งซ้ำ
    await conn.end();
    return rows.map((r) => ({
      id: `${String(r.tx_date).slice(0, 10).replaceAll("-", "")}-${String(r.txn_seq).padStart(3, "0")}-${r.hn}`,
      tx_date: r.tx_date,
      txn_seq: r.txn_seq,
      hn: r.hn,
      patient_name: r.patient_name,
      package_code: r.package_code,
      lab_items: labs
        .filter((l) => l.vn === r.txn_seq)
        .map((l) => ({
          group: l.item_code,
          item: l.item_code,
          value: l.result_value,
          unit: l.result_unit ?? "",
          ref: l.ref_range ?? "",
          flag: "normal",
        })),
    }));
  }

  // SOURCE=mock — ข้อมูลตัวอย่างรูปแแบบเดียวกับที่ MIS จะส่ง
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: `${today.replaceAll("-", "")}-011-HN0007`,
      tx_date: today,
      txn_seq: 11,
      hn: "HN0007",
      patient_name: "อนันต์ พัฒนา",
      package_code: "PKG-B",
      lab_items: [
        { group: "CBC", item: "Hemoglobin", value: "14.8", unit: "g/dL", ref: "12.5–17.0", flag: "normal" },
        { group: "CBC", item: "WBC", value: "6200", unit: "/µL", ref: "4,000–10,000", flag: "normal" },
        { group: "FBS", item: "Fasting Blood Sugar", value: "112", unit: "mg/dL", ref: "70–100", flag: "abnormal" },
        { group: "Lipid", item: "Total Cholesterol", value: "218", unit: "mg/dL", ref: "< 200", flag: "abnormal" },
      ],
    },
    {
      id: `${today.replaceAll("-", "")}-012-HN0008`,
      tx_date: today,
      txn_seq: 12,
      hn: "HN0008",
      patient_name: "มาลี ขยันขันแข็ง",
      package_code: "PKG-A",
      lab_items: [
        { group: "CBC", item: "Hemoglobin", value: "13.2", unit: "g/dL", ref: "12.0–16.0", flag: "normal" },
        { group: "FBS", item: "Fasting Blood Sugar", value: "88", unit: "mg/dL", ref: "70–100", flag: "normal" },
      ],
    },
  ];
}

// ---------- push ออกไประบบรายงาน ----------
const transactions = await pullFromMis();
if (transactions.length === 0) {
  console.log(`[${new Date().toISOString()}] ${HOSPITAL}: ไม่มีคิวใหม่ — ไม่ได้ส่ง`);
  process.exit(0);
}

const res = await fetch(TARGET_URL, {
  method: "POST",
  headers: { "content-type": "application/json", "x-ingest-token": TOKEN },
  body: JSON.stringify({ hospital: HOSPITAL, transactions }),
});
const out = await res.json();
if (!res.ok) {
  console.error(`[${new Date().toISOString()}] ส่งล้มเหลว HTTP ${res.status}:`, out);
  process.exit(1);
}
console.log(`[${new Date().toISOString()}] ${HOSPITAL}: ส่ง ${transactions.length} รายการ →`, out);
