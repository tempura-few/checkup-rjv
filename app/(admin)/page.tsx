"use client";

import Link from "next/link";
import { useCheckup } from "@/lib/store";
import { useMisQueue } from "@/lib/useMisQueue";
import {
  getAllPackages,
  STEP_ORDER,
  TODAY,
  customerOf,
  packageOf,
  type Step,
} from "@/lib/data";
import StepBadge from "@/components/StepBadge";
import { Icon, type IconName } from "@/components/Icons";

export default function DashboardPage() {
  const { txns, ready } = useCheckup();
  const live = useMisQueue();

  const today = txns.filter((t) => t.date === TODAY);
  const pending = txns.filter((t) => t.step !== "issued");
  const issuedAll = txns.filter((t) => t.step === "issued");

  const byPackage = getAllPackages().map((p) => ({
    pkg: p,
    count: txns.filter((t) => t.packageId === p.id).length,
  }));
  const maxPkg = Math.max(1, ...byPackage.map((b) => b.count));

  const byStep = STEP_ORDER.map((s) => ({
    step: s as Step,
    count: txns.filter((t) => t.step === s).length,
  }));

  const abnCount = (t: (typeof txns)[number]) =>
    t.results.filter((r) => r.flag === "abnormal").length;

  if (!ready) return <div className="text-gray-400">กำลังโหลด…</div>;

  const waitDoctor = txns.filter((t) => t.step === "checklist").length;
  const waitIssue = txns.filter((t) => t.step === "signed").length;
  const issuedToday = today.filter((t) => t.step === "issued").length;
  const donePct = today.length ? Math.round((issuedToday / today.length) * 100) : 0;
  const misReady = live.rows.filter((r) => r.resultsReady).length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-gray-500">ภาพรวมวันที่ {TODAY} · ข้อมูลจากคิวงานในระบบ (mock MIS)</p>
        </div>
      </div>

      {/* Bento grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* ฮีโร่: รายวันนี้ + สถานะ MIS */}
        <section
          className="relative col-span-2 flex flex-col justify-between overflow-hidden rounded-[28px] p-6 text-white shadow-lg shadow-teal-900/10 lg:row-span-2"
          style={{ background: "linear-gradient(135deg,#2a7fe8 0%,#1259bd 60%,#0e4a9a 100%)" }}
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-12 right-10 h-32 w-32 rounded-full bg-white/10" />
          <div className="relative">
            <div className="text-sm font-medium text-white/85">ผู้เข้ารับการตรวจวันนี้</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-6xl font-extrabold leading-none">{today.length}</span>
              <span className="text-lg font-medium text-white/85">คน</span>
              <span className="ml-auto rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">ออกรายงานแล้ว {donePct}%</span>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-gradient-to-r from-[#7ff0c8] to-[#19d3a0]" style={{ width: `${donePct}%` }} />
            </div>
          </div>
          <div className="relative mt-6 rounded-2xl bg-white/15 p-4 backdrop-blur-sm">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${live.error ? "bg-red-300" : "bg-emerald-300"}`} />
              คิวจากระบบ MIS วันนี้ (อัปเดตสด)
            </div>
            <div className="mt-1 text-xs text-white/90">
              {live.error
                ? `${live.error}`
                : `${live.rows.length} คิว · ผลครบ ${misReady} · รอผล ${live.rows.length - misReady}${
                    live.fetchedAt ? ` · อัปเดต ${live.fetchedAt.toLocaleTimeString("th-TH")}` : ""
                  }`}
            </div>
            <Link
              href="/process?tab=checklist"
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#0e4a9a] shadow hover:bg-blue-50"
            >
              ไปคิวงาน <span aria-hidden>→</span>
            </Link>
          </div>
        </section>

        <StatTile label="รอแพทย์ตรวจทานผล" value={waitDoctor} unit="ราย" tone="amber" icon="process" />
        <StatTile label="รอออกรายงาน (แพทย์อนุมัติแล้ว)" value={waitIssue} unit="ราย" tone="sky" icon="report" />
        <StatTile label="ออกรายงานให้ลูกค้าแล้ววันนี้" value={issuedToday} unit="ราย" tone="emerald" icon="report" />
        <StatTile label="ค้างอยู่ระหว่างดำเนินการ" value={pending.length} unit="ราย" tone="rose" icon="process" />

        {/* แยกตาม Package */}
        <section className="col-span-2 rounded-[28px] border border-white/70 bg-white p-5 shadow-sm lg:row-span-2">
          <h2 className="mb-4 text-sm font-semibold text-gray-700">จำนวนรายแยกตาม Package</h2>
          {byPackage.map(({ pkg, count }) => (
            <div key={pkg.id} className="mb-3">
              <div className="mb-1 flex justify-between gap-2 text-xs text-gray-600">
                <span>{pkg.name}</span>
                <span className="shrink-0 font-semibold">{count} ราย</span>
              </div>
              <div className="h-2.5 rounded-full bg-blue-50">
                <div className="h-2.5 rounded-full bg-gradient-to-r from-[#4f9cf0] to-[#1259bd]" style={{ width: `${(count / maxPkg) * 100}%` }} />
              </div>
            </div>
          ))}
        </section>

        {/* สถานะใน process */}
        <section className="col-span-2 rounded-[28px] border border-white/70 bg-white p-5 shadow-sm lg:row-span-2">
          <h2 className="mb-4 text-sm font-semibold text-gray-700">สถานะคิวงานทุกขั้นตอน</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {byStep.map(({ step, count }) => (
              <div key={step} className="flex flex-col items-start gap-2 rounded-2xl bg-gray-50 p-3">
                <StepBadge step={step} />
                <span className="text-2xl font-bold text-gray-800">
                  {count} <span className="text-xs font-medium text-gray-500">ราย</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* ตารางรายการล่าสุดวันนี้ */}
        <section className="col-span-2 overflow-hidden rounded-[28px] border border-white/70 bg-white shadow-sm lg:col-span-4">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="text-sm font-semibold text-gray-700">คิววันนี้ (ล่าสุดก่อน)</h2>
            <Link href="/process" className="text-xs font-medium text-[#1259bd] hover:underline">
              ดูทั้งหมดใน Process →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-5 py-2">TXN</th>
                  <th className="px-3 py-3">HN</th>
                  <th className="px-3 py-3">ชื่อ</th>
                  <th className="px-3 py-3">Package</th>
                  <th className="px-3 py-3">ผิดปกติ</th>
                  <th className="px-3 py-3">สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {[...today]
                  .sort((a, b) => b.txn - a.txn)
                  .map((t) => {
                    const c = customerOf(t.hn);
                    return (
                      <tr key={t.id} className="border-t border-gray-50 hover:bg-gray-50">
                        <td className="px-5 py-3 font-mono text-xs">{t.txn}</td>
                        <td className="px-3 py-3 font-mono text-xs">{t.hn}</td>
                        <td className="whitespace-nowrap px-3 py-2">{c.name}</td>
                        <td className="px-3 py-3 text-xs">{packageOf(t.packageId).short}</td>
                        <td className="px-3 py-3">
                          {abnCount(t) > 0 ? (
                            <span className="rounded bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-600">
                              {abnCount(t)} รายการ
                            </span>
                          ) : (
                            <span className="text-xs text-emerald-600">ปกติ</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <StepBadge step={t.step} />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

    </div>
  );
}

function StatTile({
  label,
  value,
  unit,
  tone,
  icon,
  onClick,
  hint,
  href,
}: {
  label: string;
  value: number;
  unit: string;
  tone: "amber" | "emerald" | "sky" | "rose";
  icon: IconName;
  onClick?: () => void;
  hint?: string;
  href?: string;
}) {
  const tones: Record<string, { bg: string; chip: string; num: string }> = {
    amber: { bg: "bg-white", chip: "bg-[#ffe9c2] text-[#b86e00]", num: "text-[#0e4a9a]" },
    emerald: { bg: "bg-white", chip: "bg-[#c9f5e2] text-[#0f8a5a]", num: "text-[#0e4a9a]" },
    sky: { bg: "bg-white", chip: "bg-[#d3e6ff] text-[#1f6fd6]", num: "text-[#0e4a9a]" },
    rose: { bg: "bg-white", chip: "bg-[#ffd9dc] text-[#d0384a]", num: "text-[#0e4a9a]" },
  };
  const c = tones[tone];
  const inner = (
    <>
      <div className="flex items-start justify-between">
        <span className={`grid h-10 w-10 place-items-center rounded-2xl ${c.chip}`}>
          <Icon name={icon} size={20} />
        </span>
        {hint && <span className="rounded-full bg-[#eef3f9] px-2 py-0.5 text-[10px] font-semibold text-[#1259bd]">{hint} →</span>}
      </div>
      <div className="mt-4">
        <div className="text-sm font-medium text-gray-700">{label}</div>
        <div className="mt-0.5 flex items-baseline gap-1">
          <span className={`text-4xl font-extrabold leading-none ${c.num}`}>{value}</span>
          <span className="text-xs font-medium text-gray-600">{unit}</span>
        </div>
      </div>
    </>
  );
  const cls = `flex flex-col justify-between rounded-[24px] border border-[#e5e7eb] p-4 text-left shadow-sm sm:p-5 ${c.bg}`;
  if (href)
    return (
      <Link href={href} className={`${cls} transition hover:-translate-y-0.5 hover:shadow-md`}>
        {inner}
      </Link>
    );
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} transition hover:-translate-y-0.5 hover:shadow-md`}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
