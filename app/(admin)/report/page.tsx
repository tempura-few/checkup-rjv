"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icons";
import { useCheckup } from "@/lib/store";
import { DOCTOR_SESSION_KEY, customerOf, packageOf, companyOf } from "@/lib/data";
import PageHeader from "@/components/PageHeader";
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
      <PageHeader
        icon="report"
        tone="mint"
        title="รายงานรายบุคคล"
        subtitle={
          sessionDoc
            ? `${sessionDoc} — แสดงเฉพาะผลตรวจที่คุณเคยอนุมัติ`
            : "ค้นหาด้วย HN / ชื่อ / TXN / บริษัท — รวมรายงานย้อนหลังทุกครั้งที่ตรวจ"
        }
        actions={<span className="rounded-full bg-[#d3e6ff] px-4 py-1.5 text-sm font-bold text-[#1259bd]">{rows.length} รายการ</span>}
      />

      <div className="relative mb-5 max-w-xl">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#1f6fd6]"><Icon name="search" size={18} /></span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ค้นหา… เช่น HN0001, สมชาย, 003, สยามพาณิชย์"
          className="w-full rounded-2xl border border-[#e5e7eb] bg-white py-3 pl-11 pr-4 text-sm shadow-sm focus:border-[#1f6fd6] focus:outline-none"
        />
      </div>

      <div className="overflow-hidden rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-[#eef4fd] text-left text-xs font-bold text-[#0e4a9a]">
            <tr>
              <th className="px-4 py-2">วันที่</th>
              <th className="px-3 py-3">TXN</th>
              <th className="px-3 py-3">HN / ชื่อ</th>
              <th className="px-3 py-3">Package</th>
              <th className="px-3 py-3">ประเภท</th>
              <th className="px-3 py-3">สถานะ</th>
              <th className="px-3 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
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
                  <td className="px-3 py-3 text-xs">
                    {t.companyId ? companyOf(t.companyId)?.name : "บุคคล"}
                  </td>
                  <td className="px-3 py-3">
                    <StepBadge step={t.step} />
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Link
                      href={`/report/${t.id}`}
                      className="rounded-full bg-[#d3e6ff] px-3 py-1 text-xs font-bold text-[#1259bd] hover:bg-[#bcd8ff]"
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
