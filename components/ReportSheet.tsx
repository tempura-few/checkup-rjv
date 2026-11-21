import { Fragment } from "react";
import {
  customerOf,
  packageOf,
  companyOf,
  summarize,
  type Transaction,
} from "@/lib/data";
import { FlagTag } from "./StepBadge";

export default function ReportSheet({ t, draft }: { t: Transaction; draft?: boolean }) {
  const c = customerOf(t.hn);
  const pkg = packageOf(t.packageId);
  const groups = [...new Set(t.results.map((r) => r.group))];
  const abn = t.results.filter((r) => r.flag !== "normal");

  return (
    <div className="print-sheet relative rounded-xl border border-gray-300 bg-white p-8 shadow-sm">
      {draft && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rotate-[-24deg] text-7xl font-black tracking-widest text-red-100">
            DRAFT
          </span>
        </div>
      )}

      <header className="flex items-baseline justify-between border-b-2 border-teal-700 pb-3">
        <div>
          <div className="text-2xl font-bold text-teal-800">ราชเวช</div>
          <div className="text-sm font-medium text-gray-700">
            รายงานผลการตรวจสุขภาพ (Health Checkup Report)
          </div>
        </div>
        <div className="text-right text-xs text-gray-600">
          <div>
            เลขที่รายงาน: <b className="font-mono">{t.id}</b>
          </div>
          <div>
            วันที่ตรวจ: <b>{t.date}</b> · TXN{" "}
            <b className="font-mono">#{String(t.txn).padStart(3, "0")}</b>
          </div>
        </div>
      </header>

      <section className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm md:grid-cols-4">
        <Info k="HN" v={t.hn} mono />
        <Info k="ชื่อ-สกุล" v={c.name} />
        <Info k="เพศ / อายุ" v={`${c.gender} / ${c.age} ปี`} />
        <Info k="Package" v={pkg.short} />
        <Info
          k="ประเภทลูกค้า"
          v={t.companyId ? `บริษัท: ${companyOf(t.companyId)?.name}` : "รายบุคคล"}
          wide
        />
        {c.organizeId && <Info k="organize id" v={c.organizeId} mono />}
      </section>

      {/* ตารางผลตรวจ แยกตามกลุ่ม */}
      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold text-gray-800">ผลการตรวจทางห้องปฏิบัติการ</h2>
        <table className="w-full border border-gray-300 text-sm">
          <thead>
            <tr className="bg-gray-100 text-left text-xs">
              <th className="border border-gray-300 px-2 py-1.5">รายการตรวจ</th>
              <th className="w-32 border border-gray-300 px-2 py-1.5">ผลที่ได้</th>
              <th className="w-20 border border-gray-300 px-2 py-1.5">หน่วย</th>
              <th className="w-36 border border-gray-300 px-2 py-1.5">ค่าอ้างอิง</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g}>
                <tr className="bg-teal-50/60">
                  <td colSpan={4} className="border border-gray-300 px-2 py-1 text-xs font-bold text-teal-800">
                    {g}
                  </td>
                </tr>
                {t.results
                  .filter((r) => r.group === g)
                  .map((r) => (
                    <tr
                      key={r.item}
                      className={
                        r.flag === "abnormal"
                          ? "bg-red-50/70"
                          : r.flag === "borderline"
                            ? "bg-amber-50/70"
                            : ""
                      }
                    >
                      <td className="border border-gray-300 px-2 py-1">
                        {r.item}
                        <FlagTag flag={r.flag} />
                      </td>
                      <td
                        className={`border border-gray-300 px-2 py-1 font-mono ${
                          r.flag === "abnormal"
                            ? "font-bold text-red-600"
                            : r.flag === "borderline"
                              ? "font-semibold text-amber-600"
                              : ""
                        }`}
                      >
                        {r.value}
                      </td>
                      <td className="border border-gray-300 px-2 py-1 text-xs text-gray-500">
                        {r.unit}
                      </td>
                      <td className="border border-gray-300 px-2 py-1 text-xs text-gray-600">
                        {r.ref}
                      </td>
                    </tr>
                  ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>

      {/* EKG — ไฟล์ภาพจริงที่เจ้าหน้าที่แนบจากเครื่องตรวจ */}
      {pkg.hasEkg && (
        <section className={t.ekgImage ? "mt-5 ekg-page" : "mt-5"}>
          <h2 className="mb-2 text-sm font-bold text-gray-800">
            คลื่นไฟฟ้าหัวใจ (EKG){" "}
            <span className="ml-1 text-xs font-normal text-gray-400">
              — แนบไฟล์ภาพจากเครื่องตรวจ
            </span>
          </h2>
          {t.ekgImage ? (
            <div className="ekg-box rounded border border-gray-300 bg-gray-50 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.ekgImage} alt="คลื่นไฟฟ้าหัวใจ (EKG)" className="ekg-img w-full" />
            </div>
          ) : (
            <div className="rounded border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-xs text-gray-400">
              ยังไม่แนบไฟล์ภาพ EKG
            </div>
          )}
        </section>
      )}

      {/* สรุปผล */}
      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold text-gray-800">สรุปผลและข้อแนะนำ (Summary)</h2>
        <div className="rounded-lg border border-gray-300 bg-gray-50 p-3 text-sm">
          <ul className="list-inside list-disc space-y-1 text-gray-700">
            {summarize(t.results).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          {t.review?.note && (
            <div className="mt-2 rounded border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-900">
              <span className="font-semibold">ความเห็นแพทย์: </span>
              {t.review.note}
            </div>
          )}
          <div className="mt-2 text-xs">
            {abn.length === 0 ? (
              <span className="font-semibold text-emerald-700">
                สรุปรวม: อยู่ในเกณฑ์ปกติทั้งหมด
              </span>
            ) : (
              <span className="font-semibold text-red-600">
                สรุปรวม: พบรายการผิดปกติ {abn.length} รายการ — ควรพบแพทย์เพื่อปรึกษา
              </span>
            )}
          </div>
        </div>
      </section>

      {/* e-sign แพทย์ */}
      <section className="mt-8 flex justify-end">
        <div className="w-72 text-center text-sm">
          <div className="text-gray-600">ลงชื่อแพทย์ผู้ให้การตรวจและแปลผล (e-sign)</div>
          {t.signDoctor ? (
            <div className="mt-2 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.signDoctor} alt="ลายเซ็นแพทย์" className="h-20 object-contain" />
            </div>
          ) : (
            <div className="mt-12 border-t border-gray-400 pt-1 text-gray-300">
              (รอลายเซ็นแพทย์)
            </div>
          )}
          {t.doctor && (
            <div className="border-t border-gray-700 pt-1 text-xs text-gray-700">
              {t.doctor} · ผู้อนุมัติรายงาน
            </div>
          )}
        </div>
      </section>

      <footer className="mt-6 border-t border-gray-200 pt-2 text-[10px] leading-4 text-gray-400">
        เอกสารนี้ออกโดยระบบรายงานผลตรวจสุขภาพ ราชเวช (prototype) · ฉบับ PDF ที่บันทึกจากหน้านี้
        เป็นไฟล์อ่านอย่างเดียว แก้ไขเนื้อหาไม่ได้ (non-editable) · ผลอ้างอิงจาก MIS (mock) วันที่ {t.date}
      </footer>
    </div>
  );
}

function Info({ k, v, mono, wide }: { k: string; v: string; mono?: boolean; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <div className="text-[10px] uppercase tracking-wide text-gray-400">{k}</div>
      <div className={`${mono ? "font-mono text-xs" : ""} font-medium text-gray-800`}>{v}</div>
    </div>
  );
}
