"use client";

import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { getAllCompanies } from "@/lib/data";
import { useCheckup } from "@/lib/store";

const formatDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const formatCount = new Intl.NumberFormat("th-TH");

export default function CompanyPage() {
  const { txns, ready } = useCheckup();
  const companies = getAllCompanies();
  const visitsByCompany = new Map<string, { patients: Set<string>; latest: string }>();
  if (ready) {
    for (const { companyId, hn, date } of txns) {
      if (!companyId) continue;
      const company = visitsByCompany.get(companyId) ?? { patients: new Set<string>(), latest: date };
      company.patients.add(hn);
      if (date > company.latest) company.latest = date;
      visitsByCompany.set(companyId, company);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader icon="building" tone="amber" title="รายงานบริษัท" subtitle="เลือกบริษัทเพื่อดูรายชื่อผู้รับการตรวจและดาวน์โหลดรายงาน" />
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table aria-label="รายชื่อบริษัท" className="w-full min-w-[30rem] text-left text-sm">
          <thead className="bg-[#eef4fd] text-xs font-bold text-[#0e4a9a]">
            <tr>
              <th scope="col" className="px-4 py-3 sm:px-5">บริษัท</th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">ผู้รับการตรวจ</th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 sm:px-5">วันที่ตรวจล่าสุด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ready && companies.map((company) => {
              const visits = visitsByCompany.get(company.id);
              return (
                <tr key={company.id} className="hover:bg-blue-50/40 focus-within:bg-blue-50/40">
                  <th scope="row" className="px-4 py-3.5 font-semibold sm:px-5">
                    <Link
                      href={`/company/${encodeURIComponent(company.id)}`}
                      className="rounded-sm text-[#1259bd] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
                    >
                      {company.name}
                    </Link>
                  </th>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                    {formatCount.format(visits?.patients.size ?? 0)} คน
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 sm:px-5">
                    {visits ? <time dateTime={visits.latest}>{formatDate.format(new Date(visits.latest))}</time> : "—"}
                  </td>
                </tr>
              );
            })}
            {(!ready || companies.length === 0) && (
              <tr>
                <td colSpan={3} className="px-5 py-8 text-center text-slate-500">
                  {ready ? "ยังไม่มีบริษัทใน Master Data" : "กำลังโหลดรายชื่อบริษัท…"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
