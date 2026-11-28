"use client";

import { Ico } from "@/components/Icons";
import { Suspense, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useCheckup } from "@/lib/store";
import { checklistStatus, customerOf, packageOf, companyOf } from "@/lib/data";
import SignPad from "@/components/SignPad";

export default function ChecklistPage() {
  return (
    <Suspense fallback={<div className="text-gray-400">กำลังโหลด…</div>}>
      <ChecklistInner />
    </Suspense>
  );
}

function ChecklistInner() {
  const params = useParams<{ id: string }>();
  const { txns, toggleCheck, saveSign, saveEkg, sendToDoctor } = useCheckup();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [ekgErr, setEkgErr] = useState("");
  const t = txns.find((x) => x.id === params.id);

  if (!t) {
    return <div className="text-gray-500">ไม่พบรายการ (TXN นี้)</div>;
  }

  const onEkgFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setEkgErr("รองรับเฉพาะไฟล์ภาพ (PNG/JPEG/GIF/WEBP)");
      return;
    }
    if (file.size > 5_000_000) {
      setEkgErr("ไฟล์ใหญ่เกิน 5MB");
      return;
    }
    setEkgErr("");
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      saveEkg(t.id, url);
      fetch("/api/ekg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl: url, fileName: file.name }),
      }).catch(() => {});
    };
    reader.readAsDataURL(file);
  };

  const c = customerOf(t.hn);
  const pkg = packageOf(t.packageId);
  const st = checklistStatus(t);
  const { rows, allChecked } = st;
  const groups = rows.filter((k) => k !== "EKG");
  const waitingDoctor = t.step === "checklist";

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-gray-500">
          Checklist e-doc — กดเช็ครายการที่ตรวจครบ แล้ว e-sign เจ้าหน้าที่/แพทย์เพื่ออนุมัติ
          (สถานะเช็คและลายเซ็นบันทึกในระบบ)
        </div>
        <div className="flex gap-2">
          <Link
            href="/process"
            className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-700/30 transition hover:-translate-x-0.5 print:hidden" style={{ background: "linear-gradient(135deg,#2a7fe8,#1259bd)" }}
          >
            ← กลับไปคิวงาน
          </Link>
          <button
            onClick={() => window.print()}
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"
          >
            <Ico name="print" />พิมพ์ Checklist
          </button>
        </div>
      </div>

      {waitingDoctor && (
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-200 bg-violet-50 px-4 py-2 text-sm text-violet-800">
          <span>
            ขั้นของเจ้าหน้าที่: เช็ค e-doc ให้ครบ + e-sign → จากนั้น<b>ส่งแพทย์ตรวจทานผลและอนุมัติ</b>ที่หน้ารีวิว
          </span>
          <Link
            href={`/review/${t.id}`}
            className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
          >
            <Ico name="stethoscope" />ส่งแพทย์รีวิวผล →
          </Link>
        </div>
      )}

      <div className="print-sheet rounded-xl border border-gray-300 bg-white p-8">
        <header className="border-b-2 border-gray-800 pb-3">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="text-xl font-bold text-teal-800">ราชเวช</div>
              <div className="text-xs text-gray-500">
                เอกสารตรวจสอบรายการตรวจ (Checklist e-doc)
              </div>
            </div>
            <div className="text-right text-xs text-gray-600">
              <div>
                วันที่ตรวจ: <b>{t.date}</b>
              </div>
              <div>
                TXN: <b className="font-mono">#{String(t.txn).padStart(3, "0")}</b> · {t.hn}
              </div>
            </div>
          </div>
        </header>

        <section className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-3">
          <Field k="HN" v={t.hn} />
          <Field k="ชื่อ-สกุล" v={c.name} />
          <Field k="เพศ / อายุ" v={`${c.gender} / ${c.age} ปี`} />
          <Field k="Package" v={pkg.short} />
          <Field
            k="ประเภท"
            v={t.companyId ? `บริษัท — ${companyOf(t.companyId)?.name}` : "รายบุคคล"}
          />
        </section>

        <table className="mt-5 w-full border border-gray-300 text-sm">
          <thead>
            <tr className="bg-gray-100 text-left text-xs">
              <th className="w-12 border border-gray-300 px-2 py-1.5">เช็ค</th>
              <th className="border border-gray-300 px-2 py-1.5">กลุ่มการตรวจ</th>
              <th className="border border-gray-300 px-2 py-1.5">รายการ</th>
              <th className="w-28 border border-gray-300 px-2 py-1.5">หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g}>
                <td className="border border-gray-300 px-2 py-1.5 text-center">
                  <input
                    type="checkbox"
                    checked={!!t.checks?.[g]}
                    onChange={() => toggleCheck(t.id, g)}
                    className="h-4 w-4 accent-teal-700"
                    aria-label={`เช็ค ${g}`}
                  />
                </td>
                <td className="border border-gray-300 px-2 py-1.5 font-medium">{g}</td>
                <td className="border border-gray-300 px-2 py-1.5 text-xs text-gray-600">
                  {t.results.filter((r) => r.group === g).map((r) => r.item).join(", ")}
                </td>
                <td className="border border-gray-300 px-2 py-1.5"></td>
              </tr>
            ))}
            {pkg.hasEkg && (
              <tr className="bg-amber-50">
                <td className="border border-gray-300 px-2 py-1.5 text-center">
                  <input
                    type="checkbox"
                    checked={!!t.checks?.["EKG"]}
                    onChange={() => toggleCheck(t.id, "EKG")}
                    className="h-4 w-4 accent-teal-700"
                    aria-label="เช็ค EKG"
                  />
                </td>
                <td className="border border-gray-300 px-2 py-1.5 font-medium">EKG</td>
                <td className="border border-gray-300 px-2 py-1.5 text-xs text-gray-600">
                  แนบไฟล์ภาพ EKG เข้ารายงาน (ไฟล์ภาพจากเครื่องตรวจ)
                  <div className="mt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="no-print rounded border border-teal-600 px-2 py-1 text-teal-700 hover:bg-teal-50"
                    >
                      <Ico name="clip" />แนบไฟล์ภาพ
                    </button>
                    {t.ekgImage && (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={t.ekgImage}
                          alt="ภาพ EKG"
                          className="h-10 rounded border border-gray-300 object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            saveEkg(t.id, null);
                            setEkgErr("");
                          }}
                          className="no-print text-red-600 hover:underline"
                        >
                          ลบ
                        </button>
                      </>
                    )}
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/gif,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) onEkgFile(f);
                    }}
                  />
                  {ekgErr && <div className="no-print mt-1 text-red-600">{ekgErr}</div>}
                </td>
                <td className="border border-gray-300 px-2 py-1.5"></td>
              </tr>
            )}
          </tbody>
        </table>

        {/* สรุปสถานะเช็ค */}
        <div className="mt-3 text-xs text-gray-500">
          เช็คแล้ว {st.checked}/{rows.length} รายการ
          {!allChecked && (
            <span className="no-print ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-amber-700">
              ยังไม่ครบ — เช็คให้ครบก่อนเซ็นอนุมัติ
            </span>
          )}
        </div>

        {/* e-sign เจ้าหน้าที่ — แพทย์เซ็นที่หน้ารีวิวผล (/review) */}
        <div className="mt-8">
          <SignPad
            label="e-sign เจ้าหน้าที่ตรวจสอบ"
            saved={t.signStaff}
            onSave={(url) => saveSign(t.id, "staff", url)}
          />
          {t.signDoctor && (
            <div className="mt-3 text-xs text-emerald-700">
              ✓ แพทย์อนุมัติแล้ว: {t.doctor} — ดูรายละเอียดที่หน้ารีวิวผล
            </div>
          )}
        </div>

        {/* ส่งให้แพทย์ — ขั้นสุดท้ายของเจ้าหน้าที่ */}
        {st.atChecklist && (
          <div className="no-print mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3">
            <div className="text-xs text-teal-900">
              {st.ready ? (
                <b>พร้อมส่งให้แพทย์ตรวจทาน</b>
              ) : (
                <>
                  ยังส่งให้แพทย์ไม่ได้ — ยังขาด: <b>{st.missing.join(", ")}</b>
                </>
              )}
            </div>
            <button
              onClick={() => {
                if (sendToDoctor(t.id)) router.push("/process?tab=checklist");
              }}
              disabled={!st.ready}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-gray-300"
            >
              ส่งให้แพทย์ →
            </button>
          </div>
        )}


        <footer className="mt-6 text-[10px] text-gray-400">
          พิมพ์จากระบบรายงานผลตรวจสุขภาพ (prototype) · ref: {t.id} · checkbox และ e-sign บันทึกในระบบ
        </footer>
      </div>
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <span className="text-gray-500">{k}:</span>
      <span className="font-medium">{v}</span>
    </div>
  );
}
