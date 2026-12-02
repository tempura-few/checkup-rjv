"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DOCTOR_SESSION_KEY, TODAY, customerOf, getAllDoctors, packageOf } from "@/lib/data";
import { useCheckup } from "@/lib/store";
import StepBadge from "@/components/StepBadge";
import { Icon, Ico } from "@/components/Icons";
import { releaseCase, useClaims } from "@/lib/claims";

export default function MyWorkPage() {
  const { txns, ready } = useCheckup();
  const [doc, setDoc] = useState<string | null>(null);
  const { holder } = useClaims();
  const [q, setQ] = useState("");
  const [st, setSt] = useState<"all" | "signed" | "issued">("all");
  const [pk, setPk] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    setDoc(sessionStorage.getItem(DOCTOR_SESSION_KEY));
  }, []);

  if (!doc) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <div className="text-sm font-semibold text-red-700"><Ico name="lock" />หน้าสำหรับแพทย์ที่ login แล้ว</div>
        <p className="mt-1 text-xs text-red-600">
          กรุณาเข้าสู่ระบบด้วยบัญชีแพทย์เพื่อเห็นคิวงานและผลตรวจของคุณ
        </p>
        <Link
          href="/login?next=/mywork"
          className="mt-3 inline-block rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          <Ico name="lock" />login แพทย์
        </Link>
      </div>
    );
  }

  // คิวกลางอยู่ที่หน้า "เลือกเคสตรวจ" — ที่นี่แสดงเฉพาะเคสที่หมอคนนี้เลือกไว้แล้ว
  const todo = txns.filter((t) => t.step === "checklist" && holder(t.id)?.doctor === doc);
  const mine = txns
    .filter((t) => t.doctor === doc)
    .sort((a, b) => (a.date === b.date ? b.txn - a.txn : a.date < b.date ? 1 : -1));

  const abn = (t: (typeof txns)[number]) => t.results.filter((r) => r.flag === "abnormal").length;

  return (
    <div className="mx-auto max-w-5xl">
      {/* Bento: ทักทาย + สรุปงาน */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <section
          className="relative col-span-2 overflow-hidden rounded-[28px] p-6 text-white shadow-lg shadow-blue-900/10"
          style={{ background: "linear-gradient(135deg,#2a7fe8,#0e4a9a)" }}
        >
          <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-white/10" />
          {(() => {
            const docs = getAllDoctors();
            const i = docs.findIndex((d) => d.name === doc);
            const lic = i >= 0 ? docs[i].license : "—";
            const code = `DR${String((i >= 0 ? i : 0) + 1).padStart(3, "0")}`;
            return (
              <div className="relative flex items-center gap-4">
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-white text-2xl font-extrabold text-[#1259bd] shadow-lg">
                  {doc.replace(/^(นพ\.|พญ\.|ศ\.|รศ\.|ผศ\.)\s*/, "").charAt(0)}
                </span>
                <div className="min-w-0">
                  <div className="text-xl font-extrabold leading-tight">{doc}</div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs font-semibold text-white/85">
                    <span>แพทย์ผู้ตรวจทานผล</span>
                    <span>รหัสแพทย์ {code}</span>
                    <span>ใบอนุญาต {lic}</span>
                  </div>
                  <div className="mt-2 text-xs">
                    {todo.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-extrabold text-[#1259bd]"><Icon name="alert" size={14} />มีคิวค้างอยู่ {todo.length} ราย</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 font-bold">พร้อมรับเคสใหม่</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
        <div className="flex flex-col justify-between rounded-[24px] border border-[#e5e7eb] bg-white p-5 shadow-sm">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#dbeafe] text-[#1259bd]">
            <Icon name="stethoscope" size={20} />
          </span>
          <div className="mt-4">
            <div className="text-xs font-medium text-gray-600">ตรวจวันนี้</div>
            <div className="text-4xl font-extrabold leading-none text-[#0e4a9a]">{mine.filter((t) => t.date === TODAY).length}</div>
          </div>
        </div>
        <div className="flex flex-col justify-between rounded-[24px] border border-[#e5e7eb] bg-white p-5 shadow-sm">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#d9f1e6] text-[#1f7a56]">
            <Icon name="report" size={20} />
          </span>
          <div className="mt-4">
            <div className="text-xs font-medium text-gray-600">อนุมัติแล้วทั้งหมด</div>
            <div className="text-4xl font-extrabold leading-none text-[#0e4a9a]">{mine.length}</div>
          </div>
        </div>
      </div>

      {!ready && <div className="text-sm text-gray-400">กำลังโหลด…</div>}

      {/* คิวที่ค้างอยู่ — ต้องจัดการก่อนเลือกเคสถัดไป */}
      {todo.length > 0 ? (
        <section className="mb-8">
          {todo.map((t) => {
            const c = customerOf(t.hn);
            const n = abn(t);
            const h = holder(t.id);
            const since = h ? new Date(h.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", hour12: false }) : "";
            return (
              <div key={t.id} className="overflow-hidden rounded-[28px] border-2 border-[#1f6fd6] bg-white shadow-lg shadow-blue-700/15">
                <div className="flex flex-wrap items-center gap-3 px-5 py-3 text-white" style={{ background: "linear-gradient(135deg,#2a7fe8,#1259bd)" }}>
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/25"><Icon name="alert" size={20} /></span>
                  <div>
                    <div className="text-base font-extrabold leading-tight">คิวที่คุณทำค้างอยู่</div>
                    <div className="text-xs font-semibold text-white/95">ตรวจและอนุมัติให้เสร็จ หรือคืนเข้าคิวกลาง ก่อนจึงจะเลือกเคสถัดไปได้</div>
                  </div>
                  {since && <span className="ml-auto rounded-full bg-white/25 px-3 py-1 text-xs font-bold">รับเคสเมื่อ {since} น.</span>}
                </div>
                <div className="flex flex-wrap items-center gap-x-8 gap-y-4 p-5 sm:p-6">
                  <div className="min-w-[14rem] flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-lg bg-[#e3ebf5] px-2 py-0.5 font-mono font-semibold text-[#1259bd]">TXN #{String(t.txn).padStart(3, "0")}</span>
                      <span className="font-mono text-gray-500">{t.date}</span>
                      {n > 0 ? <span className="rounded-full bg-[#fde4e4] px-2.5 py-0.5 font-bold text-[#c0392b]">ผิดปกติ {n}</span> : <span className="rounded-full bg-[#d3f5e0] px-2.5 py-0.5 font-bold text-[#1b7a4b]">ปกติ</span>}
                    </div>
                    <div className="mt-2 text-3xl font-extrabold leading-tight text-[#0e4a9a]">{c.name}</div>
                    <div className="mt-1 text-sm text-gray-600"><span className="font-mono">{t.hn}</span> · {packageOf(t.packageId).short} · {c.gender} · อายุ {c.age} ปี</div>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-72">
                    <Link
                      href={`/review/${t.id}`}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-extrabold text-white shadow-lg shadow-blue-700/25 transition hover:-translate-y-0.5"
                      style={{ background: "linear-gradient(135deg,#2a7fe8,#1259bd)" }}
                    >
                      <Ico name="stethoscope" />ตรวจต่อให้เสร็จ →
                    </Link>
                    <button
                      type="button"
                      onClick={() => releaseCase(t.id, doc)}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#f0616d] bg-white px-5 py-2.5 text-sm font-bold text-[#c0392b] hover:bg-[#fff1f2]"
                    >
                      <Ico name="refresh" />คืนเคสนี้เข้าคิวกลาง
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      ) : (
        ready && (
          <section className="mb-8">
            <div className="rounded-[24px] border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
              ไม่มีคิวค้างอยู่ —{" "}
              <Link href="/pick" className="font-bold text-[#1259bd] underline">ไปเลือกเคสจากคิวกลาง →</Link>
            </div>
          </section>
        )
      )}

      {/* ประวัติผลตรวจที่อนุมัติแล้ว + ตัวกรอง */}
      {(() => {
        const kw = q.trim().toLowerCase();
        const pks = Array.from(new Set(mine.map((t) => t.packageId)));
        const rows = mine.filter((t) => {
          const c = customerOf(t.hn);
          if (st !== "all" && t.step !== st) return false;
          if (pk !== "all" && t.packageId !== pk) return false;
          if (from && t.date < from) return false;
          if (to && t.date > to) return false;
          if (!kw) return true;
          return c.name.toLowerCase().includes(kw) || t.hn.toLowerCase().includes(kw) || String(t.txn).includes(kw);
        });
        const filtered = !!(q || st !== "all" || pk !== "all" || from || to);
        return (
          <section>
            <div className="mb-3 flex items-center gap-2 text-base font-extrabold text-[#0e4a9a]">
              <Icon name="check" size={18} />ผลตรวจที่ผม/ดิฉันอนุมัติแล้ว
              <span className="rounded-full bg-[#dbeafe] px-2.5 py-0.5 text-xs font-bold text-[#1259bd]">{rows.length}{filtered ? ` / ${mine.length}` : ""} ราย</span>
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 text-sm shadow-sm ring-1 ring-[#e5e7eb]">
              <div className="relative min-w-[14rem] flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#1f6fd6]"><Icon name="search" size={16} /></span>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อ, HN, เลข TXN…" className="w-full rounded-xl border border-gray-200 py-2.5 pl-9 pr-3" />
              </div>
              <select value={st} onChange={(e) => setSt(e.target.value as "all" | "signed" | "issued")} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
                <option value="all">ทุกสถานะ</option>
                <option value="signed">หมอเซ็นอนุมัติ (รอออกรายงาน)</option>
                <option value="issued">ออกรายงานแล้ว</option>
              </select>
              <select value={pk} onChange={(e) => setPk(e.target.value)} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
                <option value="all">ทุกแพ็กเกจ</option>
                {pks.map((p) => <option key={p} value={p}>{packageOf(p).short}</option>)}
              </select>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                ตั้งแต่ <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-gray-200 px-2 py-2 text-sm font-normal text-gray-700" />
              </label>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                ถึง <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-gray-200 px-2 py-2 text-sm font-normal text-gray-700" />
              </label>
              {filtered && (
                <button type="button" onClick={() => { setQ(""); setSt("all"); setPk("all"); setFrom(""); setTo(""); }} className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-bold text-[#1259bd] hover:bg-[#eef5ff]">ล้างตัวกรอง</button>
              )}
            </div>
            <div className="overflow-x-auto rounded-2xl border border-[#e5e7eb] bg-white">
              <table className="w-full text-sm">
                <thead className="bg-[#eef4fd] text-left text-xs font-bold text-[#0e4a9a]">
                  <tr>
                    <th className="px-4 py-3">วันที่</th>
                    <th className="px-3 py-3">TXN</th>
                    <th className="px-3 py-3">ผู้รับบริการ</th>
                    <th className="px-3 py-3">แพ็กเกจ</th>
                    <th className="px-3 py-3">ผิดปกติ</th>
                    <th className="px-3 py-3">สถานะ</th>
                    <th className="px-3 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const c = customerOf(t.hn);
                    const n = abn(t);
                    return (
                      <tr key={t.id} className="border-t border-gray-100 hover:bg-[#f7faff]">
                        <td className="px-4 py-3 font-mono text-xs">{t.date}</td>
                        <td className="px-3 py-3 font-mono text-xs">#{String(t.txn).padStart(3, "0")}</td>
                        <td className="px-3 py-3"><span className="font-mono text-xs text-gray-500">{t.hn}</span> <b>{c.name}</b></td>
                        <td className="px-3 py-3 text-xs">{packageOf(t.packageId).short}</td>
                        <td className="px-3 py-3">{n > 0 ? <span className="rounded-full bg-[#fde4e4] px-2 py-0.5 text-xs font-bold text-[#c0392b]">{n}</span> : <span className="text-xs text-gray-300">—</span>}</td>
                        <td className="px-3 py-3"><StepBadge step={t.step} /></td>
                        <td className="px-3 py-3 text-right">
                          <Link href={`/report/${t.id}`} className="text-xs font-bold text-[#1259bd] hover:underline">เปิดรายงาน →</Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {ready && rows.length === 0 && (
                <div className="p-8 text-center text-sm text-gray-400">{mine.length === 0 ? "ยังไม่มีประวัติการอนุมัติ" : "ไม่พบรายการตามตัวกรอง"}</div>
              )}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
