import type { LabResult } from "../data";
import type { LabxOption, PreoLabItem, PreoPackage } from "../report-template";

// ============================================================
// สัญญาข้อมูลระหว่างระบบเรา ↔ MIS (อ่านอย่างเดียว)
// ฝั่ง รพ. เปิดให้ผ่าน DB view 2 ตัว: v_checkup_queue, v_checkup_result
// ============================================================

// หนึ่งแถว = หนึ่ง visit ตรวจสุขภาพ (ไม่มีค่าผลแลป — แค่สถานะพอสำหรับหน้าคิว)
export type MisQueueRow = {
  vn: string; // เลข visit ใน MIS — key ที่ใช้ดึงผล
  date: string; // yyyy-mm-dd
  txn: number; // ลำดับคิวในวันนั้น
  hn: string;
  name: string;
  sex?: "ชาย" | "หญิง"; // ใช้เลือกเกณฑ์ปกติตามเพศ
  packageCode: string; // preo.code ของชุดแรกที่เป็นตรวจสุขภาพ (แสดงผล)
  preoTxns: number[]; // ชุดตรวจสุขภาพทั้งหมดของ visit (preo.txn) — visit หนึ่งมีได้หลายชุด
  companyId?: string;
  resultsReady: boolean; // MIS แจ้งว่าผลครบ (ระบบเราตรวจซ้ำเทียบกับรายการในแพ็กเกจเอง)
  resultCount: number;
  receivedItems: string[]; // ชื่อรายการที่มีผลแล้วใน MIS — ใช้หาว่าขาดอะไร
  updatedAt: string; // ISO — ผลล่าสุดใน visit นี้เปลี่ยนเมื่อไหร่
};

export type MisResults = {
  vn: string;
  items: LabResult[]; // ค่าดิบจาก MIS (flag คำนวณใหม่ฝั่งเราตาม mapping)
  hash: string; // sha-256 ของค่าดิบ — ใช้เทียบว่า MIS แก้ค่าหลังเราดึงมาหรือไม่
  fetchedAt: string;
};

export interface MisSource {
  name: string;
  // checkupPreos = preo.txn ที่จับคู่เป็นตรวจสุขภาพแล้ว (ตาราง PreoMap) — visit ที่ไม่มีชุดเหล่านี้ไม่เข้าคิว
  listQueue(date: string, checkupPreos: number[]): Promise<MisQueueRow[]>;
  getResults(vn: string): Promise<Omit<MisResults, "hash" | "fetchedAt"> | null>;
  // รายการที่มีผลแล้วของหลาย visit (ใช้ตามผลที่ออกช้าของเคสที่เซ็นไปแล้ว)
  receivedItems(vns: string[]): Promise<Record<string, string[]>>;
  findPreosByCode(code: string): Promise<PreoPackage[]>;
  listPreoLabItems(preoIds: number[]): Promise<Map<number, PreoLabItem[]>>;
  // รายการแล็บย่อยทั้งหมดจาก labx — ใช้เลือกรายการเข้าหัวข้อผลสรุป
  listLabx(): Promise<LabxOption[]>;
}
