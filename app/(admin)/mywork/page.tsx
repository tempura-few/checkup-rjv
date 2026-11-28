"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DOCTOR_SESSION_KEY, customerOf, packageOf } from "@/lib/data";
import { useCheckup } from "@/lib/store";
import StepBadge from "@/components/StepBadge";
import { Icon, Ico } from "@/components/Icons";

export default function MyWorkPage() {
  const { txns, ready } = useCheckup();
  const [doc, setDoc] = useState<string | null>(null);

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

  const todo = txns.filter((t) => t.step === "checklist");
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
          <div className="relative flex items-center gap-2 text-sm text-white/85">
            <Icon name="stethoscope" size={18} /> งานของฉัน
          </div>
          <div className="relative mt-1 text-lg font-bold leading-snug">{doc}</div>
          <div className="relative mt-3 text-sm text-white/90">
            {todo.length > 0 ? (
              <>
                มี <b className="text-2xl font-extrabold">{todo.length}</b> ราย รอตรวจทาน
              </>
            ) : (
              "ไม่มีคิวค้าง "
            )}
          </div>
        </section>
        <div className="flex flex-col justify-between rounded-[24px] border border-[#e5e7eb] bg-white p-5 shadow-sm">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#fdecd2] text-[#a35a12]">
            <Icon name="process" size={20} />
          </span>
          <div className="mt-4">
            <div className="text-xs font-medium text-gray-600">รอตรวจทาน</div>
            <div className="text-4xl font-extrabold leading-none text-[#0e4a9a]">{todo.length}</div>
          </div>
        </div>
        <div className="flex flex-col justify-between rounded-[24px] border border-[#e5e7eb] bg-white p-5 shadow-sm">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#d9f1e6] text-[#1f7a56]">
            <Icon name="report" size={20} />
          </span>
          <div className="mt-4">
            <div className="text-xs font-medium text-gray-600">อนุมัติแล้ว</div>
            <div className="text-4xl font-extrabold leading-none text-[#0e4a9a]">{mine.length}</div>
          </div>
        </div>
      </div>

      {!ready && <div className="text-sm text-gray-400">กำลังโหลด…</div>}

      {/* คิวรอตรวจทาน */}
      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold text-gray-700"><Ico name="clock" />คิวรอตรวจทาน ({todo.length})</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {todo.map((t) => {
            const c = customerOf(t.hn);
            const n = abn(t);
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between gap-3 rounded-[24px] border border-white/70 bg-white p-4 shadow-sm"
              >
                <div className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#e3ebf5] px-2 py-0.5 font-mono text-xs font-semibold text-[#1259bd]">
                      TXN #{String(t.txn).padStart(3, "0")}
                    </span>
                    <span className="font-mono text-xs text-gray-400">{t.date}</span>
                    {n > 0 && (
                      <span className="ml-auto rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">
                        ผิดปกติ {n}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-base font-semibold">{c.name}</div>
                  <div className="text-xs text-gray-500">
                    <span className="font-mono">{t.hn}</span> · {packageOf(t.packageId).short}
                  </div>
                </div>
                <Link
                  href={`/review/${t.id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1259bd] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0e4a9a]"
                >
                  <Ico name="stethoscope" />เปิดรีวิวผล →
                </Link>
              </div>
            );
          })}
          {ready && todo.length === 0 && (
            <div className="rounded-[24px] border border-dashed border-gray-300 p-8 text-center text-sm text-gray-400 sm:col-span-2">
              ไม่มีคิวค้าง — งานตรวจทานทั้งหมดถูกจัดการแล้ว 
            </div>
          )}
        </div>
      </section>

      {/* ผลที่เคยอนุมัติ */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-700">
          <Ico name="check" />ผลตรวจที่ผม/ดิฉันอนุมัติแล้ว ({mine.length})
        </h2>
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-4 py-2">วันที่</th>
                <th className="px-3 py-3">TXN</th>
                <th className="px-3 py-3">ผู้ป่วย</th>
                <th className="px-3 py-3">Package</th>
                <th className="px-3 py-3">สถานะ</th>
                <th className="px-3 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {mine.map((t) => {
                const c = customerOf(t.hn);
                return (
                  <tr key={t.id} className="border-t border-gray-50 hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">{t.date}</td>
                    <td className="px-3 py-3 font-mono text-xs">
                      #{String(t.txn).padStart(3, "0")}
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-mono text-xs text-gray-500">{t.hn}</span> {c.name}
                    </td>
                    <td className="px-3 py-3 text-xs">{packageOf(t.packageId).short}</td>
                    <td className="px-3 py-3">
                      <StepBadge step={t.step} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Link
                        href={`/report/${t.id}`}
                        className="text-xs font-medium text-teal-700 hover:underline"
                      >
                        เปิดรายงาน →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {ready && mine.length === 0 && (
            <div className="p-8 text-center text-sm text-gray-400">ยังไม่มีประวัติการอนุมัติ</div>
          )}
        </div>
      </section>
    </div>
  );
}
