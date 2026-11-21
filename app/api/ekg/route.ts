import { createHash } from "node:crypto";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// ============================================================
// POST /api/ekg — เจ้าหน้าที่แนบไฟล์ภาพ EKG จากเครื่องตรวจ
// เก็บเป็น dataURL (base64) ลงตาราง EkgImage
// ============================================================

const ALLOWED = /^data:image\/(png|jpe?g|gif|webp);base64,/;
const MAX_CHARS = 7_000_000; // ≈ 5MB binary (base64 +33%)

export async function POST(req: Request) {
  const session = await auth();
  const role = session?.user?.role;
  if (!role || (role !== "ADMIN" && role !== "STAFF")) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { dataUrl?: unknown; fileName?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }

  const dataUrl = typeof body.dataUrl === "string" ? body.dataUrl : "";
  const fileName = typeof body.fileName === "string" ? body.fileName : null;

  if (!ALLOWED.test(dataUrl)) {
    return Response.json({ error: "รองรับเฉพาะไฟล์ภาพ PNG/JPEG/GIF/WEBP" }, { status: 400 });
  }
  if (dataUrl.length > MAX_CHARS) {
    return Response.json({ error: "ไฟล์ใหญ่เกิน 5MB" }, { status: 413 });
  }

  const mimeType = dataUrl.slice(5, dataUrl.indexOf(";"));
  const hash = createHash("sha256").update(dataUrl).digest("hex");

  const saved = await prisma.ekgImage.create({
    data: { dataUrl, fileName, mimeType, hash },
  });

  return Response.json({ ok: true, id: saved.id });
}
