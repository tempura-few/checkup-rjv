"use client";

import { PE_SYSTEMS, allNormalPe, peMissing, type PhysicalExam } from "@/lib/pe";

// ฟอร์มตรวจร่างกายโดยแพทย์ — ปกติทั้งหมด / ติ๊กข้อผิดปกติพร้อมระบุสิ่งที่พบ / การวินิจฉัย
export default function PhysicalExamForm({
  value,
  onChange,
  disabled,
}: {
  value: PhysicalExam;
  onChange: (pe: PhysicalExam) => void;
  disabled?: boolean;
}) {
  const missing = peMissing(value);
  const set = (system: string, patch: Partial<{ normal: boolean; note: string }>) =>
    onChange({
      ...value,
      systems: {
        ...value.systems,
        [system]: { ...(value.systems[system] ?? { normal: true, note: "" }), ...patch },
      },
    });

  return (
    <section className="mt-4 rounded-xl border border-gray-200 bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-700">
          การตรวจร่างกายโดยแพทย์ <span className="font-normal text-gray-400">(พิมพ์ลงรายงาน)</span>
        </h2>
        {!disabled && (
          <button
            type="button"
            onClick={() => onChange(allNormalPe(value))}
            className="rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            ✓ ปกติทั้งหมด
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#d6e3f5]">
        <div className="hidden grid-cols-[minmax(0,1.6fr)_172px_minmax(0,2.4fr)] gap-3 border-b border-[#e5edf8] bg-[#f8fafe] px-4 py-1.5 text-[11px] font-bold text-gray-500 lg:grid">
          <div>ระบบที่ตรวจ</div>
          <div>สถานะ</div>
          <div>หมายเหตุสั้นๆ ของแพทย์</div>
        </div>
        {PE_SYSTEMS.map((s) => {
          const f = value.systems[s];
          const abnormal = f && !f.normal;
          return (
            <div
              key={s}
              className={`grid items-center gap-x-3 gap-y-2 border-t border-gray-100 px-4 py-2.5 first:border-t-0 lg:grid-cols-[minmax(0,1.6fr)_172px_minmax(0,2.4fr)] ${abnormal ? "border-l-4 border-l-red-500 bg-red-50" : "border-l-4 border-l-transparent"}`}
            >
              <div className="font-bold text-gray-900">{s}</div>
              <div className="inline-flex w-fit overflow-hidden rounded-xl border border-gray-300" role="group" aria-label={s}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={f?.normal === true}
                  onClick={() => set(s, { normal: true })}
                  className={`px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${f?.normal === true ? "bg-[#14a874] text-white" : "bg-white text-gray-500 hover:bg-[#effaf4]"}`}
                >
                  ปกติ
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={f?.normal === false}
                  onClick={() => set(s, { normal: false })}
                  className={`border-l border-gray-300 px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${f?.normal === false ? "bg-[#e5484d] text-white" : "bg-white text-gray-500 hover:bg-[#fff1f2]"}`}
                >
                  ไม่ปกติ
                </button>
              </div>
              <input
                value={f?.note ?? ""}
                disabled={disabled}
                onChange={(e) => set(s, { note: e.target.value })}
                placeholder={abnormal ? "ระบุสิ่งที่พบ (จำเป็น) เช่น สายตาสั้น" : "หมายเหตุ (ถ้ามี)"}
                aria-label={`${s} หมายเหตุ`}
                className={`w-full rounded-lg border bg-white px-2.5 py-1.5 text-sm disabled:bg-gray-50 ${abnormal && !f.note.trim() ? "border-[#f0616d]" : "border-gray-300"}`}
              />
            </div>
          );
        })}
      </div>

      <label className="mt-4 block text-xs font-semibold text-gray-700">
        การวินิจฉัย
        <textarea
          value={value.diagnosis}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, diagnosis: e.target.value })}
          rows={2}
          placeholder="เช่น Dyslipidemia, Fatty liver (ถ้าไม่มีเว้นว่างได้)"
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal focus:border-violet-500 focus:outline-none disabled:bg-gray-50"
        />
      </label>

      {!disabled && missing.length > 0 && (
        <div className="mt-1 text-[11px] text-amber-700">
          ยังไม่ได้บันทึก / ยังไม่ระบุสิ่งที่พบ: {missing.join(", ")}
        </div>
      )}
    </section>
  );
}
