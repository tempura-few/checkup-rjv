import { appendInbox, readInbox } from "@/lib/inbox";

// ============================================================
// /api/ingest — จุดรับข้อมูลที่ "ตัวส่ง" ฝ่าย รพ. (ราชเวช) push ออกมา
// รันฝั่ง server ของระบบรายงาน · กันด้วย token ง่าย ๆ (production: mTLS/IP whitelist)
// ข้อมูลที่รับจะถูกเก็บเข้า inbox (data/inbox.json) แล้ว Dashboard ดึงไปผ่าน /api/mis
// ============================================================

const TOKEN = process.env.INGEST_TOKEN ?? "RAJAVEJ-DEMO-TOKEN";

export async function POST(req: Request) {
  if (req.headers.get("x-ingest-token") !== TOKEN) {
    return Response.json({ error: "unauthorized: x-ingest-token ไม่ถูกต้อง" }, { status: 401 });
  }
  const body = (await req.json()) as {
    hospital?: string;
    transactions?: { id?: string }[];
  };
  const incoming = (body.transactions ?? []).filter((t) => t && t.id);
  const inbox = (await readInbox()) as { id: string }[];
  const known = new Set(inbox.map((t) => t.id));
  const added = incoming.filter((t) => !known.has(t.id as string));
  let total = inbox.length;
  if (added.length) {
    total = await appendInbox(added);
  }
  return Response.json({
    accepted: added.length,
    skipped_duplicate: incoming.length - added.length,
    inbox_total: total,
    from: body.hospital ?? "unknown",
  });
}

// สำหรับ debug: ดูสถานะ inbox
export async function GET() {
  const inbox = (await readInbox()) as { id: string; hn?: string }[];
  return Response.json({
    count: inbox.length,
    ids: inbox.map((t) => t.id),
    hint: "Dashboard > Sync จะดึงข้อมูลชุดนี้เข้าคิวงาน",
  });
}
