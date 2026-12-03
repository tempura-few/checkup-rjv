import Link from "next/link";

const sections = [
  { href: "/master", label: "ข้อมูลทั่วไป" },
  { href: "/items", label: "คลังรายการตรวจ" },
  { href: "/templates", label: "หัวข้อผลสรุป" },
  { href: "/preo-map", label: "จับคู่ชุดตรวจ" },
] as const;

export default function MasterDataNav({ current }: { current: (typeof sections)[number]["href"] }) {
  return (
    <nav aria-label="Master Data" className="mb-5 flex flex-wrap gap-x-4 gap-y-1 border-b border-slate-200">
      {sections.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? "page" : undefined}
          className={`border-b-2 px-1 pb-2.5 pt-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${
            href === current
              ? "border-[#1259bd] font-bold text-[#0e4a9a]"
              : "border-transparent font-medium text-slate-600 hover:border-slate-300 hover:text-[#0e4a9a]"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
