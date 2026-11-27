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

      <table className="w-full text-sm">
        <tbody>
          {PE_SYSTEMS.map((s) => {
            const f = value.systems[s];
            const abnormal = f && !f.normal;
            return (
              <tr key={s} className={`border-t border-gray-100 ${abnormal ? "bg-red-50/50" : ""}`}>
                <td className="w-56 px-2 py-1.5 align-top">{s}</td>
                <td className="w-48 px-2 py-1.5 align-top">
                  <div className="flex gap-1">
                    {([true, false] as const).map((normal) => {
                      const on = f?.normal === normal;
                      return (
                        <button
                          key={String(normal)}
                          type="button"
                          disabled={disabled}
                          aria-pressed={on}
                          aria-label={`${s} ${normal ? "ปกติ" : "ผิดปกติ"}`}
                          onClick={() => set(s, { normal })}
                          className={`rounded border px-2.5 py-1 text-xs font-medium disabled:opacity-70 ${
                            on
                              ? normal
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-red-600 bg-red-600 text-white"
                              : "border-gray-300 text-gray-500 hover:bg-gray-50"
                          }`}
                        >
                          {normal ? "ปกติ" : "ผิดปกติ"}
                        </button>
                      );
                    })}
                  </div>
                </td>
                <td className="px-2 py-1.5">
                  {abnormal && (
                    <input
                      value={f.note}
                      disabled={disabled}
                      onChange={(e) => set(s, { note: e.target.value })}
                      placeholder="ระบุสิ่งที่พบ (จำเป็น)"
                      aria-label={`${s} สิ่งที่พบ`}
                      className={`w-full rounded border px-2 py-1 text-sm disabled:bg-gray-50 ${
                        f.note.trim() ? "border-gray-300" : "border-red-300"
                      }`}
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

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
