"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DOCTOR_SESSION_KEY, TODAY, companyOf, customerOf, getAllCompanies, packageOf, type Transaction } from "@/lib/data";
import { useCheckup } from "@/lib/store";
import { claimCase, releaseCase, useClaims } from "@/lib/claims";
import PageHeader from "@/components/PageHeader";
import { Icon, Ico } from "@/components/Icons";

type Avail = "all" | "free" | "taken" | "mine";
type Res = "all" | "abn" | "normal";

// เวลาที่ผลเข้าคิวรอแพทย์ (ข้อมูลเข้ามาเรียบร้อย) — HH:mm
const timeOf = (t: Transaction) => {
  const iso = t.stepAt ?? t.snapshotAt;
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", hour12: false });
};
const rankKey = (t: Transaction) => `${t.date}-${String(t.txn).padStart(4, "0")}`;
const abnOf = (t: Transaction) => t.results.filter((r) => r.flag === "abnormal").length;
const orgOf = (t: Transaction) => (t.companyId ? companyOf(t.companyId)?.name ?? "องค์กร" : "บุคคลทั่วไป");

function ago(ms: number) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "เมื่อสักครู่";
  if (m < 60) return `${m} นาทีที่แล้ว`;
  return `${Math.floor(m / 60)} ชม.ที่แล้ว`;
}

