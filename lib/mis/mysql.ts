import { labResults, labStatus, preoLabItems, queueOrder, sexOf, vitalsFromReg, type LabRow, type LabxRow, type PreordLabRow } from "./misw";
import type { LabxOption } from "../report-template";
import type { MisQueueRow, MisSource } from "./types";

// ============================================================
// MIS จริง — อ่านตารางของ MISW ตรง ๆ (MySQL 5.0, MyISAM, tis620) แบบอ่านอย่างเดียว
// ควรต่อ read replica · user ต้องมีแค่ GRANT SELECT บน reg, mis, lab, labx, preord_ad, preord, preo
// ความหมายของแต่ละช่อง: docs/misw-data-dictionary.md (IT ยืนยันแล้ว)
//
// คีย์:
//   MisQueueRow.vn  = reg.txn (running ไม่ซ้ำ — ทุกตารางสั่งเชื่อมด้วย txn)
//   MisQueueRow.txn = reg.vn  (ลำดับลงทะเบียนในวัน "001" — ใช้เรียงคิว)
// visit ตรวจสุขภาพ = visit ที่มีชุด order (preord_ad) ที่จับคู่เป็นตรวจสุขภาพแล้ว (PreoMap)
// ชื่อรายการที่ส่งออก = ตำแหน่งต้นทาง (reg.wt, lab.L01:BUN) — หน้าเว็บแปลงเป็นชื่อในรายงานตามหน้า Mapping
// ยังไม่ได้: lis (สถานะ reported), radlbl (ผลอ่าน X-ray), doc (ชื่อแพทย์), tbllu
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
    database: process.env.MIS_DB_NAME ?? "mis",
    // ตาราง MISW เป็น tis620 — ให้ server แปลงเป็น utf8 ตอนส่ง (MySQL 5.0 ไม่มี utf8mb4)
    // ถ้าภาษาไทยเพี้ยน ลอง MIS_DB_CHARSET=TIS620_THAI_CI
    charset: process.env.MIS_DB_CHARSET ?? "UTF8_GENERAL_CI",
    connectionLimit: 4, // จำกัด — ไม่ให้เราไปกด DB ของ รพ.
    connectTimeout: 5000,
    dateStrings: true,
  });
  return g.__misPool;
}

async function q<T>(sql: string, params: unknown[]): Promise<T[]> {
  const [rows] = await (await pool()).query(sql, params);
  return rows as T[];
}

// กรองเฉพาะ visit ห้อง/ประเภทการมาที่เป็นตรวจสุขภาพ (รอรหัสจาก tbllu — ไม่ตั้ง = ไม่กรอง)
function visitFilter(): { sql: string; params: string[] } {
  const parts: string[] = [];
  const params: string[] = [];
  if (process.env.MIS_CHECKUP_COMEFOR) {
    parts.push("r.comefor = ?");
    params.push(process.env.MIS_CHECKUP_COMEFOR);
  }
  if (process.env.MIS_CHECKUP_ROOM) {
    parts.push("r.room = ?");
    params.push(process.env.MIS_CHECKUP_ROOM);
  }
  return { sql: parts.map((p) => ` AND ${p}`).join(""), params };
}

const LAB_COLS = "txn, code, name, lst, rep, date, time";
const VITAL_COLS = "wt, under, bp, bp2, pulse, pulse2";

// master แลปของรหัสแลปที่ปรากฏใน rows (หน่วย + ค่าปกติตามเพศ)
async function labxFor(rows: LabRow[]): Promise<LabxRow[]> {
  const codes = [...new Set(rows.map((r) => r.code))];
  if (!codes.length) return [];
  return q<LabxRow>(
    "SELECT title, item, name, unit, normal, mnormal, fnormal FROM labx WHERE cancel = 0 AND title IN (?)",
    [codes]
  );
}

// รายการที่มีผลแล้ว = vital signs ใน reg + แลปที่มีค่า
function received(reg: Record<string, unknown> | undefined, labs: LabRow[]) {
  const s = labStatus(labs);
  const vitals = reg ? vitalsFromReg(reg).map((v) => v.item) : [];
  return { ...s, received: [...vitals, ...s.received] };
}

async function labRows(txns: string[]): Promise<Map<string, LabRow[]>> {
  const by = new Map<string, LabRow[]>(txns.map((t) => [t, []]));
  if (!txns.length) return by;
  const rows = await q<LabRow>(`SELECT ${LAB_COLS} FROM lab WHERE txn IN (?) ORDER BY ser`, [txns]);
  for (const r of rows) by.get(String(r.txn))?.push(r);
  return by;
}

type QueueSql = {
  txn: number;
  vn: string;
  date: string;
  time: string | null;
  hn: string;
  ttl: string | null;
  name: string | null;
  lname: string | null;
  sex: string | null;
  comp: string | null;
  package_code: string | null;
  preo_txns: string | null;
} & Record<string, unknown>;

