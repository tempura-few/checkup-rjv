import type { LabResult } from "../data";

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
  packageCode: string;
  companyId?: string;
  resultsReady: boolean; // ผลครบตามแพ็กเกจแล้ว
  resultCount: number;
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
  listQueue(date: string): Promise<MisQueueRow[]>;
  getResults(vn: string): Promise<Omit<MisResults, "hash" | "fetchedAt"> | null>;
}
