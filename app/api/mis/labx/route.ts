import { mis } from "@/lib/mis";
import type { LabxOption } from "@/lib/report-template";
import { errorResponse, sessionUser } from "@/lib/templates-db";

// รายการแล็บย่อยจาก MIS labx — master เปลี่ยนน้อย จึง cache 10 นาที ไม่ยิง DB รพ. ทุกครั้งที่เปิดหน้า
export const dynamic = "force-dynamic";

const TTL = 10 * 60 * 1000;
const g = globalThis as unknown as { __labxCache?: { at: number; rows: LabxOption[] } };

export async function GET() {
  try {
    await sessionUser();
    if (!g.__labxCache || Date.now() - g.__labxCache.at > TTL) {
      g.__labxCache = { at: Date.now(), rows: await mis.listLabx() };
    }
    return Response.json({ rows: g.__labxCache.rows });
  } catch (e) {
    return errorResponse(e);
  }
}
