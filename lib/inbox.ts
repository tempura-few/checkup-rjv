import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// inbox = คิวข้อมูลที่ตัวส่งฝั่ง รพ. push เข้ามา (data/inbox.json)
// แชร์ระหว่าง /api/ingest และ /api/mis — ห้าม import ข้ามไฟล์ route

const INBOX = join(process.cwd(), "data", "inbox.json");

export async function readInbox(): Promise<unknown[]> {
  try {
    return JSON.parse(await readFile(INBOX, "utf8")) as unknown[];
  } catch {
    return [];
  }
}

export async function appendInbox(added: unknown[]): Promise<number> {
  const inbox = (await readInbox()) as unknown[];
  const merged = [...inbox, ...added];
  await mkdir(join(process.cwd(), "data"), { recursive: true });
  await writeFile(INBOX, JSON.stringify(merged, null, 2), "utf8");
  return merged.length;
}
