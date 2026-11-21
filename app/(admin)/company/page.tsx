"use client";

import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import Link from "next/link";
import { useCheckup } from "@/lib/store";
import { getAllCompanies, customerOf, packageOf } from "@/lib/data";
import StepBadge from "@/components/StepBadge";

export default function CompanyPage() {
  const { txns } = useCheckup();
  const [companyId, setCompanyId] = useState(getAllCompanies()[0].id);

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

  function exportExcel() {
    const company = getAllCompanies().find((c) => c.id === companyId)!;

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
      { รายงาน: company.name, ค่า: "" },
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

  const company = getAllCompanies().find((c) => c.id === companyId)!;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">รายงานบริษัท (Company Overall)</h1>
          <p className="text-sm text-gray-500">
            รายชื่อพนักงานบริษัท + ภาพรวมผลตรวจ — ส่งออกเป็น Excel (2 sheet: Persons + Summary)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
          >
            {getAllCompanies().map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            onClick={exportExcel}
            className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            ⬇ Export Excel
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card label="รายการตรวจทั้งหมด" value={`${stats.persons.length}`} sub="ราย" />
        <Card label="ผลปกติทั้งหมด" value={`${stats.allNormal}`} sub="ราย" tone="emerald" />
        <Card label="พบความผิดปกติ" value={`${stats.abnCount}`} sub="ราย" tone="red" />
        <div className="rounded-xl border border-gray-200 bg-white p-4">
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
      <section className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-5 py-3 text-sm font-semibold text-gray-700">
          รายชื่อผู้รับการตรวจ — {company.name}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-4 py-2">วันที่</th>
                <th className="px-3 py-2">TXN</th>
                <th className="px-3 py-2">HN</th>
                <th className="px-3 py-2">ชื่อ</th>
                <th className="px-3 py-2">เพศ/อายุ</th>
                <th className="px-3 py-2">Package</th>
                <th className="px-3 py-2">ความผิดปกติ</th>
                <th className="px-3 py-2">สถานะ</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {stats.persons.map(({ t, c, abn }) => (
                <tr key={t.id} className="border-t border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-2 font-mono text-xs">{t.date}</td>
                  <td className="px-3 py-2 font-mono text-xs">
                    #{String(t.txn).padStart(3, "0")}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{t.hn}</td>
                  <td className="px-3 py-2">{c.name}</td>
                  <td className="px-3 py-2 text-xs">
                    {c.gender}/{c.age}
                  </td>
                  <td className="px-3 py-2 text-xs">{packageOf(t.packageId).short}</td>
                  <td className="px-3 py-2 text-xs">
                    {abn.length === 0 ? (
                      <span className="text-emerald-600">ปกติ</span>
                    ) : (
                      <span className="text-red-600">{abn.map((r) => r.item).join(", ")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <StepBadge step={t.step} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Link
                      href={`/report/${t.id}`}
                      className="text-xs font-medium text-teal-700 hover:underline"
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
  const toneCls =
    tone === "emerald" ? "text-emerald-600" : tone === "red" ? "text-red-600" : "text-gray-800";
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-1 text-3xl font-bold ${toneCls}`}>
        {value} <span className="text-xs font-normal text-gray-400">{sub}</span>
      </div>
    </div>
  );
}
