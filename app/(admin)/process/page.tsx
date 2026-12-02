"use client";

import { useClaims } from "@/lib/claims";
import { Ico } from "@/components/Icons";
import PageHeader from "@/components/PageHeader";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCheckup } from "@/lib/store";
import { MIS_POLL_MS, useMisQueue, useMisReceived } from "@/lib/useMisQueue";
import { completenessOf, type Completeness } from "@/lib/mapping";
import type { MisQueueRow } from "@/lib/mis/types";
import {
  DOCTOR_SESSION_KEY,
  checklistStatus,
  companyOf,
  customerOf,
  getAllCompanies,
  packageOf,
  type Step,
  type Transaction,
} from "@/lib/data";
import StepBadge from "@/components/StepBadge";

// ============================================================
// คิวงาน — ออกแบบให้รับ 300+ คิว/วัน
// เริ่มจาก "งานที่รอฉันทำ" (แท็บตามขั้น) → กรองบริษัท/แพ็กเกจ/วันที่ → ทำเป็นชุด
//
// ที่มาของข้อมูล:
//   • ก่อนเริ่มใบประเมิน (รอผล MIS / ผลครบรอเริ่ม) = อ่าน MIS สด ไม่เก็บอะไร
//   • กด "เริ่มใบประเมิน" = ดึงผลมาเก็บ (snapshot) → ตั้งแต่นั้นใช้ข้อมูลในระบบเรา
// ============================================================

type TabKey = "mis" | "checklist" | "doctor" | "issue" | "done" | "all";

const TABS: { key: TabKey; label: string; steps: Step[] | null; hint: string }[] = [
  { key: "checklist", label: "รอ Checklist", steps: ["pulled", "summarized"], hint: "ผลครบแล้ว — คลิกเพื่อเริ่มใบประเมิน (ดึงผลจาก MIS มาเก็บ)" },
  { key: "doctor", label: "รอแพทย์", steps: ["checklist"], hint: "แพทย์รีวิวผล + e-sign" },
  { key: "issue", label: "รอออก PDF", steps: ["signed"], hint: "เจ้าหน้าที่ออกรายงานฉบับสมบูรณ์" },
  { key: "mis", label: "รอผล MIS", steps: ["registered"], hint: "แสดงสดจาก MIS — ผลยังออกไม่ครบ" },
  { key: "done", label: "เสร็จแล้ว", steps: ["issued"], hint: "" },
  { key: "all", label: "ทั้งหมด", steps: null, hint: "" },
];

// คลิกแถว → เปิดหน้าของขั้นที่ต้องทำต่อ
function hrefOf(t: Transaction): string {
  if (t.step === "summarized") return `/checklist/${t.id}`;
  if (t.step === "checklist") return `/review/${t.id}`;
  return `/report/${t.id}`;
}

type SortKey = "txn" | "name" | "company" | "abn" | "wait";
const PAGE_SIZE = 50;

// คิวที่ยังอยู่แค่ใน MIS (ยังไม่เริ่มใบประเมิน) — แสดงในตารางได้แต่ยังไม่มีผลในระบบเรา
function liveToTxn(r: MisQueueRow, canStart: boolean): Transaction {
  return {
    id: `${r.date.replaceAll("-", "")}-${String(r.txn).padStart(3, "0")}-${r.hn}`,
    vn: r.vn,
    date: r.date,
    txn: r.txn,
    hn: r.hn,
    patientName: r.name,
    packageId: r.packageCode,
    customerType: r.companyId ? "บริษัท" : "บุคคล",
    companyId: r.companyId,
    // เริ่มได้เมื่อครบทุกรายการที่ "ต้องรอ" ตามแพ็กเกจ (ไม่ได้เชื่อธงจาก MIS อย่างเดียว)
    step: canStart ? "pulled" : "registered",
    stepAt: r.updatedAt,
    results: [],
  };
}
function nameOf(t: Transaction) {
  return t.patientName ?? customerOf(t.hn)?.name ?? t.hn;
}

