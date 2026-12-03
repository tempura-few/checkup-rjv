"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/actions/auth-actions";
import { DOCTOR_SESSION_KEY, MIS_VERSION } from "@/lib/data";
import type { SessionUser } from "@/lib/auth";
import { Icon, type IconName } from "@/components/Icons";
import { useClaims } from "@/lib/claims";

// staffOnly = ซ่อนสำหรับแพทย์ · doctorOnly = แสดงเฉพาะแพทย์
const LINKS: { href: string; label: string; icon: IconName; staffOnly?: boolean; doctorOnly?: boolean }[] = [
  { href: "/pick", label: "คิวเคสรอตรวจ", icon: "stethoscope", doctorOnly: true },
  { href: "/mywork", label: "เคสที่รับผิดชอบ", icon: "check", doctorOnly: true },
  { href: "/", label: "Dashboard", icon: "dashboard", staffOnly: true },
  { href: "/insights", label: "สถิติ & ข้อมูลเชิงลึก", icon: "chart", staffOnly: true },
  { href: "/master", label: "Master Data", icon: "database", staffOnly: true },
  { href: "/items", label: "คลังรายการตรวจ", icon: "clip", staffOnly: true },
  { href: "/mapping", label: "ตั้งค่า Mapping MIS", icon: "plug", staffOnly: true },
  { href: "/process", label: "Process / คิวงาน", icon: "process", staffOnly: true },
  { href: "/report", label: "รายงานรายบุคคล", icon: "report" },
  { href: "/company", label: "รายงานบริษัท (Excel)", icon: "building", staffOnly: true },
];

const ROLE_LABEL: Record<SessionUser["role"], string> = {
  ADMIN: "ผู้ดูแล",
  STAFF: "เจ้าหน้าที่",
  DOCTOR: "แพทย์",
};

export default function Nav({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const sectionPath = pathname === "/templates" || pathname === "/preo-map" ? "/master" : pathname;
  const [open, setOpen] = useState(false);
  const isDoctor = user.role === "DOCTOR";
  const { claims, now } = useClaims();
  const pending = isDoctor ? Object.entries(claims).filter(([, c]) => c.doctor === user.name && now - c.beat < 15 * 60 * 1000) : [];
  const links = LINKS.filter((l) => (isDoctor ? !l.staffOnly : !l.doctorOnly));

  const content = (
    <>
      {/* ชื่อระบบ */}
      <div className="flex items-center gap-3 px-5 pb-4 pt-6">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-teal-700 shadow-md">
          <Icon name="pulse" size={24} />
        </span>
        <div className="min-w-0">
          <div className="text-lg font-bold leading-tight">ราชเวช</div>
          <div className="text-[11px] leading-tight text-white/80">ระบบรายงานผลตรวจสุขภาพ</div>
        </div>
      </div>

      {/* เมนู */}
      <nav className="flex-1 overflow-y-auto px-3 py-2">
        {links.map((l) => {
          const active = l.href === "/" ? sectionPath === "/" : sectionPath.startsWith(l.href);
          return (
            <Link
              key={l.href}
              onClick={() => setOpen(false)}
              href={l.href}
              aria-current={active ? l.href === pathname ? "page" : "location" : undefined}
              className={`group mb-1.5 flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm transition ${
                active ? "bg-white font-semibold text-[#0e4a9a] shadow-sm" : "font-medium text-white/90 border border-white/10 hover:bg-white/15"
              }`}
            >
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition ${
                  active ? "bg-[#0e4a9a] text-white" : "bg-white/15 text-white group-hover:bg-white/20"
                }`}
              >
                <Icon name={l.icon} size={19} />
              </span>
              <span className="leading-tight">{l.label}</span>
              {l.href === "/mywork" && pending.length > 0 && (
                <span className="ml-auto flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#1259bd] shadow" title="มีเคสที่ยังตรวจและอนุมัติไม่เสร็จ">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f0616d]" />ค้าง {pending.length}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* ผู้ใช้ + ออกจากระบบ */}
      <div className="m-3 rounded-2xl bg-white/15 p-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-sm font-bold text-teal-700">
            {user.name.replace(/^(นพ\.|พญ\.|นาย|นาง|นางสาว)\s*/, "").charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold" title={user.name}>
              {user.name}
            </div>
            <div className="text-[11px] text-white/85">{ROLE_LABEL[user.role]}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem(DOCTOR_SESSION_KEY);
            logoutAction();
          }}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-white"
        >
          <Icon name="logout" size={16} />
          ออกจากระบบ
        </button>
      </div>
      <div className="px-5 pb-4 text-center font-mono text-[10px] text-white/70">{MIS_VERSION}</div>
    </>
  );

  return (
    <>
      {/* มือถือ/แท็บเล็ตเล็ก: แถบบน + ลิ้นชักเมนู */}
      <header className="no-print sticky top-0 z-40 flex items-center gap-3 px-4 py-2.5 text-white shadow-md lg:hidden"
        style={{ background: "linear-gradient(180deg,#1d6fd8 0%,#1259bd 50%,#0d4296 100%)" }}>
        <button
          type="button"
          aria-label="เปิดเมนู"
          onClick={() => setOpen(true)}
          className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 text-white active:bg-white/25"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-teal-700">
          <Icon name="pulse" size={20} />
        </span>
        <span className="text-base font-bold">ราชเวช</span>
        <span className="ml-auto max-w-[40%] truncate text-xs text-white/90">{user.name}</span>
      </header>
      {open && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-hidden rounded-r-[28px] text-white shadow-2xl"
            style={{ background: "linear-gradient(180deg,#1d6fd8 0%,#1259bd 50%,#0d4296 100%)" }}
          >
            <button
              type="button"
              aria-label="ปิดเมนู"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white"
            >
              ✕
            </button>
{content}
          </aside>
        </div>
      )}

      {/* จอใหญ่: แถบข้างลอย */}
      <aside
        className="no-print sticky top-4 hidden h-[calc(100vh-2rem)] w-64 shrink-0 flex-col overflow-hidden rounded-[28px] text-white shadow-xl shadow-slate-900/20 lg:flex"
        style={{ background: "linear-gradient(180deg,#1d6fd8 0%,#1259bd 50%,#0d4296 100%)" }}
      >
{content}
      </aside>
    </>
  );
}
