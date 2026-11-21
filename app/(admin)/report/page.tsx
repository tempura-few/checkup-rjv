"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCheckup } from "@/lib/store";
import { DOCTOR_SESSION_KEY, customerOf, packageOf, companyOf } from "@/lib/data";
import StepBadge from "@/components/StepBadge";

export default function ReportListPage() {
  const { txns } = useCheckup();
  const [q, setQ] = useState("");
  const [sessionDoc, setSessionDoc] = useState<string | null>(null);
  useEffect(() => {
    setSessionDoc(sessionStorage.getItem(DOCTOR_SESSION_KEY));
  }, []);

  const query = q.trim().toLowerCase();
  const rows = txns
    // login เป็นแพทย์ → เห็นเฉพาะผลตรวจที่ตนเคยอนุมัติ
    .filter((t) => (sessionDoc ? t.doctor === sessionDoc : true))
    .filter((t) => {
      if (!query) return true;
      const c = customerOf(t.hn);
      return (
        t.hn.toLowerCase().includes(query) ||
        c.name.toLowerCase().includes(query) ||
        String(t.txn).includes(query) ||
        (companyOf(t.companyId)?.name ?? "").toLowerCase().includes(query)
      );
    })
    .sort((a, b) => (a.date === b.date ? b.txn - a.txn : a.date < b.date ? 1 : -1));

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">รายงานรายบุคคล</h1>
      <p className="mb-4 text-sm text-gray-500">
        {sessionDoc
          ? `🩺 ${sessionDoc} — แสดงเฉพาะผลตรวจที่คุณเคยอนุมัติ`
          : "ค้นหาด้วย HN / ชื่อ / TXN / บริษัท — รวมรายงานย้อนหลังทุกครั้งที่ตรวจ"}
      </p>

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="ค้นหา… เช่น HN0001, สมชาย, 003, สยามพาณิชย์"
        className="mb-5 w-full max-w-md rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm focus:border-teal-500 focus:outline-none"
      />

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-4 py-2">วันที่</th>
              <th className="px-3 py-2">TXN</th>
              <th className="px-3 py-2">HN / ชื่อ</th>
              <th className="px-3 py-2">Package</th>
              <th className="px-3 py-2">ประเภท</th>
              <th className="px-3 py-2">สถานะ</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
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
                  <td className="px-3 py-2 text-xs">
                    {t.companyId ? companyOf(t.companyId)?.name : "บุคคล"}
                  </td>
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
        {rows.length === 0 && (
          <div className="p-10 text-center text-sm text-gray-400">ไม่พบรายการ</div>
        )}
      </div>
    </div>
  );
}
