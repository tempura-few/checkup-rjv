import type { MisQueueRow, MisSource } from "./types";

// ============================================================
// MIS จริง — อ่านจาก DB view บน read replica ของ รพ. (MySQL/MariaDB)
// user ต้องมีแค่ GRANT SELECT บน 2 view นี้ — ดู README หัวข้อ "เชื่อม MIS"
//   v_checkup_queue : vn, visit_date, txn_seq, hn, patient_name, sex, package_code,
//                     company_code, result_ready (0/1), result_count, updated_at
//   v_checkup_result: vn, group_name, item_name, result_value, unit, ref_range
// ชื่อรายการ (item_name) ต้องตรงกับชื่อรายการในหน้า Mapping
// ============================================================

type Pool = import("mysql2/promise").Pool;
const g = globalThis as unknown as { __misPool?: Pool };

async function pool(): Promise<Pool> {
  if (g.__misPool) return g.__misPool;
  const mysql = await import("mysql2/promise");
  g.__misPool = mysql.createPool({
    host: process.env.MIS_DB_HOST,
    port: Number(process.env.MIS_DB_PORT ?? 3306),
    user: process.env.MIS_DB_USER,
    password: process.env.MIS_DB_PASS,
    database: process.env.MIS_DB_NAME,
    connectionLimit: 4, // จำกัด — ไม่ให้เราไปกด DB ของ รพ.
    connectTimeout: 5000,
    dateStrings: true,
  });
  return g.__misPool;
}

export const mysqlSource: MisSource = {
  name: `MIS (MySQL view @ ${process.env.MIS_DB_HOST ?? "?"})`,
  async listQueue(date) {
    const [rows] = await (await pool()).query(
      `SELECT vn, visit_date, txn_seq, hn, patient_name, sex, package_code, company_code,
              result_ready, result_count, updated_at
         FROM v_checkup_queue WHERE visit_date = ? ORDER BY txn_seq`,
      [date]
    );
    const list = rows as Record<string, unknown>[];
    const received = await mysqlSource.receivedItems(list.map((r) => String(r.vn)));
    return list.map(
      (r): MisQueueRow => ({
        vn: String(r.vn),
        date: String(r.visit_date).slice(0, 10),
        txn: Number(r.txn_seq),
        hn: String(r.hn),
        name: String(r.patient_name ?? ""),
        // MISW เก็บเพศเป็นตัวอักษรไทยตัวเดียว (ช / ญ) — รองรับรูปแบบอื่นไว้ด้วย
        sex: /^(m|1|ช|ชาย|male)$/i.test(String(r.sex ?? "").trim()) ? "ชาย" : /^(f|2|ญ|หญิง|female)$/i.test(String(r.sex ?? "").trim()) ? "หญิง" : undefined,
        packageCode: String(r.package_code),
        companyId: r.company_code ? String(r.company_code) : undefined,
        resultsReady: Number(r.result_ready) === 1,
        resultCount: Number(r.result_count ?? 0),
        receivedItems: received[String(r.vn)] ?? [],
        updatedAt: new Date(String(r.updated_at)).toISOString(),
      })
    );
  },
  async getResults(vn) {
    const [rows] = await (await pool()).query(
      `SELECT group_name, item_name, result_value, unit, ref_range
         FROM v_checkup_result WHERE vn = ? ORDER BY group_name, item_name`,
      [vn]
    );
    const list = rows as Record<string, unknown>[];
    return {
      vn,
      items: list.map((r) => ({
        group: String(r.group_name ?? ""),
        item: String(r.item_name),
        value: String(r.result_value ?? ""),
        unit: String(r.unit ?? ""),
        ref: String(r.ref_range ?? ""),
        flag: "normal" as const,
      })),
    };
  },
  async receivedItems(vns) {
    const out: Record<string, string[]> = Object.fromEntries(vns.map((v) => [v, []]));
    if (!vns.length) return out;
    const [rows] = await (await pool()).query(
      `SELECT vn, item_name FROM v_checkup_result
        WHERE vn IN (?) AND result_value IS NOT NULL AND result_value <> ''`,
      [vns]
    );
    for (const r of rows as Record<string, unknown>[]) (out[String(r.vn)] ??= []).push(String(r.item_name));
    return out;
  },
};
