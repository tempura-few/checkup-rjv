import { auth } from "@/lib/auth";
import { QUEUE_CACHE_MS, getQueue, mis, todayTH } from "@/lib/mis";

// GET /api/mis/queue?date=yyyy-mm-dd[&fresh=1]
// คิวตรวจสุขภาพจาก MIS แบบสด (อ่านอย่างเดียว) — ไม่มีค่าผลแลป มีแค่สถานะ
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? todayTH();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: "date ต้องเป็น yyyy-mm-dd" }, { status: 400 });
  }
  try {
    const { rows, at } = await getQueue(date, url.searchParams.get("fresh") === "1");
    return Response.json({ source: mis.name, date, cachedAt: new Date(at).toISOString(), cacheMs: QUEUE_CACHE_MS, rows });
  } catch (e) {
    console.error("[mis] listQueue failed", e);
    return Response.json({ error: "เชื่อมต่อ MIS ไม่ได้" }, { status: 502 });
  }
}
