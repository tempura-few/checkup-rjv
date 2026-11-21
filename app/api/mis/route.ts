import { CUSTOMERS, TODAY, generateResults, txnId } from "@/lib/data";
import { readInbox } from "@/lib/inbox";

// ============================================================
// แหล่งข้อมูลคิวตรวจสุขภาพ — ลำดับความสำคัญ:
//   1) inbox = ข้อมูลที่ "ตัวส่งฝั่ง รพ." (ราชเวช) push เข้ามาทาง POST /api/ingest
//   2) ถ้า inbox ว่าง → ใช้ mock ในไฟล์นี้ (เดโมโดยไม่ต้องรัน sender)
//
// ตอนทำจริงแบบ pull: แทนก้อน mock ด้วยการยิง MIS ใน LAN / query replica / อ่านไฟล์ export
// ============================================================

const MIS_INVENTORY: { txn_seq: number; hn: string; package_code: string }[] = [
  { txn_seq: 9, hn: "HN0007", package_code: "PKG-B" },
  { txn_seq: 10, hn: "HN0008", package_code: "PKG-A" },
];

function mockTransactions() {
  return MIS_INVENTORY.map((m) => {
    const id = txnId(TODAY, m.txn_seq, m.hn);
    const c = CUSTOMERS.find((x) => x.hn === m.hn)!;
    return {
      tx_date: TODAY,
      txn_seq: m.txn_seq,
      hn: m.hn,
      patient_name: c.name,
      package_code: m.package_code,
      // จริง ๆ ฝั่ง MIS จะส่งผลแลปราย item + path ไฟล์ EKG (รูป) มาด้วย เช่น
      // ekg_image: "\\\\mis-file\\ekg\\20261029\\009_HN0007.gif"
      lab_items: generateResults(id, m.package_code),
    };
  });
}

export async function GET() {
  const inbox = (await readInbox()) as ReturnType<typeof mockTransactions>;
  const fromInbox = inbox.length > 0;
  const transactions = fromInbox ? inbox : mockTransactions();

  return Response.json({
    source: fromInbox ? "inbox — push จากตัวส่งฝั่ง รพ. (ราชเวช)" : "MIS@intranet (mock)",
    mis_version: "3.8.1",
    origin: fromInbox
      ? "POST /api/ingest (tools/mis-sender)"
      : "http://10.0.20.15/mis/api/txns — ที่อยู่จำลองใน LAN (production)",
    generated_at: new Date().toISOString(),
    count: transactions.length,
    transactions,
  });
}
