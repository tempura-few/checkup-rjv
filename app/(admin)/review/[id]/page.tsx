"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  DOCTOR_SESSION_KEY,
  getAllDoctors,
  customerOf,
  packageOf,
  companyOf,
} from "@/lib/data";
import { useCheckup } from "@/lib/store";
import StepBadge, { FlagTag } from "@/components/StepBadge";
import SignPad from "@/components/SignPad";

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="text-gray-400">กำลังโหลด…</div>}>
      <ReviewInner />
    </Suspense>
  );
}

function ReviewInner() {
  const params = useParams<{ id: string }>();
  const { txns, approveReview } = useCheckup();
  const t = txns.find((x) => x.id === params.id);

  const [acks, setAcks] = useState<Record<string, boolean>>(t?.review?.acks ?? {});
  const [note, setNote] = useState(t?.review?.note ?? "");
  // ตัวตนแพทย์มาจาก user ที่ login เท่านั้น — ไม่เลือกจาก dropdown
  const [sessionDoc, setSessionDoc] = useState<string | null>(null);
  useEffect(() => {
    setSessionDoc(sessionStorage.getItem(DOCTOR_SESSION_KEY));
  }, []);
  // ลายเซ็นดึงจาก Master Data ของแพทย์ที่ login อัตโนมัติ
  const [signUrl, setSignUrl] = useState<string | null>(null);
  useEffect(() => {
    if (sessionDoc) {
      setSignUrl(getAllDoctors().find((d) => d.name === sessionDoc)?.sign ?? null);
    }
  }, [sessionDoc]);
  const [done, setDone] = useState(false);

  const doctor = sessionDoc ?? "";

  const attention = useMemo(
    () => (t ? t.results.filter((r) => r.flag !== "normal") : []),
    [t]
  );
  const acksDone = attention.every((r) => acks[r.item]);

  if (!t) return <div className="text-gray-500">ไม่พบรายการ (TXN นี้)</div>;

  const c = customerOf(t.hn);
  const pkg = packageOf(t.packageId);
  const approved = ["signed", "issued"].includes(t.step);
  const canApprove = t.step === "checklist";

  // เคสถัดไปที่รอแพทย์ — ลำดับเดียวกับแท็บ "รอแพทย์" (ผิดปกติมากก่อน แล้วมาก่อนทำก่อน)
  const abn = (x: typeof t) => x.results.filter((r) => r.flag === "abnormal").length;
  const queue = txns
    .filter((x) => x.step === "checklist" && x.id !== t.id)
    .sort((a, b) => abn(b) - abn(a) || (a.date === b.date ? a.txn - b.txn : a.date < b.date ? -1 : 1));
  const nextCase = queue[0];

  function approve() {
    if (!t || !signUrl || !acksDone || !sessionDoc) return;
    approveReview(t.id, { acks, note }, sessionDoc, signUrl);
    setDone(true);
  }

  function logout() {
    sessionStorage.removeItem(DOCTOR_SESSION_KEY);
    setSessionDoc(null);
    setSignUrl(null);
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/process" className="text-xs text-gray-500 hover:underline">
            ← คิวงาน
          </Link>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="text-lg font-bold">แพทย์ตรวจทานผลและอนุมัติ</h1>
            <StepBadge step={t.step} />
          </div>
          <div className="text-xs text-gray-500">
            TXN #{String(t.txn).padStart(3, "0")} · {t.date} · {t.hn} · {c.name} ·{" "}
            {pkg.short} · {t.companyId ? companyOf(t.companyId)?.name : "รายบุคคล"}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {approved && (
            <Link
              href={`/report/${t.id}`}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              เปิดรายงาน
            </Link>
          )}
          {nextCase ? (
            <Link
              href={`/review/${nextCase.id}`}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                approved ? "bg-teal-700 text-white hover:bg-teal-800" : "border border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              เคสถัดไป → <span className="font-normal opacity-80">(เหลือ {queue.length})</span>
            </Link>
          ) : (
            approved && <span className="text-xs text-gray-500">ไม่มีเคสรอรีวิวแล้ว 🎉</span>
          )}
        </div>
      </div>

      {done && (
        <div className="no-print mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          ✓ อนุมัติแล้ว — รายงานปลดล็อกพร้อมออก PDF ฉบับสมบูรณ์
        </div>
      )}
      {canApprove && !sessionDoc && (
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>🔒 ต้อง login ด้วยบัญชีแพทย์จึงจะติกรับทราบ/อนุมัติได้ — ตอนนี้ดูผลแบบอ่านอย่างเดียว</span>
          <Link
            href={`/login?next=/review/${t.id}`}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            🔐 login แพทย์
          </Link>
        </div>
      )}
      {canApprove && sessionDoc && !done && (
        <div className="no-print mb-4 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
          รายงานจะออกได้ก็ต่อเมื่อแพทย์ (1) รับทราบรายการผิดปกติครบทุกข้อ (2) e-sign อนุมัติในหน้านี้
        </div>
      )}

      {/* ตารางผลตรวจ — แพทย์ดูค่าจริง */}
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-700">ผลตรวจทั้งหมด (ดูค่าจริง)</h2>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-3 py-1.5">กลุ่ม</th>
              <th className="px-2 py-1.5">รายการ</th>
              <th className="px-2 py-1.5">ผล</th>
              <th className="px-2 py-1.5">หน่วย</th>
              <th className="px-2 py-1.5">ค่าอ้างอิง</th>
              {canApprove && <th className="px-2 py-1.5">แพทย์รับทราบ</th>}
            </tr>
          </thead>
          <tbody>
            {t.results.map((r) => (
              <tr
                key={r.item}
                className={`border-t border-gray-50 ${
                  r.flag === "abnormal" ? "bg-red-50/60" : r.flag === "borderline" ? "bg-amber-50/60" : ""
                }`}
              >
                <td className="px-3 py-1.5 text-xs text-gray-500">{r.group}</td>
                <td className="px-2 py-1.5">
                  {r.item}
                  <FlagTag flag={r.flag} />
                </td>
                <td
                  className={`px-2 py-1.5 font-mono ${
                    r.flag === "abnormal" ? "font-bold text-red-600" : ""
                  }`}
                >
                  {r.value}
                </td>
                <td className="px-2 py-1.5 text-xs text-gray-500">{r.unit}</td>
                <td className="px-2 py-1.5 text-xs text-gray-600">{r.ref}</td>
                {canApprove && (
                  <td className="px-2 py-1.5 text-center">
                    {r.flag !== "normal" ? (
                      <input
                        type="checkbox"
                        checked={!!acks[r.item]}
                        disabled={!sessionDoc}
                        onChange={() => setAcks((a) => ({ ...a, [r.item]: !a[r.item] }))}
                        className="h-4 w-4 accent-violet-700 disabled:opacity-40"
                        aria-label={`รับทราบ ${r.item}`}
                      />
                    ) : (
                      <span className="text-[10px] text-gray-300">—</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {canApprove && (
          <div className="mt-2 text-xs text-gray-500">
            รับทราบแล้ว {attention.filter((r) => acks[r.item]).length}/{attention.length} รายการผิดปกติ
            {!acksDone && (
              <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-amber-700">
                ต้องรับทราบครบก่อนอนุมัติ
              </span>
            )}
          </div>
        )}
      </section>

      {/* ภาพ EKG ที่เจ้าหน้าที่แนบ — แพทย์ดูเพื่อแปลผล */}
      {pkg.hasEkg && (
        <section className="mt-4 rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-gray-700">
            คลื่นไฟฟ้าหัวใจ (EKG){" "}
            <span className="font-normal text-gray-400">— ไฟล์ภาพจากเครื่องตรวจ</span>
          </h2>
          {t.ekgImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={t.ekgImage} alt="คลื่นไฟฟ้าหัวใจ (EKG)" className="w-full rounded border border-gray-200" />
          ) : (
            <div className="rounded border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-xs text-gray-400">
              ยังไม่แนบไฟล์ภาพ EKG (เจ้าหน้าที่ยังไม่ได้แนบในขั้น checklist)
            </div>
          )}
        </section>
      )}

      {/* ความเห็นแพทย์ */}
      <section className="mt-4 rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-2 text-sm font-semibold text-gray-700">
          ความเห็น / คำแนะนำแพทย์ <span className="font-normal text-gray-400">(พิมพ์ลงรายงาน)</span>
        </h2>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={approved || !sessionDoc}
          rows={3}
          placeholder="เช่น แนะนำตรวจ HbA1c ซ้ำใน 3 เดือน, ปรึกษาอายุรแพทย์ต่อมไร้ท่อ"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none disabled:bg-gray-50"
        />
      </section>

      {/* e-sign + อนุมัติ */}
      <section className="mt-4 rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            {sessionDoc ? (
              <div className="no-print mb-2 flex items-center gap-2">
                <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">
                  🩺 ลงชื่อในนาม: {sessionDoc}
                </span>
                <button
                  onClick={logout}
                  className="text-[11px] text-gray-400 hover:underline"
                >
                  ออกจากระบบ
                </button>
              </div>
            ) : (
              !approved && (
                <div className="no-print mb-2 text-xs text-red-500">
                  ยังไม่ได้ login ในฐานะแพทย์
                </div>
              )
            )}
            {(approved || sessionDoc) && (
              <SignPad
                label="e-sign แพทย์ผู้อนุมัติผล"
                saved={approved ? t.signDoctor : signUrl ?? undefined}
                onSave={(url) => setSignUrl(url)}
                saveLabel="ยืนยันลายเซ็น"
              />
            )}
            <div className="no-print mt-1 max-w-xs text-[10px] text-gray-400">
              ลายเซ็นดึงจาก Master Data ของแพทย์ที่ login อัตโนมัติ — กด “แก้ไขลายเซ็น”
              เพื่อวาดใหม่เฉพาะรายการนี้
            </div>
          </div>
          <div className="text-right">
            {approved ? (
              <div className="text-sm text-gray-600">
                <div className="font-semibold text-emerald-700">อนุมัติแล้ว</div>
                <div className="text-xs">
                  {t.doctor} · {t.review?.reviewedAt ?? "-"}
                </div>
                {t.review?.note && (
                  <div className="mt-1 max-w-xs rounded bg-gray-50 px-2 py-1 text-xs text-gray-600">
                    “{t.review.note}”
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={approve}
                disabled={!acksDone || !signUrl || !sessionDoc}
                className="rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:bg-gray-300"
              >
                ✓ อนุมัติผลตรวจ (e-sign)
              </button>
            )}
            {!approved && (
              <div className="mt-1 text-[11px] text-gray-400">
                ปุ่มจะปลดล็อกเมื่อรับทราบครบ + มีลายเซ็น
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
