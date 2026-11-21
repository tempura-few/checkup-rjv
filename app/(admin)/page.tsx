"use client";

import { useState } from "react";
import Link from "next/link";
import { useCheckup } from "@/lib/store";
import {
  CUSTOMERS,
  getAllPackages,
  STEP_ORDER,
  TODAY,
  companyOf,
  customerOf,
  packageOf,
  type Step,
} from "@/lib/data";
import StepBadge from "@/components/StepBadge";

export default function DashboardPage() {
  const { txns, ready, syncFromMis, lastSync } = useCheckup();
  const [syncing, setSyncing] = useState(false);

  async function doSync() {
    setSyncing(true);
    try {
      await syncFromMis();
    } finally {
      setSyncing(false);
    }
  }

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

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <p className="mb-4 text-sm text-gray-500">
        ภาพรวมวันที่ {TODAY} · ข้อมูลดึงจากคิวงานในระบบ (mock MIS)
      </p>

      {/* Sync จาก MIS (intranet) */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-5 py-3">
        <div className="text-sm">
          <div className="font-semibold text-sky-900">⟳ Sync ข้อมูลจาก MIS (intranet)</div>
          <div className="text-xs text-sky-700">
            ต้นทาง: MIS@intranet (mock · จริงคือ endpoint/DB ใน LAN โรงพยาบาล)
            {lastSync && (
              <span className="ml-1 font-medium">
                · ล่าสุด {lastSync.at}: นำเข้า {lastSync.imported} รายการ
                {lastSync.ids.length > 0 &&
                  ` (TXN #${lastSync.ids.map((i) => i.split("-")[1]).join(", #")})`}
              </span>
            )}
          </div>
        </div>
        <button
          onClick={doSync}
          disabled={syncing}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:bg-sky-300"
        >
          {syncing ? "กำลัง sync…" : "Sync ตอนนี้"}
        </button>
      </div>

      {/* Stat cards */}
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="รายวันนี้ (TXN)" value={today.length} unit="ราย" tone="teal" />
        <StatCard label="รอดำเนินการ" value={pending.length} unit="ราย" tone="amber" />
        <StatCard label="ออกรายงานแล้ว (สะสม)" value={issuedAll.length} unit="ราย" tone="emerald" />
        <StatCard label="ลูกค้าในระบบ (HN)" value={CUSTOMERS.length} unit="คน" tone="sky" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* แยกตาม Package */}
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold text-gray-700">
            จำนวนรายแยกตาม Package (grouping)
          </h2>
          {byPackage.map(({ pkg, count }) => (
            <div key={pkg.id} className="mb-3">
              <div className="mb-1 flex justify-between text-xs text-gray-600">
                <span>{pkg.name}</span>
                <span className="font-semibold">{count} ราย</span>
              </div>
              <div className="h-2.5 rounded-full bg-gray-100">
                <div
                  className="h-2.5 rounded-full bg-teal-500"
                  style={{ width: `${(count / maxPkg) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </section>

        {/* สถานะใน process */}
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold text-gray-700">
            สถานะคิวงานทุกขั้นตอน (Process)
          </h2>
          <div className="space-y-2">
            {byStep.map(({ step, count }) => (
              <div key={step} className="flex items-center justify-between">
                <StepBadge step={step} />
                <span className="text-sm font-semibold text-gray-700">{count} ราย</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* ตารางรายการล่าสุดวันนี้ */}
      <section className="mt-8 overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-gray-700">คิววันนี้ (ล่าสุดก่อน)</h2>
          <Link href="/process" className="text-xs font-medium text-teal-700 hover:underline">
            ดูทั้งหมดใน Process →
          </Link>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-5 py-2">TXN</th>
              <th className="px-3 py-2">HN</th>
              <th className="px-3 py-2">ชื่อ</th>
              <th className="px-3 py-2">Package</th>
              <th className="px-3 py-2">ผิดปกติ</th>
              <th className="px-3 py-2">สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {[...today]
              .sort((a, b) => b.txn - a.txn)
              .map((t) => {
                const c = customerOf(t.hn);
                return (
                  <tr key={t.id} className="border-t border-gray-50 hover:bg-gray-50">
                    <td className="px-5 py-2 font-mono text-xs">{t.txn}</td>
                    <td className="px-3 py-2 font-mono text-xs">{t.hn}</td>
                    <td className="px-3 py-2">{c.name}</td>
                    <td className="px-3 py-2 text-xs">{packageOf(t.packageId).short}</td>
                    <td className="px-3 py-2">
                      {abnCount(t) > 0 ? (
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-600">
                          {abnCount(t)} รายการ
                        </span>
                      ) : (
                        <span className="text-xs text-emerald-600">ปกติ</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <StepBadge step={t.step} />
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  unit,
  tone,
}: {
  label: string;
  value: number;
  unit: string;
  tone: "teal" | "amber" | "emerald" | "sky";
}) {
  const tones: Record<string, string> = {
    teal: "bg-teal-50 text-teal-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    sky: "bg-sky-50 text-sky-700",
  };
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-3xl font-bold">{value}</span>
        <span className={`rounded px-1.5 text-xs ${tones[tone]}`}>{unit}</span>
      </div>
    </div>
  );
}
