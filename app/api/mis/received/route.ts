import { auth } from "@/lib/auth";
import { mis } from "@/lib/mis";

// POST /api/mis/received {vns: string[]} → {[vn]: ชื่อรายการที่มีผลแล้ว}
// ใช้ตามผลที่ออกช้าของเคสที่แพทย์เซ็นฉบับแรกไปแล้ว (query เดียวต่อรอบ ไม่ดึงค่าผล)
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { vns } = (await req.json().catch(() => ({}))) as { vns?: unknown };
  const list = Array.isArray(vns) ? vns.filter((v): v is string => typeof v === "string" && /^[\w-]{1,40}$/.test(v)).slice(0, 500) : [];
  try {
    return Response.json(await mis.receivedItems(list));
  } catch (e) {
    console.error("[mis] receivedItems failed", e);
    return Response.json({ error: "เชื่อมต่อ MIS ไม่ได้" }, { status: 502 });
  }
}
