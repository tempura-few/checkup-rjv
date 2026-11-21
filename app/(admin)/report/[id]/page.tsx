"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useCheckup } from "@/lib/store";
import StepBadge from "@/components/StepBadge";
import ReportSheet from "@/components/ReportSheet";

export default function ReportPage() {
  return (
    <Suspense fallback={<div className="text-gray-400">กำลังโหลดรายงาน…</div>}>
      <ReportInner />
    </Suspense>
  );
}

function ReportInner() {
  const params = useParams<{ id: string }>();
  const { txns, issue } = useCheckup();
  const t = txns.find((x) => x.id === params.id);

  if (!t) return <div className="text-gray-500">ไม่พบรายงาน (TXN นี้)</div>;

  const signed = ["signed", "issued"].includes(t.step);
  const isIssued = t.step === "issued";

  function printPdf() {
    // ด่านตรวจสอบสุดท้ายก่อนออกฉบับสมบูรณ์ — ยืนยันก่อนทุกครั้ง
    const ok = window.confirm(
      "ยืนยันออกรายงานฉบับสมบูรณ์?\n\n" +
        "เมื่อกดตกลง: สถานะจะเปลี่ยนเป็น 'ออกรายงานแล้ว' (พิมพ์/บันทึก PDF ตอนนี้)\n\n" +
        "ตรวจสอบแล้วว่า: แพทย์ e-sign อนุมัติ ✓ checklist ครบ ✓"
    );
    if (!ok) return;
    // ผ่าน print dialog → "บันทึกเป็น PDF" = ไฟล์ที่แก้ไขไม่ได้ (non-editable)
    issue(t.id);
    setTimeout(() => window.print(), 100);
  }

  return (
    <div className="mx-auto max-w-3xl">
      {/* แถบควบคุม (ไม่พิมพ์ออก) */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/report" className="text-xs text-gray-500 hover:underline">
            ← รายการรายงาน
          </Link>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="text-lg font-bold">รายงานผลตรวจสุขภาพ</h1>
            <StepBadge step={t.step} />
          </div>
        </div>
        {isIssued ? (
          <button
            onClick={() => window.print()}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            🖨 พิมพ์ / บันทึก PDF (ฉบับสมบูรณ์)
          </button>
        ) : signed ? (
          <button
            onClick={printPdf}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            🖨 ออกรายงาน PDF (จะประทับเป็นฉบับสมบูรณ์)
          </button>
        ) : (
          <div className="rounded-lg bg-amber-50 px-4 py-2 text-xs text-amber-700">
            🔒 รอแพทย์ e-sign อนุมัติก่อน — ยังเป็นฉบับร่าง (DRAFT)
            <Link href="/process" className="ml-1 font-semibold underline">
              ไปเซ็นที่ Process
            </Link>
          </div>
        )}
      </div>

      <ReportSheet t={t} draft={!isIssued} />
    </div>
  );
}
