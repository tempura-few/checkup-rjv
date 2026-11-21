import { auth } from "@/lib/auth";
import { amendMock } from "@/lib/mis/mock";

// POST /api/mis/mock-amend {vn} — dev เท่านั้น: จำลองว่า LIS แก้ค่าผลหลังเราดึงไปแล้ว
// ใช้ทดสอบการเทียบค่าก่อนแพทย์เซ็น · ปิดเมื่อใช้ MIS จริงหรือ production
export async function POST(req: Request) {
  if (process.env.MIS_SOURCE === "mysql" || process.env.NODE_ENV === "production") {
    return Response.json({ error: "not available" }, { status: 404 });
  }
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return Response.json({ error: "unauthorized" }, { status: 401 });
  const { vn } = (await req.json().catch(() => ({}))) as { vn?: string };
  const changed = vn ? amendMock(vn) : null;
  if (!changed) return Response.json({ error: "vn ไม่ถูกต้อง" }, { status: 400 });
  return Response.json({ ok: true, vn, changed });
}
