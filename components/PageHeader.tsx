import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icons";

const TONES = {
  blue: "linear-gradient(135deg,#2a7fe8,#1259bd)",
  cyan: "linear-gradient(135deg,#19b5d6,#1f6fd6)",
  mint: "linear-gradient(135deg,#22c08a,#0f9d78)",
  violet: "linear-gradient(135deg,#7c6cf0,#4b3fc4)",
  amber: "linear-gradient(135deg,#f5a524,#e07b00)",
};

/** หัวหน้าแบบเดียวกันทุกหน้า: ไอคอนสีสด + ชื่อหน้า + คำอธิบาย + ปุ่มทางขวา */
export default function PageHeader({
  icon,
  tone = "blue",
  title,
  subtitle,
  actions,
}: {
  icon: IconName;
  tone?: keyof typeof TONES;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[#e5e7eb] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex min-w-0 items-center gap-4">
        <span
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-md shadow-blue-900/15"
          style={{ background: TONES[tone] }}
        >
          <Icon name={icon} size={24} />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold leading-tight text-[#0e4a9a] sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
