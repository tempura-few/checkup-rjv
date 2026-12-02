import { NextResponse } from "next/server";

// ตัวกลางจองเคสของแพทย์ — เก็บในหน่วยความจำของ server (ทุกเบราว์เซอร์/ทุกเครื่องที่เข้า server เดียวกันเห็นตรงกัน)
// ของจริงให้ย้ายไปเก็บตาราง claim ใน Postgres (unique ต่อ case) ส่วนหน้าตาไม่ต้องแก้
const TTL = 15 * 60 * 1000;
type Claim = { doctor: string; at: number; beat: number };
const g = globalThis as unknown as { __claims?: Record<string, Claim> };
const store = (g.__claims ??= {});

function sweep() {
  const now = Date.now();
  for (const k of Object.keys(store)) if (now - store[k].beat >= TTL) delete store[k];
}

export const dynamic = "force-dynamic";

export async function GET() {
  sweep();
  return NextResponse.json({ claims: store, now: Date.now() });
}

export async function POST(req: Request) {
  sweep();
  const { action, id, doctor } = (await req.json()) as { action: string; id: string; doctor: string };
  if (!id || !doctor) return NextResponse.json({ ok: false, error: "bad request" }, { status: 400 });
  const cur = store[id];
  const now = Date.now();
  if (action === "claim") {
    if (cur && cur.doctor !== doctor) return NextResponse.json({ ok: false, by: cur.doctor });
    // หมอ 1 ท่านถือได้ทีละ 1 เคส — ต้องตรวจเคสเดิมให้เสร็จ (หรือคืนเข้าคิว) ก่อนเลือกเคสถัดไป
    const other = Object.keys(store).find((k) => k !== id && store[k].doctor === doctor);
    if (other) return NextResponse.json({ ok: false, active: other });
    store[id] = { doctor, at: cur?.at ?? now, beat: now };
    return NextResponse.json({ ok: true });
  }
  if (action === "heartbeat") {
    if (cur?.doctor === doctor) cur.beat = now;
    return NextResponse.json({ ok: cur?.doctor === doctor, by: cur?.doctor });
  }
  if (action === "release") {
    if (cur?.doctor === doctor) delete store[id];
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false, error: "unknown action" }, { status: 400 });
}