async function labxOptions(codes?: string[]): Promise<LabxOption[]> {
  // แถวหัวกลุ่มมี title = 'LABX' · แถวรายการย่อย title = รหัสแลป (L03), item = ชื่อ, ser = คีย์
  const rows = await q<{ title: string; name: string | null; ser: number; item: string; unit: string | null }>(
    `SELECT title, name, ser, item, unit FROM labx
      WHERE cancel = 0 AND title <> 'LABX' AND item <> ''${codes ? ' AND title IN (?)' : ''}
      ORDER BY title, ser`,
    codes ? [codes] : []
  );
  return rows
    .map((r) => ({
      code: String(r.title).trim(),
      group: String(r.name ?? "").trim(),
      ser: Number(r.ser),
      item: String(r.item).trim(),
      unit: String(r.unit ?? "").replace(/\s*\*?\s*$/, "").trim(),
    }))
    .filter((r) => r.item && !/^(@|<<|#)/.test(r.item));
}

export const mysqlSource: MisSource = {
  name: `MISW (MySQL @ ${process.env.MIS_DB_HOST ?? "?"})`,

  async listQueue(date, checkupPreos) {
    if (!checkupPreos.length) return []; // ยังไม่ได้จับคู่ชุดตรวจ = ยังไม่มีคิว
    const f = visitFilter();
    // MySQL 5.0: ใช้ subquery แทน window function · visit หนึ่งมีได้หลายชุด
    const list = await q<QueueSql>(
      `SELECT r.txn, r.vn, r.date, r.time, r.hn, r.ttl, r.name, r.lname, r.sex, m.comp,
              r.wt, r.under, r.bp, r.bp2, r.pulse, r.pulse2,
              (SELECT p.code FROM preord_ad a JOIN preo p ON p.txn = a.ord_ser
                WHERE a.txn = r.txn AND a.cancel = 0 AND a.ord_ser IN (?)
                ORDER BY a.date_ord, p.txn LIMIT 1) AS package_code,
              (SELECT GROUP_CONCAT(DISTINCT a.ord_ser) FROM preord_ad a
                WHERE a.txn = r.txn AND a.cancel = 0 AND a.ord_ser IN (?)) AS preo_txns
         FROM reg r
         LEFT JOIN mis m ON m.hn = r.hn
        WHERE r.date = ?${f.sql}
          AND EXISTS (SELECT 1 FROM preord_ad a WHERE a.txn = r.txn AND a.cancel = 0 AND a.ord_ser IN (?))
        ORDER BY r.vn`,
      [checkupPreos, checkupPreos, date, ...f.params, checkupPreos]
    );
    const labs = await labRows(list.map((r) => String(r.txn)));
    return list.map((r): MisQueueRow => {
      const s = received(r, labs.get(String(r.txn)) ?? []);
      const at = s.lastAt ?? `${String(r.date).slice(0, 10)} ${r.time ?? "00:00"}`;
      return {
        vn: String(r.txn),
        date: String(r.date).slice(0, 10),
        txn: queueOrder(r.vn),
        hn: String(r.hn).trim(),
        name: `${String(r.ttl ?? "").trim()}${String(r.name ?? "").trim()} ${String(r.lname ?? "").trim()}`.trim(),
        sex: sexOf(r.sex),
        packageCode: String(r.package_code ?? "").trim(),
        preoTxns: String(r.preo_txns ?? "").split(",").filter(Boolean).map(Number),
        companyId: r.comp?.trim() || undefined, // mis.comp = ชื่อบริษัท (ยังไม่มีตาราง master บริษัท)
        resultsReady: s.ready,
        resultCount: s.received.length,
        receivedItems: s.received,
        updatedAt: toIso(at),
      };
    });
  },

  async getResults(vn) {
    const [reg] = await q<Record<string, unknown>>(
      `SELECT txn, sex, ${VITAL_COLS} FROM reg WHERE txn = ?`,
      [vn]
    );
    if (!reg) return null;
    const sex = sexOf(reg.sex);
    const rows = (await labRows([vn])).get(vn) ?? [];
    const labx = await labxFor(rows);
    return { vn, items: [...vitalsFromReg(reg), ...labResults(rows, labx, sex)] };
  },

  async receivedItems(vns) {
    if (!vns.length) return {};
    const labs = await labRows(vns);
    const regs = await q<Record<string, unknown>>(`SELECT txn, ${VITAL_COLS} FROM reg WHERE txn IN (?)`, [vns]);
    const regBy = new Map(regs.map((r) => [String(r.txn), r]));
    return Object.fromEntries(vns.map((v) => [v, received(regBy.get(v), labs.get(v) ?? []).received]));
  },

  async findPreosByCode(code) {
    const rows = await q<{ txn: number; code: string; name: string | null }>(
      "SELECT txn, code, name FROM preo WHERE code = ? ORDER BY txn DESC",
      [code]
    );
    return rows.map((row) => ({
      preoTxn: Number(row.txn),
      preoCode: row.code.trim(),
      preoName: String(row.name ?? "").trim(),
    }));
  },

  async listPreoLabItems(preoIds) {
    if (!preoIds.length) return new Map();
    const rows = await q<PreordLabRow>(
      "SELECT txn, code, name, lst FROM preord WHERE txn IN (?) AND what = 'L' ORDER BY txn, ser",
      [preoIds]
    );
    const codes = [...new Set(rows.map((row) => row.code.trim()).filter(Boolean))];
    return preoLabItems(rows, codes.length ? await labxOptions(codes) : []);
  },

  async listLabx() {
    return labxOptions();
  },
};

// "yyyy-mm-dd HH:MM" เวลาไทย → ISO
function toIso(local: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})/.exec(local);
  if (!m) return new Date().toISOString();
  return new Date(`${m[1]}T${m[2].padStart(2, "0")}:${m[3]}:00+07:00`).toISOString();
}
