import { auth } from "@/lib/auth";
import { getResults } from "@/lib/mis";

// GET /api/mis/results?vn=...
// ผลแลปของ visit เดียวจาก MIS แบบสด + hash (ใช้ทั้งตอนเริ่มใบประเมินและตอนเทียบก่อนแพทย์เซ็น)
// ไม่บันทึกอะไรฝั่ง server — การเก็บ snapshot เกิดเมื่อเจ้าหน้าที่กด "เริ่มใบประเมิน" เท่านั้น
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const vn = new URL(req.url).searchParams.get("vn") ?? "";
  if (!/^[\w-]{1,40}$/.test(vn)) return Response.json({ error: "vn ไม่ถูกต้อง" }, { status: 400 });
  try {
    const r = await getResults(vn);
    if (!r) return Response.json({ error: "ไม่พบ visit นี้ใน MIS" }, { status: 404 });
    return Response.json(r);
  } catch (e) {
    console.error("[mis] getResults failed", e);
    return Response.json({ error: "เชื่อมต่อ MIS ไม่ได้" }, { status: 502 });
  }
}
