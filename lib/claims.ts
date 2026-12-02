"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * ระบบ "จองเคส" (claim) — แพทย์กดเลือกเคสแล้วเคสถูกล็อกให้หมอคนนั้น หมอคนอื่นเห็นว่ามีคนตรวจอยู่
 * ผู้ตัดสินคือ server (/api/claims) จึงใช้ได้ข้ามเบราว์เซอร์/ข้ามเครื่อง และคนที่กดทีหลังจะแพ้เสมอ
 */

export const CLAIM_TTL_MS = 15 * 60 * 1000; // ไม่มีความเคลื่อนไหว 15 นาที → คืนเคสเข้าคิวอัตโนมัติ
const CHANNEL = "checkup-claims";

export type Claim = { doctor: string; at: number; beat: number };
export type Claims = Record<string, Claim>;

function ping() {
  try {
    const ch = new BroadcastChannel(CHANNEL);
    ch.postMessage("changed");
    ch.close();
  } catch {
    /* ข้าม */
  }
}

async function call(action: string, id: string, doctor: string): Promise<{ ok: boolean; by?: string; active?: string }> {
  try {
    const r = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, id, doctor }),
    });
    return await r.json();
  } catch {
    return { ok: false, by: undefined };
  }
}

export function isLive(c: Claim | undefined, now = Date.now()): c is Claim {
  return !!c && now - c.beat < CLAIM_TTL_MS;
}

export type ClaimResult = { ok: true } | { ok: false; by: string; active?: string };

/** จองเคส — สำเร็จเมื่อไม่มีใครถือไว้ (หรือถือโดยตัวเอง) · ถ้าถูกแย่งไปก่อนจะได้ {ok:false, by} */
export async function claimCase(id: string, doctor: string): Promise<ClaimResult> {
  const r = await call("claim", id, doctor);
  ping();
  return r.ok ? { ok: true } : { ok: false, by: r.by ?? "แพทย์ท่านอื่น", active: r.active };
}

export async function releaseCase(id: string, doctor: string) {
  await call("release", id, doctor);
  ping();
}

/** ต่ออายุการถือเคส (เรียกเป็นระยะตอนหมออยู่หน้ารีวิว) — คืน false ถ้าไม่ได้ถือเคสนี้แล้ว */
export async function heartbeat(id: string, doctor: string): Promise<boolean> {
  const r = await call("heartbeat", id, doctor);
  return !!r.ok;
}

/** อ่านสถานะจองแบบสด — โพลล์ server ทุก 3 วินาที + อัปเดตทันทีเมื่อแท็บอื่นในเครื่องเดียวกันเปลี่ยน */
export function useClaims() {
  const [claims, setClaims] = useState<Claims>({});
  const [now, setNow] = useState(() => Date.now());
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/claims", { cache: "no-store" });
      const j = (await r.json()) as { claims: Claims; now: number };
      setClaims(j.claims);
      setNow(j.now);
      setLoaded(true);
    } catch {
      /* server ไม่ตอบ — คงค่าเดิม */
    }
  }, []);
  useEffect(() => {
    refresh();
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(CHANNEL);
      ch.onmessage = () => refresh();
    } catch {
      /* ข้าม */
    }
    const h = setInterval(refresh, 3000);
    return () => {
      ch?.close();
      clearInterval(h);
    };
  }, [refresh]);
  const holder = useCallback((id: string): Claim | undefined => (isLive(claims[id], now) ? claims[id] : undefined), [claims, now]);
  return { claims, now, holder, refresh, loaded };
}
