"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/actions/auth-actions";
import { DOCTOR_SESSION_KEY, MIS_VERSION } from "@/lib/data";
import type { SessionUser } from "@/lib/auth";

// staffOnly = ซ่อนสำหรับแพทย์ · doctorOnly = แสดงเฉพาะแพทย์
const LINKS: { href: string; label: string; icon: string; staffOnly?: boolean; doctorOnly?: boolean }[] = [
  { href: "/mywork", label: "งานของฉัน", icon: "🩺", doctorOnly: true },
  { href: "/", label: "Dashboard", icon: "📊", staffOnly: true },
  { href: "/master", label: "Master Data", icon: "🗂", staffOnly: true },
  { href: "/mapping", label: "ตั้งค่า Mapping MIS", icon: "🔌", staffOnly: true },
  { href: "/process", label: "Process / คิวงาน", icon: "🔄" },
  { href: "/report", label: "รายงานรายบุคคล", icon: "📄" },
  { href: "/company", label: "รายงานบริษัท (Excel)", icon: "🏢", staffOnly: true },
];

const ROLE_LABEL: Record<SessionUser["role"], string> = {
  ADMIN: "ผู้ดูแล",
  STAFF: "เจ้าหน้าที่",
  DOCTOR: "แพทย์",
};

export default function Nav({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const isDoctor = user.role === "DOCTOR";
  const links = LINKS.filter((l) => (isDoctor ? !l.staffOnly : !l.doctorOnly));

  return (
    <aside className="no-print flex w-60 shrink-0 flex-col border-r border-gray-200 bg-white">
      <div className="border-b border-gray-100 px-5 py-5">
        <div className="text-lg font-bold text-teal-700">ราชเวช</div>
        <div className="text-xs text-gray-500">ระบบรายงานผลตรวจสุขภาพ</div>
        <div className="mt-2 inline-block rounded bg-gray-100 px-2 py-0.5 text-[10px] font-mono text-gray-500">
          {MIS_VERSION}
        </div>
      </div>
      <nav className="p-3">
        {links.map((l) => {
          const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`mb-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                active
                  ? "bg-teal-50 font-semibold text-teal-800"
                  : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              <span aria-hidden>{l.icon}</span>
              {l.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto border-t border-gray-100 px-5 py-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-semibold text-violet-700" title={user.name}>
            🩺 {user.name}
            <span className="ml-1 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-normal text-violet-600">
              {ROLE_LABEL[user.role]}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem(DOCTOR_SESSION_KEY);
              logoutAction();
            }}
            className="shrink-0 text-gray-400 hover:underline"
          >
            ออก
          </button>
        </div>
      </div>
      <div className="px-5 pb-5 text-[10px] leading-4 text-gray-400">
        Prototype ยกเครื่องขึ้น DB จริง
        <br />
        (Auth + RBAC + audit)
      </div>
    </aside>
  );
}