export default function PickPage() {
  const router = useRouter();
  const { txns, ready } = useCheckup();
  const { holder, now } = useClaims();
  const [doc, setDoc] = useState<string | null>(null);
  useEffect(() => setDoc(sessionStorage.getItem(DOCTOR_SESSION_KEY)), []);

  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"old" | "new">("old");
  const [org, setOrg] = useState("all");
  const [avail, setAvail] = useState<Avail>("all");
  const [res, setRes] = useState<Res>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [blockId, setBlockId] = useState<string | null>(null); // เคสที่ค้างอยู่ — แสดงหน้าต่างแจ้งเตือนเมื่อพยายามเลือกเคสใหม่
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(h);
  }, [toast]);
  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  // แดชบอร์ดเล็ก — นับทั้งวันนี้ (ไม่ใช่เฉพาะของหมอคนนี้)
  const today = txns.filter((t) => t.date === TODAY);
  const doneToday = today.filter((t) => t.step === "signed" || t.step === "issued").length;
  const waitToday = today.filter((t) => t.step === "checklist").length;
  const prepToday = today.length - doneToday - waitToday;
  const pct = today.length ? Math.round((doneToday / today.length) * 100) : 0;

  const queue = useMemo(() => txns.filter((t) => t.step === "checklist").sort((a, b) => rankKey(a).localeCompare(rankKey(b))), [txns]);
  // ลำดับความสำคัญ = เคสที่ว่างและรอนานสุดก่อน (เรียงตามวันที่/ลำดับเข้า)
  const freeRank = useMemo(() => {
    const m = new Map<string, number>();
    queue.filter((t) => !holder(t.id)).forEach((t, i) => m.set(t.id, i + 1));
    return m;
  }, [queue, holder]);
  const mineList = queue.filter((t) => holder(t.id)?.doctor === doc && doc);

  const shown = useMemo(() => {
    const kw = q.trim().toLowerCase();
    let rows = queue.filter((t) => {
      const h = holder(t.id);
      if (avail === "free" && h) return false;
      if (avail === "taken" && !(h && h.doctor !== doc)) return false;
      if (avail === "mine" && !(h && h.doctor === doc)) return false;
      if (org !== "all" && (org === "none" ? !!t.companyId : t.companyId !== org)) return false;
      const n = abnOf(t);
      if (res === "abn" && n === 0) return false;
      if (res === "normal" && n > 0) return false;
      if (!kw) return true;
      return customerOf(t.hn).name.toLowerCase().includes(kw) || t.hn.toLowerCase().includes(kw) || orgOf(t).toLowerCase().includes(kw) || String(t.txn).includes(kw);
    });
    if (sort === "new") rows = [...rows].reverse();
    // เคสที่หมอท่านอื่นกำลังตรวจ เลื่อนลงล่างสุด (ยังแสดงสถานะ)
    const isTaken = (t: Transaction) => { const h = holder(t.id); return !!h && h.doctor !== doc; };
    return [...rows.filter((t) => !isTaken(t)), ...rows.filter(isTaken)];
  }, [queue, q, org, avail, res, sort, holder, doc]);

  async function pick(t: Transaction) {
    if (!doc) return setToast("ต้อง login ด้วยบัญชีแพทย์ก่อนจึงจะเลือกเคสได้");
    const other = mineList.find((x) => x.id !== t.id);
    if (other) {
      setOpenId(null);
      setBlockId(other.id);
      return;
    }
    setBusy(t.id);
    const r = await claimCase(t.id, doc);
    setBusy(null);
    if (!r.ok && r.active) {
      setOpenId(null);
      setBlockId(r.active);
      return;
    }
    if (r.ok) router.push(`/review/${t.id}`);
    else {
      setOpenId(null);
      setToast(`เคสนี้ ${r.by} เลือกไปก่อนแล้ว — เลือกเคสอื่นต่อได้เลย`);
    }
  }

  const top3 = queue.filter((t) => freeRank.get(t.id) && freeRank.get(t.id)! <= 3).sort((a, b) => freeRank.get(a.id)! - freeRank.get(b.id)!);
  const opened = openId ? txns.find((t) => t.id === openId) : null;

  const btnMain = "inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-700/25 transition hover:brightness-110 disabled:opacity-60";
  const bg = { background: "linear-gradient(135deg,#2a7fe8,#1259bd)" };

  function StatusChip({ t }: { t: Transaction }) {
    const h = holder(t.id);
    if (!h) return <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d3f5e0] px-2.5 py-1 text-xs font-semibold text-[#1b7a4b]"><span className="h-1.5 w-1.5 rounded-full bg-[#22c08a]" />ว่าง เลือกได้</span>;
    if (h.doctor === doc) return <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dbe7f7] px-2.5 py-1 text-xs font-semibold text-[#1d4f91]"><Icon name="stethoscope" size={13} />คุณกำลังตรวจ</span>;
    return <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffecc7] px-2.5 py-1 text-xs font-semibold text-[#a86400]"><Icon name="lock" size={13} />{h.doctor} กำลังตรวจ</span>;
  }

  function PickBtn({ t, big }: { t: Transaction; big?: boolean }) {
    const h = holder(t.id);
    const size = big ? "w-full py-3 text-base" : "";
    if (h && h.doctor !== doc)
      return <button disabled className={`inline-flex items-center justify-center gap-2 rounded-2xl bg-gray-100 px-4 py-2.5 text-sm font-semibold text-gray-400 ${size}`}><Icon name="lock" size={15} />มีผู้ตรวจอยู่</button>;
    if (h && h.doctor === doc)
      return <button onClick={() => router.push(`/review/${t.id}`)} className={`${btnMain} ${size}`} style={bg}>ตรวจต่อ →</button>;
    return <button onClick={() => pick(t)} disabled={busy === t.id} className={`${btnMain} ${size}`} style={bg}>{busy === t.id ? "กำลังจอง…" : "เลือกเคสนี้"}</button>;
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        icon="stethoscope"
        tone="blue"
        title="เลือกเคสตรวจ"
        subtitle={doc ? `${doc} — เลือกผู้เข้ารับการตรวจจากคิวกลาง เคสที่เลือกจะถูกล็อกให้คุณคนเดียว` : "คิวกลางผู้เข้ารับการตรวจที่รอแพทย์ — login ด้วยบัญชีแพทย์เพื่อเลือกเคส"}
      />

      {/* แดชบอร์ดเล็ก: ทั้งวันนี้ */}
      <section className="mb-5 overflow-hidden rounded-[24px] p-5 text-white shadow-lg shadow-blue-900/10 sm:p-6" style={{ background: "linear-gradient(120deg,#2a7fe8 0%,#1259bd 60%,#19b5d6 140%)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-white/90">ภาพรวมผู้เข้ารับการตรวจวันนี้ ({TODAY}) — ทุกแพทย์รวมกัน</div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["ทั้งหมดวันนี้", today.length],
            ["สำเร็จแล้ว", doneToday],
            ["รอแพทย์ตรวจ", waitToday],
            ["กำลังเตรียมผล", prepToday],
          ].map(([l, v]) => (
            <div key={l as string} className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur-sm">
              <div className="text-xs text-white/85">{l}</div>
              <div className="mt-0.5 text-3xl font-extrabold leading-none">{v} <span className="text-xs font-medium text-white/85">ราย</span></div>
            </div>
          ))}
        </div>
      </section>

      {/* เคสที่ฉันถืออยู่ */}
      {mineList.length > 0 && (
        <section className="mb-5 rounded-[24px] border border-[#bcd8ff] bg-[#eef5ff] p-4 sm:p-5">
          <div className="mb-3 text-sm font-extrabold text-[#0e4a9a]"><Ico name="stethoscope" />เคสที่คุณกำลังตรวจ ({mineList.length})</div>
          <div className="grid gap-3 sm:grid-cols-2">
            {mineList.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm">
                <div className="min-w-0 text-sm">
                  <div className="truncate font-bold">{customerOf(t.hn).name}</div>
                  <div className="text-xs text-gray-500"><span className="font-mono">{t.hn}</span> · {packageOf(t.packageId).short}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button onClick={() => { releaseCase(t.id, doc!); setToast("คืนเคสเข้าคิวแล้ว — หมอท่านอื่นเลือกได้"); }} className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50">คืนเคสเข้าคิว</button>
                  <button onClick={() => router.push(`/review/${t.id}`)} className={btnMain} style={bg}>ตรวจต่อ →</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ตัวกรอง */}
      <section className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 text-sm shadow-sm ring-1 ring-[#e5e7eb]">
        <div className="relative min-w-[14rem] flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#1f6fd6]"><Icon name="search" size={16} /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อ, HN, องค์กร…" className="w-full rounded-xl border border-gray-200 py-2.5 pl-9 pr-3" />
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value as "old" | "new")} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
          <option value="old">เรียง: รอมานานสุดก่อน</option>
          <option value="new">เรียง: เข้าคิวล่าสุดก่อน</option>
        </select>
        <select value={org} onChange={(e) => setOrg(e.target.value)} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
          <option value="all">ทุกองค์กร/บริษัท</option>
          <option value="none">บุคคลทั่วไป</option>
          {getAllCompanies().map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={avail} onChange={(e) => setAvail(e.target.value as Avail)} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
          <option value="all">ทุกสถานะการเลือก</option>
          <option value="free">ว่าง เลือกได้</option>
          <option value="taken">มีหมอท่านอื่นตรวจอยู่</option>
          <option value="mine">ของฉัน</option>
        </select>
        <select value={res} onChange={(e) => setRes(e.target.value as Res)} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
          <option value="all">ผลตรวจทั้งหมด</option>
          <option value="abn">พบความผิดปกติ</option>
          <option value="normal">ปกติทั้งหมด</option>
        </select>
        <span className="ml-auto text-sm font-bold text-[#1259bd]">{shown.length} / {queue.length} ราย</span>
      </section>

      {/* รายการ */}
      <section className="space-y-3">
        {!ready && <div className="p-6 text-sm text-gray-400">กำลังโหลด…</div>}
        {shown.map((t) => {
          const h = holder(t.id);
          const taken = !!h && h.doctor !== doc;
          const n = abnOf(t);
          const rank = freeRank.get(t.id);
          return (
            <div key={t.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[22px] border bg-white p-4 shadow-sm transition ${taken ? "border-[#f3e2b8] bg-[#fffaf0]" : "border-[#e5e7eb] hover:shadow-md"}`}>
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-extrabold ${rank && rank <= 3 ? "text-white" : "bg-[#eef4fd] text-[#1259bd]"}`} style={rank && rank <= 3 ? { background: "linear-gradient(135deg,#2a7fe8,#1259bd)" } : undefined}>
                {rank ?? <Icon name="lock" size={16} />}
              </div>
              <button onClick={() => setOpenId(t.id)} className="min-w-[12rem] flex-1 text-left">
                <div className="text-base font-bold text-gray-900">{customerOf(t.hn).name}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  <span className="font-mono">{t.hn}</span>
                  <span>TXN #{String(t.txn).padStart(3, "0")}</span>
                  <span>{t.date}{timeOf(t) && <> · <b className="font-semibold text-gray-700">{timeOf(t)} น.</b></>}</span>
                  <span>{orgOf(t)}</span>
                </div>
              </button>
              <span className="rounded-full bg-[#e3ebf5] px-2.5 py-1 text-xs font-semibold text-[#1d4f91]">{packageOf(t.packageId).short}</span>
              {n > 0 ? <span className="rounded-full bg-[#fde4e4] px-2.5 py-1 text-xs font-semibold text-[#c0392b]">ผิดปกติ {n}</span> : <span className="rounded-full bg-[#d3f5e0] px-2.5 py-1 text-xs font-semibold text-[#1b7a4b]">ปกติ</span>}
              <div className="flex flex-col items-start gap-1">
                <StatusChip t={t} />
                {h && <span className="text-[11px] text-gray-400">เลือกเมื่อ {ago(now - h.at)}</span>}
              </div>
              <div className="w-full sm:w-40"><PickBtn t={t} /></div>
            </div>
          );
        })}
        {ready && shown.length === 0 && <div className="rounded-[24px] border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-400">ไม่พบรายการตามตัวกรอง</div>}
      </section>

      {/* หน้าต่างรายละเอียด */}
      {opened && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <div className="absolute inset-0 bg-slate-900/45" onClick={() => setOpenId(null)} />
          <div className="relative w-full max-w-lg overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
            <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-5" style={{ background: "linear-gradient(135deg,#2a7fe8,#1259bd)" }}>
              <div className="text-white">
                <div className="text-xs text-white/80">TXN #{String(opened.txn).padStart(3, "0")} · {opened.date}</div>
                <div className="text-xl font-extrabold">{customerOf(opened.hn).name}</div>
                <div className="font-mono text-xs text-white/85">{opened.hn}</div>
              </div>
              <button onClick={() => setOpenId(null)} aria-label="ปิด" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/20 text-white hover:bg-white/30">✕</button>
            </div>
            <div className="space-y-4 p-6">
              {(() => {
                const h = holder(opened.id);
                if (h && h.doctor !== doc)
                  return <div className="flex items-start gap-3 rounded-2xl bg-[#fff4d9] p-3 text-sm text-[#8a5300]"><Icon name="lock" size={18} /><div><b>{h.doctor}</b> กำลังตรวจเคสนี้อยู่ (เลือกเมื่อ {ago(now - h.at)})<div className="text-xs">เลือกไม่ได้จนกว่าท่านจะปล่อยเคสหรือตรวจเสร็จ — ลองเคสอื่นในคิวได้เลย</div></div></div>;
                return null;
              })()}
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-2xl bg-gray-50 p-3"><dt className="text-xs text-gray-500">แพ็กเกจ</dt><dd className="font-bold">{packageOf(opened.packageId).name}</dd></div>
                <div className="rounded-2xl bg-gray-50 p-3"><dt className="text-xs text-gray-500">ประเภท / องค์กร</dt><dd className="font-bold">{orgOf(opened)}</dd></div>
                <div className="rounded-2xl bg-gray-50 p-3"><dt className="text-xs text-gray-500">สถานะผลตรวจ</dt><dd className="font-bold">{abnOf(opened) > 0 ? <span className="text-[#c0392b]">พบผิดปกติ {abnOf(opened)} รายการ</span> : <span className="text-[#1b7a4b]">ปกติทั้งหมด</span>}</dd></div>
                <div className="rounded-2xl bg-gray-50 p-3"><dt className="text-xs text-gray-500">ขั้นตอนปัจจุบัน</dt><dd className="font-bold">รอแพทย์ตรวจทาน</dd></div>
              </dl>
              {abnOf(opened) > 0 && (
                <div className="rounded-2xl border border-[#fde4e4] p-3 text-xs">
                  <div className="mb-1 font-bold text-[#c0392b]">รายการที่ผิดปกติ</div>
                  <div className="flex flex-wrap gap-1.5">{opened.results.filter((r) => r.flag === "abnormal").map((r) => <span key={r.item} className="rounded-full bg-[#fde4e4] px-2 py-0.5 text-[#c0392b]">{r.item}</span>)}</div>
                </div>
              )}
              <PickBtn t={opened} big />
            </div>
          </div>
        </div>
      )}

      {blockId && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setBlockId(null)}>
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label="มีคิวค้างอยู่">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#ffecc7] text-[#a86400]"><Icon name="alert" size={22} /></span>
              <div>
                <div className="text-base font-extrabold text-[#0e4a9a]">ท่านยังมีคิวที่รอตรวจค้างอยู่</div>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">กรุณาทำรายการตรวจให้เสร็จสิ้นก่อนเลือกเคสถัดไป</p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button onClick={() => setBlockId(null)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50">ปิด</button>
              <button onClick={() => router.push(`/review/${blockId}`)} className="rounded-xl px-4 py-2 text-sm font-bold text-white" style={{ background: "linear-gradient(135deg,#2a7fe8,#1259bd)" }}>ไปตรวจเคสที่ค้างอยู่ →</button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[60] w-[min(92vw,28rem)] -translate-x-1/2 rounded-2xl bg-[#0e2f5c] px-5 py-3 text-sm font-medium text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
