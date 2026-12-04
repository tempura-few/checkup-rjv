"use client";

import { useState } from "react";
import { Ico } from "@/components/Icons";
import PageHeader from "@/components/PageHeader";
import { packageOf, type Transaction } from "@/lib/data";
import { buildCompanyReport, cellText, columnLabel } from "./company-report";

const number = new Intl.NumberFormat("th-TH");
const percent = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const border = "border border-slate-300 px-2 py-1.5";
const headerRow = "bg-sky-100 text-slate-900 print:[print-color-adjust:exact]";
const sheet = "print-sheet rounded-xl bg-white p-6 shadow-sm print:break-before-page";
const button = "rounded-xl bg-[#1259bd] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0e4a9a] disabled:opacity-50";

export default function CompanyPrintPreview({
  companyName,
  visits,
  onClose,
}: {
  companyName: string;
  visits: Transaction[];
  onClose: () => void;
}) {
  const dates = [...new Set(visits.map(({ date }) => date))];
  const [from, setFrom] = useState(dates[0] ?? "");
  const [to, setTo] = useState(dates[0] ?? "");
  const [packageId, setPackageId] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const packages = [...new Set(visits.map((visit) => visit.packageId))];
  const rangeInvalid = from > to;
  const latest = new Map<string, Transaction>();
  for (const visit of visits) {
    if (visit.date < from || visit.date > to || (packageId && visit.packageId !== packageId)) continue;
    const previous = latest.get(visit.hn);
    if (!previous || visit.date > previous.date || (visit.date === previous.date && visit.txn > previous.txn)) {
      latest.set(visit.hn, visit);
    }
  }
  const issued = [...latest.values()].filter(({ step }) => step === "issued");
  const pendingCount = latest.size - issued.length;
  const { people, sections, fields, summary } = buildCompanyReport(issued);
  const period = from === to ? from : `${from} ถึง ${to}`;
  const packageName = packageId ? packageOf(packageId)?.name ?? packageId : "";
  const scope = packageName ? `${period} · ${packageName}` : period;
  const filename = `company-checkup-${from}-${to}`;

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const detail = XLSX.utils.aoa_to_sheet([
      ["สรุปผลตรวจสุขภาพประจำปี", companyName, scope],
      ["ลำดับ", "ชื่อ-นามสกุล", "เลข รพ. (HN)", "วันที่ตรวจ", ...fields.map(columnLabel), "แพทย์", "ความเห็นแพทย์"],
      ...people.map(({ visit, name, cells }, index) => [
        index + 1, name, visit.hn, visit.date, ...fields.map((column) => cellText(cells.get(column.key), column)),
        visit.doctor ?? "", visit.review?.note ?? "",
      ]),
    ]);
    detail["!cols"] = [{ wch: 7 }, { wch: 30 }, { wch: 14 }, { wch: 13 }, ...fields.map(() => ({ wch: 20 })), { wch: 26 }, { wch: 36 }];
    const overview = XLSX.utils.aoa_to_sheet([
      ["สรุปภาพรวมผลตรวจสุขภาพ", companyName, scope],
      ["ผู้เข้ารับการตรวจในรายงาน", people.length],
      ["รายการ", "จำนวนตรวจ", "ปกติ", "ผิดปกติ", "ร้อยละผิดปกติ"],
      ...summary.map((row) => [row.label, row.tested, row.normal, row.abnormal, row.percent / 100]),
    ]);
    overview["!cols"] = [{ wch: 38 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 18 }];
    for (let index = 0; index < summary.length; index++) {
      overview[`E${index + 4}`].z = "0.00%";
    }
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, overview, "สรุปภาพรวม");
    XLSX.utils.book_append_sheet(workbook, detail, "ผลตรวจรายคน");
    XLSX.writeFile(workbook, `${filename}.xlsx`);
  }

  async function exportPdf() {
    setPdfError("");
    setExportingPdf(true);
    try {
      const [{ pdf }, { default: CompanyReportPdf, registerCompanyPdfFonts }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./CompanyReportPdf"),
      ]);
      registerCompanyPdfFonts(`${window.location.origin}/fonts`);
      const blob = await pdf(<CompanyReportPdf companyName={companyName} scope={scope} people={people} sections={sections} summary={summary} />).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${filename}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setPdfError("สร้างไฟล์ PDF ไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="report-wrap mx-auto max-w-5xl space-y-5 print:space-y-0">
      <div className="no-print">
        <button type="button" onClick={onClose} className="mb-3 text-sm font-semibold text-[#1259bd] hover:underline">
          ← กลับไปรายงานบริษัท
        </button>
        <PageHeader
          icon="print"
          title="พิมพ์เล่มสรุปผลตรวจองค์กร"
          subtitle={companyName}
          actions={
            <>
              <button type="button" onClick={exportExcel} disabled={!people.length} className={button}>
                <Ico name="download" />ดาวน์โหลด Excel
              </button>
              <button type="button" onClick={exportPdf} disabled={!people.length || exportingPdf} className={button}>
                <Ico name="download" />{exportingPdf ? "กำลังสร้าง PDF…" : "ดาวน์โหลด PDF"}
              </button>
            </>
          }
        />
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-sm">
          <label className="flex items-center gap-2">
            ตั้งแต่วันที่ตรวจ
            <select value={from} onChange={(event) => setFrom(event.target.value)} className="py-1.5">
              {dates.map((date) => <option key={date}>{date}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            ถึงวันที่ตรวจ
            <select value={to} onChange={(event) => setTo(event.target.value)} className="py-1.5">
              {dates.map((date) => <option key={date}>{date}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            ชุดตรวจ
            <select value={packageId} onChange={(event) => setPackageId(event.target.value)} className="max-w-52 py-1.5">
              <option value="">ทุกชุดตรวจ</option>
              {packages.map((id) => <option key={id} value={id}>{packageOf(id)?.name ?? id}</option>)}
            </select>
          </label>
          <p role="status" className="basis-full text-slate-600">
            {rangeInvalid ? "วันที่เริ่มต้องไม่เกินวันที่สิ้นสุด" : `ผู้เข้ารับการตรวจในเล่ม ${number.format(people.length)} คน${pendingCount ? ` · รอออกรายงาน ${number.format(pendingCount)} คน` : ""}`}
          </p>
          {!rangeInvalid && people.length === 0 && <p className="text-amber-800">ยังไม่มีรายงานที่ออกแล้วในช่วงที่เลือก</p>}
          {pdfError && <p role="alert" className="basis-full text-red-800">{pdfError}</p>}
        </div>
      </div>
      {people.length > 0 && (
        <>
          <header className="print-sheet flex flex-col items-center rounded-xl bg-white px-6 py-20 text-center shadow-sm print:min-h-[220mm] print:justify-center">
            <p className="mb-8 text-xl font-bold tracking-wide text-[#0e4a9a]">โรงพยาบาลราชเวช เชียงใหม่</p>
            <h2 className="text-2xl font-bold">สรุปผลตรวจสุขภาพประจำปี</h2>
            <p className="mt-3 text-lg font-semibold">{companyName}</p>
            <p className="mt-2 text-sm">{scope}</p>
            <p className="mt-1 text-sm">ผู้เข้ารับการตรวจในรายงาน {number.format(people.length)} คน</p>
          </header>
          <section className={sheet}>
            <h2 className="text-center text-xl font-bold">สรุปภาพรวมผลตรวจสุขภาพ</h2>
            <p className="mb-4 text-center text-sm">{companyName} · {scope}</p>
            <table className="w-full table-fixed border-collapse text-sm print:text-xs">
              <thead className={headerRow}>
                <tr>
                  <th className={`${border} w-[7%]`}>ลำดับ</th>
                  <th className={`${border} text-left`}>รายการ</th>
                  <th className={`${border} w-[14%]`}>จำนวนตรวจ</th>
                  <th className={`${border} w-[12%]`}>ปกติ</th>
                  <th className={`${border} w-[13%]`}>ผิดปกติ</th>
                  <th className={`${border} w-[15%]`}>ร้อยละผิดปกติ</th>
                </tr>
              </thead>
              <tbody className="text-center tabular-nums">
                {summary.map((row, index) => (
                  <tr key={row.key}>
                    <td className={border}>{index + 1}</td>
                    <th scope="row" className={`${border} text-left font-normal`}>{row.label}</th>
                    <td className={border}>{number.format(row.tested)}</td>
                    <td className={border}>{number.format(row.normal)}</td>
                    <td className={border}>{number.format(row.abnormal)}</td>
                    <td className={border}>{percent.format(row.percent)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-slate-600">ร้อยละคำนวณจากผู้ที่มีผลในรายการนั้น รวมผลก้ำกึ่งในยอดผิดปกติ</p>
          </section>
          {sections.map(({ title, columns }) => (
            <section className={sheet} key={columns[0].key}>
              <table className="w-full table-fixed border-collapse text-sm print:text-xs">
                <EmployeeHeader title={title} company={companyName} scope={scope} labels={columns.map(columnLabel)} />
                <tbody>
                  {people.map(({ visit, name, cells }, index) => (
                    <tr key={visit.id}>
                      <EmployeeIdentity index={index} hn={visit.hn} name={name} />
                      {columns.map((column) => {
                        const cell = cells.get(column.key);
                        const abnormal = cell && cell.flag !== "normal";
                        return <td key={column.key} className={`${border} break-words text-center ${abnormal ? "font-semibold text-red-800" : ""}`}>{cellText(cell, column)}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-slate-600">— หมายถึง ไม่มีผลตรวจในรายการนี้</p>
            </section>
          ))}
          <section className={sheet}>
            <table className="w-full table-fixed border-collapse text-sm print:text-xs">
              <EmployeeHeader title="แพทย์ผู้ตรวจและความเห็นแพทย์" company={companyName} scope={scope} labels={["แพทย์", "ความเห็นแพทย์"]} />
              <tbody>
                {people.map(({ visit, name }, index) => (
                  <tr key={visit.id}>
                    <EmployeeIdentity index={index} hn={visit.hn} name={name} />
                    <td className={`${border} break-words`}>{visit.doctor || "—"}</td>
                    <td className={`${border} whitespace-pre-wrap break-words`}>{visit.review?.note?.trim() || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}

function EmployeeHeader({ title, company, scope, labels }: { title: string; company: string; scope: string; labels: string[] }) {
  return (
    <thead>
      <tr>
        <th colSpan={labels.length + 3} className="pb-3 text-center">
          <span className="block text-lg">{title}</span>
          <span className="text-xs font-normal">{company} · {scope}</span>
        </th>
      </tr>
      <tr className={headerRow}>
        <th className={`${border} w-[6%]`}>ลำดับ</th>
        <th className={`${border} w-[24%] text-left`}>ชื่อ-นามสกุล</th>
        <th className={`${border} w-[13%]`}>เลข รพ.</th>
        {labels.map((label, index) => <th key={index} className={`${border} break-words`}>{label}</th>)}
      </tr>
    </thead>
  );
}

function EmployeeIdentity({ index, hn, name }: { index: number; hn: string; name: string }) {
  return (
    <>
      <td className={`${border} text-center`}>{index + 1}</td>
      <th scope="row" className={`${border} break-words text-left font-normal`}>{name}</th>
      <td className={`${border} break-words text-center`}>{hn}</td>
    </>
  );
}