function abnormalCount(t: Transaction) {
  return t.results.filter((r) => r.flag === "abnormal").length;
}
function borderlineCount(t: Transaction) {
  return t.results.filter((r) => r.flag === "borderline").length;
}
function waitMs(t: Transaction, now: number): number | null {
  return t.stepAt ? now - new Date(t.stepAt).getTime() : null;
}
function fmtWait(ms: number | null): string {
  if (ms == null) return "—";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "เพิ่งเข้า";
  if (m < 60) return `${m} นาที`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ชม.`;
  return `${Math.floor(h / 24)} วัน`;
}

export default function ProcessPage() {
  return (
    <Suspense fallback={<div className="text-gray-400">กำลังโหลด…</div>}>
      <ProcessInner />
    </Suspense>
  );
}

function ProcessInner() {
  const { txns, sendToDoctor, startAssessment, config } = useCheckup();
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  const live = useMisQueue();
  const [starting, setStarting] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);

  // คิวสดจาก MIS ที่ยังไม่เริ่มใบประเมิน (ที่เริ่มแล้วใช้ snapshot ในระบบเราแทน)
  const { liveRows, liveComp } = useMemo(() => {
    const ours = new Set(txns.map((t) => t.id));
    const rows = new Map<string, MisQueueRow>();
    const comp = new Map<string, Completeness>();
    for (const r of live.rows) {
      const c = completenessOf(r.packageCode, r.receivedItems, config);
      const t = liveToTxn(r, c.missingRequired.length === 0);
      if (ours.has(t.id)) continue;
      rows.set(t.id, r);
      comp.set(t.id, c);
    }
    return { liveRows: rows, liveComp: comp };
  }, [live.rows, txns, config]);

  // เคสที่ยังรอผลตามมา — ถาม MIS ว่ามาแล้วหรือยัง
  const waiting = useMemo(() => txns.filter((t) => t.vn && t.pending?.length), [txns]);
  const received = useMisReceived(waiting.map((t) => t.vn!));
  const arrived = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of waiting) {
      const got = new Set(received[t.vn!] ?? []);
      const items = t.pending!.filter((p) => got.has(p.item)).map((p) => p.item);
      if (items.length) m.set(t.id, items);
    }
    return m;
  }, [waiting, received]);
  // เซ็นฉบับแรกแล้ว + ผลที่รอมาถึง = งานของแพทย์ (ฉบับเพิ่มเติม)
  const needsAddendum = useMemo(
    () => new Set(waiting.filter((t) => ["signed", "issued"].includes(t.step) && arrived.has(t.id)).map((t) => t.id)),
    [waiting, arrived]
  );
  const inTab = useCallback(
    (t: Transaction, key: TabKey) => {
      const def = TABS.find((x) => x.key === key)!;
      if (!def.steps) return true;
      return def.steps.includes(t.step) || (key === "doctor" && needsAddendum.has(t.id));
    },
    [needsAddendum]
  );

  const allTxns = useMemo(
    () => [
      ...txns,
      ...[...liveRows.entries()].map(([id, r]) => liveToTxn(r, liveComp.get(id)!.missingRequired.length === 0)),
    ],
    [txns, liveRows, liveComp]
  );
  const router = useRouter();
  const params = useSearchParams();

  const [sessionDoc] = useState<string | null>(() => sessionStorage.getItem(DOCTOR_SESSION_KEY));
  const { holder } = useClaims();
  const defaultTab: TabKey = sessionDoc ? "doctor" : "checklist";
  const tab = (TABS.find((x) => x.key === params.get("tab"))?.key ?? defaultTab) as TabKey;

  const [q, setQ] = useState("");
  const [company, setCompany] = useState("all");
  const [pkg, setPkg] = useState("all");
  const [date, setDate] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(h);
  }, []);

  // แพทย์ที่ login เห็นเฉพาะคิวรอตนรีวิว + ผลที่ตนเคยอนุมัติ
  const scoped = useMemo(
    () =>
      sessionDoc
        ? allTxns.filter((t) => (t.step === "checklist" && holder(t.id)?.doctor === sessionDoc) || t.doctor === sessionDoc)
        : allTxns,
    [allTxns, sessionDoc, holder]
  );

  // ตัวกรอง (ยกเว้นแท็บ) — ใช้ทั้งนับเลขบนแท็บและกรองตาราง
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return scoped.filter((t) => {
      if (company !== "all" && (company === "none" ? t.companyId : t.companyId !== company)) return false;
      if (pkg !== "all" && t.packageId !== pkg) return false;
      if (date !== "all" && t.date !== date) return false;
      if (!needle) return true;
      const hay = [t.hn, nameOf(t), String(t.txn), `#${String(t.txn).padStart(3, "0")}`, companyOf(t.companyId)?.name]
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [scoped, q, company, pkg, date]);

  const counts = useMemo(() => {
    const out = {} as Record<TabKey, number>;
    for (const tb of TABS) out[tb.key] = filtered.filter((t) => inTab(t, tb.key)).length;
    return out;
  }, [filtered, inTab]);

  const tabDef = TABS.find((x) => x.key === tab)!;
  const rows = useMemo(() => {
    const list = filtered.filter((t) => inTab(t, tab));
    const byTxn = (a: Transaction, b: Transaction) =>
      a.date === b.date ? a.txn - b.txn : a.date < b.date ? -1 : 1;
    const cmp: Record<SortKey, (a: Transaction, b: Transaction) => number> = {
      txn: byTxn,
      name: (a, b) => nameOf(a).localeCompare(nameOf(b), "th"),
      company: (a, b) => (companyOf(a.companyId)?.name ?? "").localeCompare(companyOf(b.companyId)?.name ?? "", "th"),
      abn: (a, b) => abnormalCount(a) - abnormalCount(b) || borderlineCount(a) - borderlineCount(b),
      // ไม่มีเวลา (ข้อมูลเก่า) = ถือว่ารอนานสุด
      wait: (a, b) => (waitMs(a, now) ?? Infinity) - (waitMs(b, now) ?? Infinity),
    };
    if (sort) return list.sort((a, b) => cmp[sort.key](a, b) * sort.dir);
    // ค่าเริ่มต้นตามลักษณะงาน: แพทย์ดูเคสผิดปกติมากก่อน · งานค้าง = มาก่อนทำก่อน · ประวัติ = ใหม่สุดก่อน
    if (tab === "doctor") return list.sort((a, b) => cmp.abn(b, a) || byTxn(a, b));
    if (tab === "done" || tab === "all") return list.sort((a, b) => byTxn(b, a));
    return list.sort(byTxn);
  }, [filtered, sort, tab, now, inTab]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const curPage = Math.min(page, pageCount - 1);
  const pageRows = rows.slice(curPage * PAGE_SIZE, (curPage + 1) * PAGE_SIZE);

  // เลือกทำเป็นชุดได้เฉพาะแท็บ "รอ Checklist"
  const bulk = tab === "checklist" && !sessionDoc;
  const selectedRows = rows.filter((t) => selected.has(t.id));
  const readyIds = new Set(txns.filter((t) => checklistStatus(t).ready).map((t) => t.id));
  const selectedReady = selectedRows.filter((t) => readyIds.has(t.id)).length;
  const pageAllSelected = pageRows.length > 0 && pageRows.every((t) => selected.has(t.id));

  function resetView() {
    setPage(0);
    setSelected(new Set());
  }
  function goTab(k: TabKey) {
    router.replace(`/process?tab=${k}`, { scroll: false });
    setSort(null);
    resetView();
  }
  function toggle(id: string) {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }
  function togglePage() {
    setSelected((prev) => {
      const n = new Set(prev);
      pageRows.forEach((t) => (pageAllSelected ? n.delete(t.id) : n.add(t.id)));
      return n;
    });
  }
  // เริ่มใบประเมิน = ดึงผลจาก MIS มาเก็บ แล้วเปิด checklist
  async function begin(row: MisQueueRow): Promise<string | null> {
    const id = liveToTxn(row, true).id;
    setStarting((s) => new Set(s).add(id));
    try {
      return await startAssessment(row);
    } catch (e) {
      setActionError(`ดึงผล ${row.hn} จาก MIS ไม่ได้: ${e instanceof Error ? e.message : e}`);
      return null;
    } finally {
      setStarting((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }
  }
  async function openRow(t: Transaction) {
    const row = liveRows.get(t.id);
    if (!row) return router.push(needsAddendum.has(t.id) ? `/review/${t.id}` : hrefOf(t));
    if (t.step === "registered") return; // ผลยังไม่ครบ — ยังเริ่มไม่ได้
    const id = await begin(row);
    if (id) router.push(`/checklist/${id}`);
  }
  // ส่งให้แพทย์เป็นชุด — ส่งเฉพาะเคสที่ checklist ครบ + แนบ EKG + เจ้าหน้าที่ e-sign แล้ว
  function sendSelected() {
    setActionError(null);
    const skipped: string[] = [];
    let sent = 0;
    for (const t of selectedRows) {
      const stored = txns.find((x) => x.id === t.id);
      const why = !stored ? ["ยังไม่ได้เริ่มใบประเมิน"] : checklistStatus(stored).missing;
      if (stored && sendToDoctor(stored.id)) sent++;
      else skipped.push(`#${String(t.txn).padStart(3, "0")} ${customerOf(t.hn).name} (ขาด: ${why.join(", ")})`);
    }
    setSelected(new Set());
    setActionInfo(sent ? `ส่งให้แพทย์แล้ว ${sent} ราย` : null);
    if (skipped.length) setActionError(`ส่งไม่ได้ ${skipped.length} ราย — ${skipped.join(" · ")}`);
  }
  function sortBy(key: SortKey) {
    setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }));
    setPage(0);
  }

  const dates = useMemo(() => [...new Set(scoped.map((t) => t.date))].sort().reverse(), [scoped]);
  const pkgIds = useMemo(() => [...new Set(scoped.map((t) => t.packageId))].sort(), [scoped]);
  const filterActive = q || company !== "all" || pkg !== "all" || date !== "all";

  const th = "px-3 py-3 text-left text-xs font-bold text-[#0e4a9a] whitespace-nowrap";
  const sortTh = (k: SortKey, children: string, className = "") => (
    <th key={k} className={`${th} ${className}`}>
      <button onClick={() => sortBy(k)} className="inline-flex items-center gap-1 hover:text-gray-800">
        {children}
        <span className="text-[10px] text-gray-400">{sort?.key === k ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</span>
      </button>
    </th>
  );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        icon="process"
        tone="blue"
        title="คิวงาน"
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-2">
            <span className={`inline-block h-2 w-2 rounded-full ${live.error ? "bg-red-500" : "bg-emerald-500"}`} />
            คิววันนี้อ่านสดจาก {live.source || "MIS"} (อ่านอย่างเดียว · ทุก {MIS_POLL_MS / 1000} วิ)
            {live.fetchedAt && <span>· อัปเดต {live.fetchedAt.toLocaleTimeString("th-TH")}</span>}
          </span>
        }
        actions={
          <>
            {sessionDoc && (
              <span className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-[#0e4a9a]">
                {sessionDoc} — เห็นเฉพาะเคสที่คุณเลือก + ผลที่คุณอนุมัติ (เลือกเคสใหม่ที่ "เลือกเคสตรวจ")
              </span>
            )}
            <button
              onClick={live.refresh}
              disabled={live.loading}
              className="rounded-xl bg-[#1259bd] px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-700/25 hover:bg-[#0e4a9a] disabled:opacity-50"
            >
              {live.loading ? "กำลังโหลด…" : "รีเฟรชคิว"}
            </button>
          </>
        }
      />

      {actionInfo && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">✓ {actionInfo}</div>
      )}
      {(live.error || actionError) && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {live.error && <div><Ico name="alert" />{live.error} — แสดงเฉพาะงานที่เริ่มใบประเมินแล้ว · ลองใหม่อัตโนมัติ</div>}
          {actionError && <div><Ico name="alert" />{actionError}</div>}
        </div>
      )}

      {/* แท็บตามขั้น + จำนวน */}
      <div className="mt-4 flex gap-2 overflow-x-auto rounded-2xl bg-white p-2 shadow-sm ring-1 ring-[#e5e7eb]">
        {TABS.map((tb) => {
          const active = tb.key === tab;
          const urgent = ["checklist", "doctor", "issue"].includes(tb.key) && counts[tb.key] > 0;
          return (
            <button
              key={tb.key}
              onClick={() => goTab(tb.key)}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm whitespace-nowrap transition ${
                active ? "font-bold text-white shadow-md shadow-blue-700/25" : "font-medium text-gray-600 hover:bg-[#eef4fd]"
              }`}
              style={active ? { background: "linear-gradient(135deg,#2a7fe8,#1259bd)" } : undefined}
            >
              {tb.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  active ? "bg-white/25 text-white" : urgent ? "bg-[#ffe9c2] text-[#b86e00]" : "bg-[#eef4fd] text-[#1259bd]"
                }`}
              >
                {counts[tb.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* ค้นหา + ตัวกรอง */}
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 text-sm shadow-sm ring-1 ring-[#e5e7eb]">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            resetView();
          }}
          placeholder="ค้นหา HN, ชื่อ, TXN, บริษัท…"
          className="w-full rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm bg-white px-3 py-1.5 sm:w-72"
        />
        <select
          value={company}
          onChange={(e) => {
            setCompany(e.target.value);
            resetView();
          }}
          className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm bg-white px-2 py-1.5"
        >
          <option value="all">ทุกบริษัท</option>
          <option value="none">บุคคล (ไม่มีบริษัท)</option>
          {getAllCompanies().map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={pkg}
          onChange={(e) => {
            setPkg(e.target.value);
            resetView();
          }}
          className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm bg-white px-2 py-1.5"
        >
          <option value="all">ทุก Package</option>
          {pkgIds.map((id) => (
            <option key={id} value={id}>
              {packageOf(id)?.short ?? id}
            </option>
          ))}
        </select>
        <select
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            resetView();
          }}
          className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm bg-white px-2 py-1.5"
        >
          <option value="all">ทุกวันที่</option>
          {dates.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        {filterActive && (
          <button
            onClick={() => {
              setQ("");
              setCompany("all");
              setPkg("all");
              setDate("all");
              resetView();
            }}
            className="text-xs text-gray-500 underline hover:text-gray-800"
          >
            ล้างตัวกรอง
          </button>
        )}
        {tabDef.hint && <span className="ml-auto text-xs text-gray-400">{tabDef.hint}</span>}
      </div>

      {/* แถบทำเป็นชุด */}
      {bulk && selectedRows.length > 0 && (
        <div className="sticky top-0 z-10 mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-900">
          <span>
            เลือก <b>{selectedRows.length}</b> รายการ
          </span>
          {selectedRows.length < rows.length && (
            <button onClick={() => setSelected(new Set(rows.map((t) => t.id)))} className="text-xs underline">
              เลือกทั้งหมด {rows.length} รายการที่ตรงตัวกรอง
            </button>
          )}
          <button onClick={() => setSelected(new Set())} className="text-xs text-gray-500 underline">
            ยกเลิกเลือก
          </button>
          <button
            onClick={sendSelected}
            disabled={selectedReady === 0}
            title="ส่งเฉพาะเคสที่เช็คครบ แนบ EKG (ถ้ามี) และเจ้าหน้าที่ e-sign แล้ว"
            className="ml-auto rounded-xl bg-[#1259bd] px-4 py-2 text-sm font-bold text-white shadow-md shadow-blue-700/25 hover:bg-[#0e4a9a] disabled:bg-gray-300"
          >
            ส่งให้แพทย์ → ({selectedReady}/{selectedRows.length} พร้อม)
          </button>
        </div>
      )}

      {/* ตาราง */}
      <div className="mt-4 overflow-x-auto rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-[#e3ebf7] bg-[#eef4fd]">
            <tr>
              {bulk && (
                <th className="w-10 px-3 py-2">
                  <input type="checkbox" aria-label="เลือกทั้งหน้า" checked={pageAllSelected} onChange={togglePage} />
                </th>
              )}
              {sortTh("txn", "TXN")}
              <th className={th}>HN</th>
              {sortTh("name", "ชื่อ")}
              {sortTh("company", "บริษัท", "hidden lg:table-cell")}
              <th className={`${th} hidden md:table-cell`}>Pkg</th>
              {sortTh("abn", "ผิดปกติ")}
              <th className={th}>สถานะ</th>
              {sortTh("wait", "รอมา", "hidden sm:table-cell")}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((t) => {
              const abn = abnormalCount(t);
              const bl = borderlineCount(t);
              const wait = waitMs(t, now);
              const late = wait != null && wait > 24 * 3600 * 1000 && t.step !== "issued";
              const isSel = selected.has(t.id);
              const isLive = liveRows.has(t.id);
              const busy = starting.has(t.id);
              const comp = liveComp.get(t.id);
              return (
                <tr
                  key={t.id}
                  onClick={() => openRow(t)}
                  className={`${isLive && t.step === "registered" ? "cursor-default" : "cursor-pointer"} border-b border-gray-100 last:border-0 hover:bg-teal-50/50 ${isSel ? "bg-teal-50" : ""}`}
                >
                  {bulk && (
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`เลือก TXN ${t.txn}`}
                        checked={isSel}
                        onChange={() => toggle(t.id)}
                      />
                    </td>
                  )}
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className="font-mono text-xs">#{String(t.txn).padStart(3, "0")}</span>
                    <span className="ml-1.5 font-mono text-[11px] text-gray-400">{t.date.slice(5)}</span>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs whitespace-nowrap text-gray-500">{t.hn}</td>
                  <td className="px-3 py-3 font-medium whitespace-nowrap">
                    {isLive ? (
                      <span>{nameOf(t)}</span>
                    ) : (
                      <Link href={hrefOf(t)} onClick={(e) => e.stopPropagation()} className="hover:underline">
                        {nameOf(t)}
                      </Link>
                    )}
                  </td>
                  <td className="hidden max-w-[14rem] truncate px-3 py-2 text-xs whitespace-nowrap text-gray-600 lg:table-cell"
                    title={companyOf(t.companyId)?.name}>
                    {companyOf(t.companyId)?.name ?? <span className="text-gray-400">บุคคล</span>}
                  </td>
                  <td className="hidden px-3 py-2 md:table-cell" title={packageOf(t.packageId)?.name}>
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap text-gray-600">
                      {packageOf(t.packageId)?.short ?? t.packageId}
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    {isLive && t.step === "registered" && comp && (
                      <MissingNote comp={comp} misSaysReady={!!liveRows.get(t.id)?.resultsReady} />
                    )}
                    {isLive && t.step === "pulled" && (
                      <span className="text-xs text-teal-700">{busy ? "กำลังดึงผล…" : "เริ่มใบประเมิน →"}</span>
                    )}
                    {isLive && t.step === "pulled" && comp && comp.missingLate.length > 0 && (
                      <div className="text-[11px] text-amber-700">รอตามมา: {comp.missingLate.map((i) => i.key).join(", ")}</div>
                    )}
                    {abn > 0 && (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-700">{abn} ผิดปกติ</span>
                    )}
                    {bl > 0 && (
                      <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">{bl} ใกล้เกณฑ์</span>
                    )}
                    {abn === 0 && bl === 0 && t.results.length > 0 && <span className="text-xs text-gray-400">ปกติ</span>}
                    {!isLive && t.pending && t.pending.length > 0 && (
                      <div className={`text-[11px] ${arrived.has(t.id) ? "font-semibold text-violet-700" : "text-amber-700"}`}>
                        {arrived.has(t.id)
                          ? `ผลตามมาแล้ว: ${arrived.get(t.id)!.join(", ")}`
                          : `รอตามมา: ${t.pending.map((p) => p.item).join(", ")}`}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <StepBadge step={t.step} />
                    {readyIds.has(t.id) && (
                      <div className="mt-1 inline-block rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-teal-800">
                        ✓ checklist ครบ · พร้อมส่งแพทย์
                      </div>
                    )}
                    {needsAddendum.has(t.id) && (
                      <div className="mt-1 inline-block rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-violet-800">
                        รอแพทย์เซ็นฉบับเพิ่มเติม
                      </div>
                    )}
                  </td>
                  <td
                    className={`hidden px-3 py-2 text-xs whitespace-nowrap tabular-nums sm:table-cell ${
                      late ? "font-semibold text-red-600" : "text-gray-500"
                    }`}
                  >
                    {t.step === "issued" ? "—" : fmtWait(wait)}
                  </td>
                </tr>
              );
            })}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-12 text-center text-sm text-gray-400">
                  {filterActive ? "ไม่มีรายการตามตัวกรอง" : `ไม่มีงานในแท็บ “${tabDef.label}” `}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* แบ่งหน้า */}
      {rows.length > PAGE_SIZE && (
        <div className="mt-3 flex items-center justify-between text-sm text-gray-600">
          <span className="tabular-nums">
            {curPage * PAGE_SIZE + 1}–{Math.min(rows.length, (curPage + 1) * PAGE_SIZE)} จาก {rows.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              disabled={curPage === 0}
              onClick={() => setPage(curPage - 1)}
              className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm bg-white px-3 py-1 disabled:opacity-40"
            >
              ← ก่อนหน้า
            </button>
            <span className="px-2 tabular-nums">
              {curPage + 1} / {pageCount}
            </span>
            <button
              disabled={curPage >= pageCount - 1}
              onClick={() => setPage(curPage + 1)}
              className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm bg-white px-3 py-1 disabled:opacity-40"
            >
              ถัดไป →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// คิวที่ยังเริ่มไม่ได้: บอกว่าขาดรายการไหน (และเตือนถ้า MIS แจ้งว่าครบทั้งที่ขาด)
function MissingNote({ comp, misSaysReady }: { comp: Completeness; misSaysReady: boolean }) {
  const names = comp.missingRequired.map((i) => i.key);
  const shown = names.slice(0, 3).join(", ") + (names.length > 3 ? ` +${names.length - 3}` : "");
  return (
    <div className="text-xs">
      <div className="text-gray-500 tabular-nums">
        ผลออก {comp.received}/{comp.expected}
      </div>
      <div className={misSaysReady ? "font-semibold text-red-600" : "text-amber-700"} title={names.join(", ")}>
        {misSaysReady ? "MIS แจ้งครบ แต่ขาด: " : "ขาด: "}
        {shown}
      </div>
    </div>
  );
}
