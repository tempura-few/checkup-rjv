"use client";

import { useCallback, useEffect, useState } from "react";
import { getActiveMapping, resolveMisName } from "./mapping";
import type { MisQueueRow } from "./mis/types";

// อ่านคิววันนี้จาก MIS แบบสด — ถามซ้ำทุก 30 วินาทีและทุกครั้งที่กลับมาที่แท็บ
// (server cache 30 วินาที → เปิดกี่จอก็ยิง DB รพ. ไม่เกินรอบละครั้ง)
export const MIS_POLL_MS = 30_000;

export type MisQueueState = {
  rows: MisQueueRow[];
  source: string;
  loading: boolean;
  error: string | null;
  fetchedAt: Date | null;
  refresh: () => void;
};

export function useMisQueue(): MisQueueState {
  const [rows, setRows] = useState<MisQueueRow[]>([]);
  const [source, setSource] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);

  const load = useCallback(async (fresh: boolean) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/mis/queue${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `MIS ตอบกลับ ${res.status}`);
      setRows(body.rows);
      setSource(body.source);
      setError(null);
      setFetchedAt(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : "เชื่อมต่อ MIS ไม่ได้");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void load(false);
    };
    const first = setTimeout(tick, 0);
    const h = setInterval(tick, MIS_POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(first);
      clearInterval(h);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  const refresh = useCallback(() => void load(true), [load]);
  return { rows, source, loading, error, fetchedAt, refresh };
}

// ติดตามผลที่ออกช้า: ถาม MIS ว่า visit เหล่านี้มีผลรายการไหนแล้วบ้าง (ทุก 60 วิ)
// ใช้กับเคสที่เริ่มใบประเมิน/เซ็นไปแล้วแต่ยังรอบางรายการ (pending)
export function useMisReceived(vns: string[]): Record<string, string[]> {
  const [data, setData] = useState<Record<string, string[]>>({});
  const key = [...vns].sort().join(",");
  useEffect(() => {
    if (!key) return;
    const list = key.split(",");
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/mis/received", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ vns: list }),
          cache: "no-store",
        });
        if (res.ok) {
          // MISW ส่งตำแหน่งต้นทาง — แปลงเป็นชื่อในรายงานตามหน้า Mapping
          const cfg = getActiveMapping();
          const raw = (await res.json()) as Record<string, string[]>;
          setData(Object.fromEntries(Object.entries(raw).map(([vn, names]) => [vn, names.map((n) => resolveMisName(n, cfg))])));
        }
      } catch {
        /* MIS ไม่ตอบ — ลองรอบถัดไป */
      }
    };
    const first = setTimeout(load, 0);
    const h = setInterval(load, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(h);
    };
  }, [key]);
  return data;
}
