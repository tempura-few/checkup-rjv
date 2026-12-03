import type { NextRequest } from "next/server";
import type { PreoEntry } from "@/lib/report-template";
import { HttpError, clearPreoMap, errorResponse, listPreoMaps, readSettingsBody, sessionUser, setPreoMap } from "@/lib/templates-db";
import { clearQueueCache, mis } from "@/lib/mis";

export const dynamic = "force-dynamic";

function requirePreoCode(value: unknown): string {
  const code = typeof value === "string" ? value.trim() : "";
  if (!code || code.length > 200) throw new HttpError(400, "กรุณาระบุรหัสชุดตรวจไม่เกิน 200 ตัวอักษร");
  return code;
}

export async function GET(request: NextRequest) {
  try {
    await sessionUser();
    const code = request.nextUrl.searchParams.get("code");
    if (code === null) {
      const maps = await listPreoMaps();
      return Response.json({
        rows: maps.map((map) => ({ preoTxn: map.preoTxn, preoCode: map.preoCode, preoName: map.preoName, map })),
      });
    }

    const packages = await mis.findPreosByCode(requirePreoCode(code));
    const maps = packages.length ? await listPreoMaps(packages.map(({ preoTxn }) => preoTxn)) : [];
    const byTxn = new Map(maps.map((map) => [map.preoTxn, map]));
    const rows: PreoEntry[] = packages.map((pack) => ({ ...pack, map: byTxn.get(pack.preoTxn) ?? null }));
    return Response.json({ rows });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await sessionUser(["ADMIN", "STAFF"]);
    const body = await readSettingsBody(request);
    if (body.action === "clear") {
      await clearPreoMap(body.preoTxn);
      clearQueueCache();
      return Response.json({ ok: true });
    }

    const packages = await mis.findPreosByCode(requirePreoCode(body.preoCode));
    const pack = packages.find(({ preoTxn }) => preoTxn === body.preoTxn);
    if (!pack) throw new HttpError(404, "ไม่พบชุดตรวจนี้ใน MIS กรุณาค้นหารหัสใหม่");

    const map = await setPreoMap({ ...body, ...pack }, user.name);
    clearQueueCache();
    return Response.json({ map });
  } catch (error) {
    return errorResponse(error);
  }
}
