import { prisma } from "./db";
import { auth, type SessionUser } from "./auth";
import { itemKey, type ItemDTO, type ItemInput, type ItemSource, type PreoLabItem, type PreoMapDTO, type TopicDTO } from "./report-template";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function sessionUser(roles?: SessionUser["role"][]): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new HttpError(401, "กรุณาเข้าสู่ระบบ");
  if (roles && !roles.includes(session.user.role)) throw new HttpError(403, "ไม่มีสิทธิ์แก้ไขการตั้งค่านี้");
  return session.user;
}

function hasCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
  if (hasCode(error, "P2002")) return Response.json({ error: "มีรายการนี้อยู่แล้ว" }, { status: 409 });
  if (hasCode(error, "P2025")) return Response.json({ error: "ไม่พบรายการที่ต้องการแก้ไข" }, { status: 404 });
  if (hasCode(error, "P2003")) return Response.json({ error: "ข้อมูลที่อ้างถึงมีการเปลี่ยนแปลง กรุณาโหลดใหม่" }, { status: 409 });
  console.error(error);
  return Response.json({ error: "เกิดข้อผิดพลาดฝั่ง server" }, { status: 500 });
}

export async function readSettingsBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "ข้อมูลที่ส่งมาไม่ถูกต้อง");
  }
  return { ...body };
}

function requireName(value: unknown, label: string): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 200) throw new HttpError(400, `กรุณาระบุ${label}ไม่เกิน 200 ตัวอักษร`);
  return name;
}

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2_147_483_647;
}

function requireId(value: unknown, label: string): number {
  if (!isId(value)) throw new HttpError(400, `${label}ไม่ถูกต้อง`);
  return value;
}

function readIds(values: unknown, label: string): number[] {
  if (!Array.isArray(values) || !values.every(isId)) throw new HttpError(400, `${label}ไม่ถูกต้อง`);
  return [...new Set(values)];
}

function isItemSource(value: unknown): value is ItemSource {
  return value === "lab" || value === "rad" || value === "etc" || value === "manual";
}

const itemFields = { id: true, name: true, source: true, code: true, ser: true } as const;

export async function listItems(): Promise<ItemDTO[]> {
  return prisma.item.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }], select: itemFields });
}

