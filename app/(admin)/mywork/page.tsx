"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DOCTOR_SESSION_KEY, customerOf, packageOf } from "@/lib/data";
import { useCheckup } from "@/lib/store";
import StepBadge from "@/components/StepBadge";

export default function MyWorkPage() {
  const { txns, ready } = useCheckup();
  const [doc, setDoc] = useState<string | null>(null);

  useEffect(() => {
    setDoc(sessionStorage.getItem(DOCTOR_SESSION_KEY));
  }, []);

  if (!doc) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <div className="text-sm font-semibold text-red-700">🔒 หน้าสำหรับแพทย์ที่ login แล้ว</div>
        <p className="mt-1 text-xs text-red-600">
          กรุณาเข้าสู่ระบบด้วยบัญชีแพทย์เพื่อเห็นคิวงานและผลตรวจของคุณ
        </p>
        <Link
          href="/login?next=/mywork"
          className="mt-3 inline-block rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          🔐 login แพทย์
        </Link>
      </div>
    );
  }

  const todo = txns.filter((t) => t.step === "checklist");
  const mine = txns
    .filter((t) => t.doctor === doc)
    .sort((a, b) => (a.date === b.date ? b.txn - a.txn : a.date < b.date ? 1 : -1));

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold">งานของฉัน</h1>
      <p className="mb-6 text-sm text-gray-500">
        🩺 {doc} — เห็นเฉพาะคิวที่รอคุณตรวจทาน และผลตรวจที่คุณเคยอนุมัติ
      </p>

      {!ready && <div className="text-sm text-gray-400">กำลังโหลด…</div>}

      {/* คิวรอตรวจทาน */}
      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold text-gray-700">
          ⏳ คิวรอผม/ดิฉันตรวจทาน ({todo.length})
        </h2>
        <div className="space-y-2">
          {todo.map((t) => {
            const c = customerOf(t.hn);
            return (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3"
              >
                <div className="text-sm">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-xs text-gray-700">
                      TXN #{String(t.txn).padStart(3, "0")}
                    </span>
                    <span className="font-mono text-xs text-gray-400">{t.date}</span>
                    <StepBadge step={t.step} />
                  </div>
                  <div className="mt-1">
                    <span className="font-mono text-xs text-gray-500">{t.hn}</span>{" "}
                    <b>{c.name}</b>{" "}
                    <span className="text-xs text-gray-500">· {packageOf(t.packageId).short}</span>
                  </div>
                </div>
                <Link
                  href={`/review/${t.id}`}
                  className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800"
                >
                  🩺 เปิดรีวิวผล
                </Link>
              </div>
            );
          })}
          {ready && todo.length === 0 && (
            <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-400">
              ไม่มีคิวค้าง — งานตรวจทานทั้งหมดถูกจัดการแล้ว 🎉
            </div>
          )}
        </div>
      </section>

      {/* ผลที่เคยอนุมัติ */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-700">
          ✅ ผลตรวจที่ผม/ดิฉันอนุมัติแล้ว ({mine.length})
        </h2>
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-4 py-2">วันที่</th>
                <th className="px-3 py-2">TXN</th>
                <th className="px-3 py-2">ผู้ป่วย</th>
                <th className="px-3 py-2">Package</th>
                <th className="px-3 py-2">สถานะ</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {mine.map((t) => {
                const c = customerOf(t.hn);
                return (
                  <tr key={t.id} className="border-t border-gray-50 hover:bg-gray-50">
                    <td className="px-4 py-2 font-mono text-xs">{t.date}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      #{String(t.txn).padStart(3, "0")}
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-mono text-xs text-gray-500">{t.hn}</span> {c.name}
                    </td>
                    <td className="px-3 py-2 text-xs">{packageOf(t.packageId).short}</td>
                    <td className="px-3 py-2">
                      <StepBadge step={t.step} />
                    </td>
                    <td className="px-3 py-2 text-right">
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
