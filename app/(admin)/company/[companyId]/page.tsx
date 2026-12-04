"use client";

import { Ico } from "@/components/Icons";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCheckup } from "@/lib/store";
import { companyOf, customerOf, packageOf } from "@/lib/data";
import PageHeader from "@/components/PageHeader";
import StepBadge from "@/components/StepBadge";
import CompanyPrintPreview from "../CompanyPrintPreview";

export default function CompanyDetailPage() {
  const { companyId } = useParams<{ companyId: string }>();
  return <CompanyDetail key={companyId} companyId={companyId} />;
}

function CompanyDetail({ companyId }: { companyId: string }) {
  const { txns, ready } = useCheckup();
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  const rows = useMemo(
    () =>
      txns
        .filter((t) => t.companyId === companyId)
        .sort((a, b) => (a.date === b.date ? a.txn - b.txn : a.date < b.date ? 1 : -1)),
    [txns, companyId]
  );

  const stats = useMemo(() => {
    const persons = rows.map((t) => ({
      t,
      c: customerOf(t.hn),
      abn: t.results.filter((r) => r.flag !== "normal"),
    }));
    const allNormal = persons.filter((p) => p.abn.length === 0).length;
    const abnCount = persons.length - allNormal;
    const itemCount: Record<string, number> = {};
    for (const p of persons)
      for (const r of p.abn) itemCount[r.item] = (itemCount[r.item] ?? 0) + 1;
    const top = Object.entries(itemCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    return { persons, allNormal, abnCount, top };
  }, [rows]);

  const company = companyOf(companyId);
  const back = (
    <Link href="/company" className="mb-3 inline-block text-sm font-semibold text-[#1259bd] hover:underline">
      ← กลับไปรายชื่อบริษัท
    </Link>
  );
  if (!ready) return <p className="text-sm text-slate-500">กำลังโหลดรายงานบริษัท…</p>;
  if (!company) return <div>{back}<p className="text-sm text-slate-600">ไม่พบบริษัทนี้</p></div>;
  const companyName = company.name;

  function exportExcel() {
    const personsSheet = stats.persons.map((p) => ({
      "วันที่ตรวจ": p.t.date,
      TXN: String(p.t.txn).padStart(3, "0"),
      HN: p.t.hn,
      "ชื่อ-สกุล": p.c.name,
      "เพศ/อายุ": `${p.c.gender}/${p.c.age}`,
      Package: packageOf(p.t.packageId).short,
      "จำนวนรายการผิดปกติ": p.abn.length,
      "รายการผิดปกติ": p.abn.map((r) => `${r.item} = ${r.value} ${r.unit}`).join("; "),
      สถานะรายงาน: p.t.step === "issued" ? "ออกรายงานแล้ว" : "ระหว่างดำเนินการ",
      "หมอเซ็น": p.t.doctor ?? "-",
    }));

    const summarySheet = [
      { รายงาน: companyName, ค่า: "" },
      { รายงาน: "วันที่ออกรายงาน", ค่า: new Date().toLocaleDateString("th-TH") },
      { รายงาน: "จำนวนรายการตรวจทั้งหมด", ค่า: stats.persons.length },
      { รายงาน: "ผลปกติทั้งหมด", ค่า: stats.allNormal },
      { รายงาน: "พบความผิดปกติอย่างน้อย 1 รายการ", ค่า: stats.abnCount },
      ...stats.top.map(([item, n]) => ({
        รายงาน: `อันดับความผิดปกติ: ${item}`,
        ค่า: `${n} ราย`,
      })),
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(personsSheet), "Persons");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summarySheet), "Summary");
    XLSX.writeFile(wb, `company-report-${companyId}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  if (showPrintPreview) {
    return (
      <CompanyPrintPreview
        companyName={companyName}
        visits={rows}
        onClose={() => setShowPrintPreview(false)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      {back}
      <PageHeader
        icon="building"
        tone="amber"
        title={companyName}
        subtitle="รายชื่อผู้รับการตรวจและภาพรวมผลตรวจ"
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowPrintPreview(true)}
              disabled={rows.length === 0}
              className="rounded-xl bg-[#1259bd] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0e4a9a] disabled:opacity-50"
            >
              <Ico name="print" />พิมพ์เล่มสรุปองค์กร
            </button>
            <button
              type="button"
              onClick={exportExcel}
              disabled={rows.length === 0}
              className="rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-700/25 hover:brightness-95 disabled:opacity-50" style={{ background: "#14a874" }}
            >
              <Ico name="download" />Export Excel
            </button>
          </>
        }
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card label="รายการตรวจทั้งหมด" value={`${stats.persons.length}`} sub="ราย" />
        <Card label="ผลปกติทั้งหมด" value={`${stats.allNormal}`} sub="ราย" tone="emerald" />
        <Card label="พบความผิดปกติ" value={`${stats.abnCount}`} sub="ราย" tone="red" />
        <div className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm p-4">
          <div className="text-xs text-gray-500">ความผิดปกติที่พบบ่อย (Overall)</div>
          <ul className="mt-1 space-y-0.5 text-xs text-gray-700">
            {stats.top.length === 0 && <li className="text-gray-400">ไม่พบความผิดปกติ</li>}
            {stats.top.map(([item, n]) => (
              <li key={item}>
                · {item} <b className="text-red-600">{n}</b> ราย
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Person table */}
      <section className="mt-6 overflow-hidden rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm">
        <div className="border-b border-gray-100 px-5 py-3 text-sm font-semibold text-gray-700">
          รายชื่อผู้รับการตรวจ — {company.name}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#eef4fd] text-left text-xs font-bold text-[#0e4a9a]">
              <tr>
                <th className="px-4 py-2">วันที่</th>
                <th className="px-3 py-3">TXN</th>
                <th className="px-3 py-3">HN</th>
                <th className="px-3 py-3">ชื่อ</th>
                <th className="px-3 py-3">เพศ/อายุ</th>
                <th className="px-3 py-3">Package</th>
                <th className="px-3 py-3">ความผิดปกติ</th>
                <th className="px-3 py-3">สถานะ</th>
                <th className="px-3 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {stats.persons.length === 0 && (
                <tr><td colSpan={9} className="px-5 py-8 text-center text-slate-500">ยังไม่มีข้อมูลการตรวจของบริษัทนี้</td></tr>
              )}
              {stats.persons.map(({ t, c, abn }) => (
                <tr key={t.id} className="border-t border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{t.date}</td>
                  <td className="px-3 py-3 font-mono text-xs">
                    #{String(t.txn).padStart(3, "0")}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">{t.hn}</td>
                  <td className="px-3 py-3">{c.name}</td>
                  <td className="px-3 py-3 text-xs">
                    {c.gender}/{c.age}
                  </td>
                  <td className="px-3 py-3 text-xs">{packageOf(t.packageId).short}</td>
                  <td className="px-3 py-3 text-xs">
                    {abn.length === 0 ? (
                      <span className="text-emerald-600">ปกติ</span>
                    ) : (
                      <span className="text-red-600">{abn.map((r) => r.item).join(", ")}</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <StepBadge step={t.step} />
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Link
                      href={`/report/${t.id}`}
                      className="rounded-full bg-[#d3e6ff] px-3 py-1 text-xs font-bold text-[#1259bd] hover:bg-[#bcd8ff]"
                    >
                      รายงาน →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Card({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "emerald" | "red";
}) {
  const accent = tone === "emerald" ? "#22c08a" : tone === "red" ? "#f0616d" : "#1f6fd6";
  const num = tone === "emerald" ? "text-[#0f8a5a]" : tone === "red" ? "text-[#d0384a]" : "text-[#0e4a9a]";
  return (
    <div className="rounded-[24px] border border-[#e5e7eb] border-t-4 bg-white p-4 shadow-sm sm:p-5" style={{ borderTopColor: accent }}>
      <div className="text-sm font-medium text-gray-600">{label}</div>
      <div className={`mt-1 text-4xl font-extrabold leading-none ${num}`}>
        {value} <span className="text-xs font-medium text-gray-500">{sub}</span>
      </div>
    </div>
  );
}