export async function listTopics(): Promise<TopicDTO[]> {
  const rows = await prisma.resultTopic.findMany({
    orderBy: [{ sort: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      sort: true,
      active: true,
      items: { orderBy: [{ sort: "asc" }, { itemId: "asc" }], select: { item: { select: itemFields } } },
    },
  });
  return rows.map(({ items, ...topic }) => ({ ...topic, items: items.map(({ item }) => item) }));
}

export async function saveItem(body: Record<string, unknown>): Promise<number> {
  const name = requireName(body.name, "ชื่อรายการตรวจ");
  if (body.id != null) {
    const id = requireId(body.id, "รหัสรายการตรวจ");
    await prisma.item.update({ where: { id }, data: { name } });
    return id;
  }

  const { source } = body;
  if (!isItemSource(source)) throw new HttpError(400, "แหล่งข้อมูลของรายการตรวจไม่ถูกต้อง");
  const code = requireName(source === "manual" && !body.code ? name : body.code, "รหัสรายการตรวจ");
  const ser = source === "lab" && body.ser != null ? requireId(body.ser, "เลขรายการแล็บ") : null;
  const item = await prisma.item.create({
    data: { name, source, code, ser, identity: itemKey({ source, code, ser }) },
    select: { id: true },
  });
  return item.id;
}

export async function deleteItem(value: unknown) {
  const id = requireId(value, "รหัสรายการตรวจ");
  try {
    await prisma.item.delete({ where: { id } });
  } catch (error) {
    if (hasCode(error, "P2003")) throw new HttpError(409, "รายการตรวจนี้ยังใช้ในหัวข้อผลสรุป");
    throw error;
  }
}

export async function saveTopic(body: Record<string, unknown>): Promise<number> {
  const name = requireName(body.name, "ชื่อหัวข้อ");
  const itemIds = readIds(body.itemIds, "รายการตรวจ");
  return prisma.$transaction(async (tx) => {
    const known = await tx.item.count({ where: { id: { in: itemIds } } });
    if (known !== itemIds.length) throw new HttpError(400, "ไม่พบรายการตรวจที่เลือก");

    const items = itemIds.map((itemId, sort) => ({ itemId, sort }));
    if (body.id != null) {
      const id = requireId(body.id, "รหัสหัวข้อ");
      const active = typeof body.active === "boolean" ? body.active : undefined;
      await tx.resultTopic.update({ where: { id }, data: { name, active } });
      await tx.topicResultItem.deleteMany({ where: { topicResultId: id } });
      await tx.topicResultItem.createMany({ data: items.map((item) => ({ ...item, topicResultId: id })) });
      return id;
    }

    const last = await tx.resultTopic.aggregate({ _max: { sort: true } });
    const { id } = await tx.resultTopic.create({
      data: { name, active: body.active !== false, sort: (last._max.sort ?? -1) + 1, items: { create: items } },
      select: { id: true },
    });
    return id;
  });
}

export async function deleteTopic(value: unknown) {
  await prisma.resultTopic.delete({ where: { id: requireId(value, "รหัสหัวข้อ") } });
}

const orderedTopics = {
  orderBy: [{ sort: "asc" }, { topicId: "asc" }],
  select: { topicId: true },
} satisfies import("./generated/prisma/client").Prisma.PreoMap$topicsArgs;

function preoDto({ topics, updatedAt, ...row }: Omit<PreoMapDTO, "topicIds" | "updatedAt"> & {
  topics: { topicId: number }[];
  updatedAt: Date;
}): PreoMapDTO {
  return { ...row, topicIds: topics.map(({ topicId }) => topicId), updatedAt: updatedAt.toISOString() };
}

export async function listPreoMaps(preoIds?: number[]): Promise<PreoMapDTO[]> {
  const rows = await prisma.preoMap.findMany({
    where: preoIds ? { preoTxn: { in: preoIds } } : undefined,
    orderBy: { preoTxn: "asc" },
    include: { topics: orderedTopics },
  });
  return rows.map(preoDto);
}

function requirePreoId(value: unknown): number {
  return value === 0 ? 0 : requireId(value, "เลขอ้างอิงชุดตรวจ");
}

function preoCatalogItems(labItems: PreoLabItem[]) {
  return labItems.flatMap(({ labx }) => {
    if (!labx) return [];
    const item = { source: "lab", code: labx.code, ser: labx.ser, name: labx.item } satisfies ItemInput;
    return [{ ...item, identity: itemKey(item) }];
  });
}

export async function missingPreoLabItemCounts(labItemsByPackage: Map<number, PreoLabItem[]>): Promise<Map<number, number>> {
  const keysByPackage = [...labItemsByPackage].map(([id, items]) => ({
    id,
    keys: preoCatalogItems(items).map(({ identity }) => identity),
  }));
  const identities = [...new Set(keysByPackage.flatMap(({ keys }) => keys))];
  if (!identities.length) return new Map();

  const existing = await prisma.item.findMany({ where: { identity: { in: identities } }, select: { identity: true } });
  const known = new Set(existing.map(({ identity }) => identity));
  return new Map(keysByPackage.map(({ id, keys }) => [id, keys.filter((key) => !known.has(key)).length]));
}

export async function setPreoMap(body: Record<string, unknown>, by: string, labItems: PreoLabItem[]) {
  const preoTxn = requirePreoId(body.preoTxn);
  const { isCheckup } = body;
  if (typeof isCheckup !== "boolean") throw new HttpError(400, "กรุณาระบุว่าจะนำชุดตรวจเข้าคิวหรือไม่");
  const topicIds = isCheckup ? readIds(body.topicIds ?? [], "หัวข้อผลสรุป") : [];

  const items = isCheckup ? preoCatalogItems(labItems) : [];

  const data = {
    preoCode: typeof body.preoCode === "string" ? body.preoCode.trim() : "",
    preoName: typeof body.preoName === "string" ? body.preoName.trim() : "",
    isCheckup,
    updatedBy: by,
  };

  return prisma.$transaction(async (tx) => {
    const row = await tx.preoMap.upsert({ where: { preoTxn }, create: { preoTxn, ...data }, update: data });
    const existing = await tx.preoTemplate.findMany({ where: { preoId: preoTxn }, select: { topicId: true } });
    const known = await tx.resultTopic.count({
      where: {
        id: { in: topicIds },
        OR: [{ active: true }, { id: { in: existing.map(({ topicId }) => topicId) } }],
      },
    });
    if (known !== topicIds.length) throw new HttpError(400, "ไม่พบหัวข้อที่เลือกหรือหัวข้อถูกปิดใช้งานแล้ว");

    const topics = topicIds.map((topicId, sort) => ({ preoId: preoTxn, topicId, sort }));
    await tx.preoTemplate.deleteMany({ where: { preoId: preoTxn } });
    if (topics.length > 0) await tx.preoTemplate.createMany({ data: topics });
    const imported = items.length ? await tx.item.createMany({ data: items, skipDuplicates: true }) : { count: 0 };
    return { map: preoDto({ ...row, topics }), addedItems: imported.count };
  });
}

export async function clearPreoMap(value: unknown) {
  await prisma.preoMap.deleteMany({ where: { preoTxn: requirePreoId(value) } });
}

export async function listCheckupPreoIds(): Promise<number[]> {
  const rows = await prisma.preoMap.findMany({
    where: { isCheckup: true },
    select: { preoTxn: true },
  });
  return rows.map(({ preoTxn }) => preoTxn);
}
