"use client";

import { Suspense, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCheckup } from "@/lib/store";
import { customerOf, getAllCompanies, getAllPackages, companyOf, packageOf, type LabResult } from "@/lib/data";
import { AGE_BANDS, ageBandOf, downloadCsv, riskCategoryOf } from "@/lib/insights";
import { Icon } from "@/components/Icons";
import StepBadge from "@/components/StepBadge";

type Row = {
  id: string;
  date: string;
  txn: number;
  hn: string;
  name: string;
  gender: string;
  age: number;
  band: string;
  companyKey: string; // "" = บุคคล
  companyName: string;
  packageName: string;
  step: Parameters<typeof StepBadge>[0]["step"];
  href: string;
  items: LabResult[]; // รายการที่ผิดปกติ (หรือรวมก้ำกึ่งตามตัวเลือก)
  cats: string[];
};

const PAGE_SIZE = 20;

export default function InsightsPage() {
  return (
    <Suspense fallback={<div className="text-gray-400">กำลังโหลด…</div>}>
      <Insights />
    </Suspense>
  );
}

function Insights() {
  const { txns, ready } = useCheckup();
  const sp = useSearchParams();
  const router = useRouter();
  const rawView = sp.get("view") ?? (sp.get("abn") === "1" ? "abn" : "overview");
  const view: "overview" | "people" | "abn" = rawView === "people" || rawView === "abn" ? rawView : "overview";
  const goView = (v: "overview" | "people" | "abn") => {
    router.push(v === "overview" ? "/insights" : `/insights?view=${v}`, { scroll: true });
  };
  const [filtersOpen, setFiltersOpen] = useState(true);

  const [q, setQ] = useState(sp.get("q") ?? "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [company, setCompany] = useState("all"); // all | none | <id>
  const [gender, setGender] = useState("all");
  const [bands, setBands] = useState<string[]>([]);
  const [pkg, setPkg] = useState("all");
  const [withBorderline, setWithBorderline] = useState(false);
  const [onlyAbn, setOnlyAbn] = useState(rawView === "abn");
  const [itemF, setItemF] = useState<string | null>(null);
  const [catF, setCatF] = useState<string | null>(null);
  const [anon, setAnon] = useState(true);
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<null | "people" | "company" | "package" | "cats" | "items" | "ageRate">(null);

  const resetPage = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  // แปลงคิวทั้งหมดเป็นแถวข้อมูล (เฉพาะที่มีผลตรวจแล้ว)
  const allRows: Row[] = useMemo(
    () =>
      txns
        .filter((t) => t.results.length > 0)
        .map((t) => {
          const c = customerOf(t.hn);
          const age = c?.age ?? 0;
          const items = t.results.filter((r) => r.flag === "abnormal" || (withBorderline && r.flag === "borderline"));
          const cid = t.companyId ?? c?.companyId ?? "";
          return {
            id: t.id,
            date: t.date,
            txn: t.txn,
            hn: t.hn,
            name: c?.name ?? t.patientName ?? t.hn,
            gender: c?.gender ?? (t.sex === "หญิง" ? "หญิง" : "ชาย"),
            age,
            band: ageBandOf(age),
            companyKey: cid,
            companyName: cid ? (companyOf(cid)?.name ?? cid) : "บุคคลทั่วไป",
            packageName: packageOf(t.packageId).short,
            step: t.step,
            href: t.step === "checklist" ? `/review/${t.id}` : `/report/${t.id}`,
            items,
            cats: [...new Set(items.map((r) => riskCategoryOf(r.item, r.group)))],
          } as Row;
        }),
    [txns, withBorderline],
  );

  const pkgOf = (id: string) => txns.find((t) => t.id === id)?.packageId;

  // ตัวกรองพื้นฐาน (ใช้กับสถิติทั้งหมด)
  const base = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return allRows.filter((r) => {
      if (kw && !(r.name.toLowerCase().includes(kw) || r.hn.toLowerCase().includes(kw) || r.companyName.toLowerCase().includes(kw))) return false;
      if (from && r.date < from) return false;
      if (to && r.date > to) return false;
      if (company === "none" ? r.companyKey !== "" : company !== "all" && r.companyKey !== company) return false;
      if (gender !== "all" && r.gender !== gender) return false;
      if (bands.length && !bands.includes(r.band)) return false;
      if (pkg !== "all" && pkgOf(r.id) !== pkg) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allRows, q, from, to, company, gender, bands, pkg, txns]);

  const withAbn = base.filter((r) => r.items.length > 0);
  const totalItems = withAbn.reduce((n, r) => n + r.items.length, 0);

  const topItems = useMemo(() => {
    const m = new Map<string, { n: number; cat: string }>();
    for (const r of base)
      for (const it of r.items) {
        const cur = m.get(it.item) ?? { n: 0, cat: riskCategoryOf(it.item, it.group) };
        m.set(it.item, { n: cur.n + 1, cat: cur.cat });
      }
    return [...m.entries()].map(([item, v]) => ({ item, ...v })).sort((a, b) => b.n - a.n);
  }, [base]);

  const topCats = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of base) for (const c of r.cats) m.set(c, (m.get(c) ?? 0) + 1);
    return [...m.entries()].map(([cat, n]) => ({ cat, n })).sort((a, b) => b.n - a.n);
  }, [base]);

  const byCompany = useMemo(() => {
    const m = new Map<string, { name: string; total: number; abn: number }>();
    for (const r of base) {
      const cur = m.get(r.companyKey) ?? { name: r.companyName, total: 0, abn: 0 };
      cur.total++;
      if (r.items.length) cur.abn++;
      m.set(r.companyKey, cur);
    }
    return [...m.values()].sort((a, b) => b.total - a.total);
  }, [base]);

  // ตารางรายคน — ใช้ตัวกรองเพิ่ม (รายการ/กลุ่มความเสี่ยง/เฉพาะผู้ที่พบผิดปกติ)
  const list = useMemo(() => {
    return base
      .filter((r) => {
        if (onlyAbn && r.items.length === 0) return false;
        if (itemF && !r.items.some((i) => i.item === itemF)) return false;
        if (catF && !r.cats.includes(catF)) return false;
        return true;
      })
      .sort((a, b) => (a.date === b.date ? b.txn - a.txn : a.date < b.date ? 1 : -1));
  }, [base, onlyAbn, itemF, catF]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const shown = list.slice((Math.min(page, pages) - 1) * PAGE_SIZE, Math.min(page, pages) * PAGE_SIZE);
  const maxItem = Math.max(1, ...topItems.slice(0, 10).map((x) => x.n));
  const maxCat = Math.max(1, ...topCats.map((x) => x.n));
  const companies = getAllCompanies();
  const activeFilters =
    (q ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0) + (company !== "all" ? 1 : 0) + (gender !== "all" ? 1 : 0) + (bands.length ? 1 : 0) + (pkg !== "all" ? 1 : 0);

  const clearAll = () => {
    setQ("");
    setFrom("");
    setTo("");
    setCompany("all");
    setGender("all");
    setBands([]);
    setPkg("all");
    setItemF(null);
    setCatF(null);
    setOnlyAbn(false);
    setPage(1);
  };

  const exportPeople = () => {
    const head = [...(anon ? [] : ["HN", "ชื่อ-สกุล"]), "วันที่ตรวจ", "เพศ", "อายุ", "ช่วงอายุ", "บริษัท/เอเจนซี่", "แพ็กเกจ", "จำนวนรายการผิดปกติ", "รายการผิดปกติ", "กลุ่มความเสี่ยง"];
    const rows = list.map((r) => [
      ...(anon ? [] : [r.hn, r.name]),
      r.date,
      r.gender,
      r.age,
      r.band,
      r.companyName,
      r.packageName,
      r.items.length,
      r.items.map((i) => i.item).join("; "),
      r.cats.join("; "),
    ]);
    downloadCsv(`สถิติผลตรวจ-รายคน-${new Date().toISOString().slice(0, 10)}.csv`, [head, ...rows]);
  };

  const exportItems = () => {
    const head = [...(anon ? [] : ["HN", "ชื่อ-สกุล"]), "วันที่ตรวจ", "เพศ", "อายุ", "ช่วงอายุ", "บริษัท/เอเจนซี่", "กลุ่มความเสี่ยง", "กลุ่มตรวจ", "รายการ", "ค่าที่ได้", "หน่วย", "ค่าอ้างอิง", "ระดับ"];
    const rows: (string | number)[][] = [];
    for (const r of list)
      for (const i of r.items)
        rows.push([
          ...(anon ? [] : [r.hn, r.name]),
          r.date,
          r.gender,
          r.age,
          r.band,
          r.companyName,
          riskCategoryOf(i.item, i.group),
          i.group,
          i.item,
          i.value,
          i.unit,
          i.ref,
          i.flag === "abnormal" ? "ผิดปกติ" : "ก้ำกึ่ง",
        ]);
    downloadCsv(`สถิติผลตรวจ-รายการผิดปกติ-${new Date().toISOString().slice(0, 10)}.csv`, [head, ...rows]);
  };

  if (!ready) return <div className="text-gray-400">กำลังโหลด…</div>;

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs font-medium transition ${
      active ? "border-[#1f6fd6] bg-[#e3ebf5] text-[#1259bd]" : "border-gray-200 bg-white text-gray-600 hover:border-[#6f93c2]"
    }`;

  const companyLabel = company === "all" ? "" : company === "none" ? "บุคคลทั่วไป" : (companies.find((c) => c.id === company)?.name ?? company);
  const activeChips: { label: string; clear: () => void }[] = [
    ...(q ? [{ label: `ค้นหา: ${q}`, clear: () => setQ("") }] : []),
    ...(companyLabel ? [{ label: companyLabel, clear: () => setCompany("all") }] : []),
    ...(pkg !== "all" ? [{ label: `แพ็กเกจ ${getAllPackages().find((p) => p.id === pkg)?.short ?? pkg}`, clear: () => setPkg("all") }] : []),
    ...(gender !== "all" ? [{ label: `เพศ${gender}`, clear: () => setGender("all") }] : []),
    ...bands.map((k) => ({ label: AGE_BANDS.find((b) => b.key === k)?.label ?? k, clear: () => setBands((c) => c.filter((x) => x !== k)) })),
    ...(from || to ? [{ label: `วันที่ ${from || "…"} – ${to || "…"}`, clear: () => { setFrom(""); setTo(""); } }] : []),
  ];

  // ---------- ข้อมูลสำหรับกราฟ ----------
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
  const male = base.filter((r) => r.gender === "ชาย").length;
  const female = base.filter((r) => r.gender === "หญิง").length;
  const ageCounts = AGE_BANDS.map((b) => ({ key: b.key, label: b.label, n: base.filter((r) => r.band === b.key).length, abn: base.filter((r) => r.band === b.key && r.items.length).length }));
  const segMap = new Map<string, number>();
  for (const r of base) segMap.set(`${r.gender}|${r.band}`, (segMap.get(`${r.gender}|${r.band}`) ?? 0) + 1);
  const topSeg = [...segMap.entries()].sort((a, b) => b[1] - a[1])[0];
  const topSegLabel = topSeg ? `${topSeg[0].split("|")[0]} ${AGE_BANDS.find((b) => b.key === topSeg[0].split("|")[1])?.label ?? ""}` : "–";
  const pkgCounts = (() => {
    const m = new Map<string, number>();
    for (const r of base) m.set(r.packageName, (m.get(r.packageName) ?? 0) + 1);
    return [...m.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  })();
  const compSlices = topN(byCompany.map((c) => ({ label: c.name.replace(/^บริษัท\s*/, "").replace(/\s*จำกัด$/, ""), value: c.total })), 4);
  const pkgSlices = topN(pkgCounts.map((p) => ({ label: p.name, value: p.n })), 4);
  const catSlices = topN(topCats.map((c) => ({ label: c.cat, value: c.n })), 6);
  const topItems5 = topItems.slice(0, 5);

  const goList = (opts: { cat?: string; item?: string }) => {
    setCatF(opts.cat ?? null);
    setItemF(opts.item ?? null);
    setOnlyAbn(true);
    setPage(1);
    setDetail(null);
    setTimeout(() => document.getElementById("people-list")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  const Label = ({ children }: { children: ReactNode }) => (
    <div className="mb-1.5 mt-4 text-[11px] font-bold uppercase tracking-wide text-gray-400 first:mt-0">{children}</div>
  );
  const tile = "rounded-[24px] border border-white/70 bg-white p-5 shadow-sm";
  const cardBtn = `${tile} text-left transition hover:-translate-y-0.5 hover:shadow-md`;
  const More = () => <span className="rounded-full bg-[#edf2f8] px-2.5 py-0.5 text-[11px] font-semibold text-[#1259bd]">ดูรายละเอียด →</span>;

  // ---------- เนื้อหา modal รายละเอียด ----------
  const detailBody = () => {
    switch (detail) {
      case "people":
        return (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-2">ช่วงอายุ</th>
                  <th className="px-3 py-2">ชาย</th>
                  <th className="px-3 py-2">หญิง</th>
                  <th className="px-3 py-2">รวม</th>
                  <th className="px-3 py-2">สัดส่วน</th>
                  <th className="px-3 py-2">พบผิดปกติ</th>
                </tr>
              </thead>
              <tbody>
                {AGE_BANDS.map((b) => {
                  const m = base.filter((r) => r.band === b.key && r.gender === "ชาย").length;
                  const f = base.filter((r) => r.band === b.key && r.gender === "หญิง").length;
                  const ab = ageCounts.find((x) => x.key === b.key)!;
                  return (
                    <tr key={b.key} className="border-t border-gray-50">
                      <td className="px-4 py-2 text-xs font-medium">{b.label}</td>
                      <td className="px-3 py-2">{m}</td>
                      <td className="px-3 py-2">{f}</td>
                      <td className="px-3 py-2 font-semibold">{m + f}</td>
                      <td className="px-3 py-2 text-xs text-gray-500">{pct(m + f, base.length)}%</td>
                      <td className="px-3 py-2 text-xs">
                        <b className="text-red-600">{ab.abn}</b> ({pct(ab.abn, ab.n)}%)
                      </td>
                    </tr>
                  );
                })}
                <tr className="border-t-2 border-gray-100 bg-gray-50 font-semibold">
                  <td className="px-4 py-2 text-xs">รวม</td>
                  <td className="px-3 py-2">{male}</td>
                  <td className="px-3 py-2">{female}</td>
                  <td className="px-3 py-2">{base.length}</td>
                  <td className="px-3 py-2 text-xs">100%</td>
                  <td className="px-3 py-2 text-xs">{withAbn.length}</td>
                </tr>
              </tbody>
            </table>
          </div>
        );
      case "company":
        return (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-2">บริษัท / เอเจนซี่</th>
                  <th className="px-3 py-2">ราย</th>
                  <th className="px-3 py-2">สัดส่วน</th>
                  <th className="px-3 py-2">ชาย/หญิง</th>
                  <th className="px-3 py-2">พบผิดปกติ</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {byCompany.map((c) => {
                  const id = companies.find((x) => x.name === c.name)?.id ?? "none";
                  const rs = base.filter((r) => r.companyName === c.name);
                  return (
                    <tr key={c.name} className="border-t border-gray-50">
                      <td className="px-4 py-2 text-xs font-medium">{c.name}</td>
                      <td className="px-3 py-2">{c.total}</td>
                      <td className="px-3 py-2 text-xs text-gray-500">{pct(c.total, base.length)}%</td>
                      <td className="px-3 py-2 text-xs">
                        {rs.filter((r) => r.gender === "ชาย").length} / {rs.filter((r) => r.gender === "หญิง").length}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        <b className="text-red-600">{c.abn}</b> ({pct(c.abn, c.total)}%)
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" className="text-xs font-medium text-blue-800 hover:underline" onClick={() => { resetPage(setCompany)(id); setDetail(null); }}>
                          เลือกกลุ่มนี้
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      case "package":
        return (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-2">แพ็กเกจ</th>
                  <th className="px-3 py-2">ราย</th>
                  <th className="px-3 py-2">สัดส่วน</th>
                  <th className="px-3 py-2">ชาย/หญิง</th>
                  <th className="px-3 py-2">อายุเฉลี่ย</th>
                </tr>
              </thead>
              <tbody>
                {pkgCounts.map((p) => {
                  const rs = base.filter((r) => r.packageName === p.name);
                  return (
                    <tr key={p.name} className="border-t border-gray-50">
                      <td className="px-4 py-2 text-xs font-medium">{p.name}</td>
                      <td className="px-3 py-2">{p.n}</td>
                      <td className="px-3 py-2 text-xs text-gray-500">{pct(p.n, base.length)}%</td>
                      <td className="px-3 py-2 text-xs">
                        {rs.filter((r) => r.gender === "ชาย").length} / {rs.filter((r) => r.gender === "หญิง").length}
                      </td>
                      <td className="px-3 py-2 text-xs">{rs.length ? Math.round(rs.reduce((n, r) => n + r.age, 0) / rs.length) : 0} ปี</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      case "cats":
        return (
          <ul className="divide-y divide-gray-100">
            {topCats.map(({ cat, n }) => {
              const its = topItems.filter((i) => i.cat === cat).slice(0, 4);
              return (
                <li key={cat} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <div className="text-sm font-semibold">{cat}</div>
                    <div className="text-xs text-gray-500">
                      {its.map((i) => `${i.item} (${i.n})`).join(" · ")}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold">
                      {n} ราย <span className="text-xs font-normal text-gray-400">({pct(n, base.length)}%)</span>
                    </span>
                    <button type="button" onClick={() => goList({ cat })} className="rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800">
                      ดูรายชื่อ
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        );
      case "items":
        return (
          <ul className="divide-y divide-gray-100">
            {topItems.map(({ item, n, cat }, i) => (
              <li key={item} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="text-sm">
                  <b className="mr-1.5 text-gray-400">{i + 1}.</b>
                  {item} <span className="text-xs text-gray-400">· {cat}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold">
                    {n} ราย <span className="text-xs font-normal text-gray-400">({pct(n, base.length)}%)</span>
                  </span>
                  <button type="button" onClick={() => goList({ item })} className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 ring-1 ring-blue-300 hover:bg-blue-50">
                    ดูรายชื่อ
                  </button>
                </div>
              </li>
            ))}
          </ul>
        );
      case "ageRate":
        return (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-2">ช่วงอายุ</th>
                  <th className="px-3 py-2">ทั้งหมด</th>
                  <th className="px-3 py-2">พบผิดปกติ</th>
                  <th className="px-3 py-2">อัตรา</th>
                  <th className="px-3 py-2">ชาย</th>
                  <th className="px-3 py-2">หญิง</th>
                </tr>
              </thead>
              <tbody>
                {ageCounts.map((a) => {
                  const g = (x: string) => {
                    const rs = base.filter((r) => r.band === a.key && r.gender === x);
                    return rs.length ? `${rs.filter((r) => r.items.length).length}/${rs.length}` : "–";
                  };
                  return (
                    <tr key={a.key} className="border-t border-gray-50">
                      <td className="px-4 py-2 text-xs font-medium">{a.label}</td>
                      <td className="px-3 py-2">{a.n}</td>
                      <td className="px-3 py-2 font-semibold text-red-600">{a.abn}</td>
                      <td className="px-3 py-2">{pct(a.abn, a.n)}%</td>
                      <td className="px-3 py-2 text-xs">{g("ชาย")}</td>
                      <td className="px-3 py-2 text-xs">{g("หญิง")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      default:
        return null;
    }
  };
  const detailTitle: Record<string, string> = {
    people: "รายละเอียดผู้รับบริการ ตามอายุและเพศ",
    company: "รายละเอียดตามบริษัท / เอเจนซี่",
    package: "รายละเอียดตามแพ็กเกจ",
    cats: "ปัญหาสุขภาพที่พบ — ทั้งหมด",
    items: "รายการตรวจที่ผิดปกติ — ทั้งหมด",
    ageRate: "อัตราการพบความผิดปกติ ตามช่วงอายุ",
  };

  const goDownload = (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={exportPeople} disabled={!list.length} className="rounded-xl bg-[#1f6fd6] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1259bd] disabled:opacity-40">
        <Icon name="download" size={14} /> CSV สรุปรายคน
      </button>
      <button type="button" onClick={exportItems} disabled={!list.length} className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#1259bd] ring-1 ring-[#6f93c2] hover:bg-[#f2f7fd] disabled:opacity-40">
        <Icon name="download" size={14} /> CSV รายการผิดปกติ
      </button>
      <label className="flex items-center gap-1.5 text-xs text-gray-600" title="ไม่ใส่ชื่อและ HN ในไฟล์">
        <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
        ไม่ใส่ชื่อ/HN
      </label>
    </div>
  );

  const filterBar = (
    <section className={`${tile} !p-4`}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFiltersOpen((o) => !o)}
          className="flex items-center gap-2 rounded-xl bg-[#edf2f8] px-3 py-2 text-sm font-semibold text-[#1259bd] hover:bg-[#dfe8f3]"
        >
          <Icon name="filter" size={16} /> เลือกกลุ่มที่อยากดู {activeChips.length > 0 && <span className="rounded-full bg-[#1f6fd6] px-2 text-[11px] text-white">{activeChips.length}</span>}
          <span className="text-xs">{filtersOpen ? "▲" : "▼"}</span>
        </button>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-xs text-gray-600">
          {activeChips.length === 0 && <span>กำลังดู: ทุกคน (ยังไม่ได้เลือกตัวกรอง)</span>}
          {activeChips.map((c, i) => (
            <button key={i} type="button" onClick={() => { c.clear(); setPage(1); }} className="rounded-full bg-[#edf2f8] px-2.5 py-0.5 font-medium text-[#1259bd] hover:bg-[#dfe8f3]" title="กดเพื่อเอาออก">
              {c.label} ✕
            </button>
          ))}
        </div>
        <span className="text-sm font-semibold text-gray-700">{base.length} ราย</span>
      </div>
      {filtersOpen && (
        <div className="mt-4 grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label>ค้นหา</Label>
            <input value={q} onChange={(e) => resetPage(setQ)(e.target.value)} placeholder="ชื่อ, HN หรือบริษัท" className="w-full border px-3 py-2 text-sm" />
            <Label>บริษัท / เอเจนซี่</Label>
            <select value={company} onChange={(e) => resetPage(setCompany)(e.target.value)} className="w-full border px-3 py-2 text-sm">
              <option value="all">ทุกบริษัท</option>
              <option value="none">บุคคลทั่วไป</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>เพศ</Label>
            <div className="flex flex-wrap gap-2">
              {["all", "ชาย", "หญิง"].map((g) => (
                <button key={g} type="button" onClick={() => resetPage(setGender)(g)} className={chip(gender === g)}>
                  {g === "all" ? "ทั้งหมด" : g}
                </button>
              ))}
            </div>
            <Label>ช่วงอายุ (เลือกได้หลายช่วง)</Label>
            <div className="flex flex-wrap gap-2">
              {AGE_BANDS.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => {
                    setBands((cur) => (cur.includes(b.key) ? cur.filter((x) => x !== b.key) : [...cur, b.key]));
                    setPage(1);
                  }}
                  className={chip(bands.includes(b.key))}
                >
                  {b.key}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>แพ็กเกจ</Label>
            <select value={pkg} onChange={(e) => resetPage(setPkg)(e.target.value)} className="w-full border px-3 py-2 text-sm">
              <option value="all">ทุกแพ็กเกจ</option>
              {getAllPackages().map((p) => (
                <option key={p.id} value={p.id}>
                  {p.short}
                </option>
              ))}
            </select>
            <Label>วันที่ตรวจ</Label>
            <div className="flex items-center gap-2">
              <input type="date" value={from} onChange={(e) => resetPage(setFrom)(e.target.value)} className="min-w-0 flex-1 border px-2 py-1.5 text-sm" />
              <span className="text-xs text-gray-400">ถึง</span>
              <input type="date" value={to} onChange={(e) => resetPage(setTo)(e.target.value)} className="min-w-0 flex-1 border px-2 py-1.5 text-sm" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-3">
            <label className="flex items-center gap-2 text-xs text-gray-600">
              <input type="checkbox" checked={withBorderline} onChange={(e) => resetPage(setWithBorderline)(e.target.checked)} />
              นับค่าก้ำกึ่งรวมด้วย (ปกตินับเฉพาะค่าผิดปกติชัดเจน)
            </label>
            <button type="button" onClick={clearAll} disabled={!activeFilters && !itemF && !catF && !onlyAbn} className="rounded-xl bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 disabled:opacity-40">
              ล้างตัวกรองทั้งหมด
            </button>
          </div>
        </div>
      )}
    </section>
  );

  const backBar = (title: string, icon: "users" | "pulse") => (
    <div className={`mb-4 flex flex-wrap items-center gap-3 ${title ? "sticky top-2 z-30 rounded-2xl bg-white/95 p-2.5 shadow-md ring-1 ring-[#dbe7f7] backdrop-blur lg:top-4" : ""}`}>
      <button
        type="button"
        onClick={() => goView("overview")}
        className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-700/30 transition hover:-translate-x-0.5 print:hidden" style={{ background: "linear-gradient(135deg,#2a7fe8,#1259bd)" }}
      >
        ← กลับหน้าสรุปภาพรวม
      </button>
      <div className="flex items-center gap-2 text-lg font-extrabold text-[#0e4a9a]">
        {title && <span className={`grid h-9 w-9 place-items-center rounded-xl ${icon === "users" ? "bg-[#d3e6ff] text-[#1f6fd6]" : "bg-[#ffd9dc] text-[#d0384a]"}`}><Icon name={icon} size={20} /></span>}
        {title}
      </div>
    </div>
  );

  const topCat3 = topCats.slice(0, 3);

  return (
    <div className="mx-auto max-w-6xl">
      {view === "people" && backBar("ส่วนที่ 1 · สถิติและข้อมูลผู้รับบริการ", "users")}
      {view === "abn" && backBar("ส่วนที่ 2 · สถิติผลตรวจสุขภาพ", "pulse")}
      {/* หัวหน้า */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">สถิติและข้อมูลเชิงลึก</h1>
          <p className="text-sm text-gray-500">
            {view === "overview" ? "สรุปภาพรวมทั้ง 2 ส่วนในหน้าเดียว — กดการ์ดเพื่อดูรายละเอียดของส่วนนั้น" : "ดูรายละเอียดเชิงลึกของส่วนนี้"}
          </p>
        </div>
        {goDownload}
      </div>

      <div className="mb-4">{filterBar}</div>

      {view === "overview" && (
        <div className="mb-4 grid grid-cols-2 gap-3 overflow-hidden rounded-[28px] p-5 text-white shadow-lg shadow-blue-900/10 sm:grid-cols-4" style={{ background: "linear-gradient(120deg,#2a7fe8 0%,#1259bd 55%,#19b5d6 130%)" }}>
          {[
            ["ผู้รับบริการ", String(base.length), "ราย"],
            ["พบผลผิดปกติ", `${pct(withAbn.length, base.length)}%`, `${withAbn.length} ราย`],
            ["บริษัท/เอเจนซี่", String(byCompany.filter((c) => c.name !== "บุคคลทั่วไป").length), "แห่ง"],
            ["แพ็กเกจที่ใช้", String(pkgCounts.length), "แบบ"],
          ].map(([l, v, u]) => (
            <div key={l} className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur-sm">
              <div className="text-xs font-medium text-white/85">{l}</div>
              <div className="mt-0.5 flex items-baseline gap-1.5"><span className="text-3xl font-extrabold leading-none">{v}</span><span className="text-xs text-white/85">{u}</span></div>
            </div>
          ))}
        </div>
      )}

      {view === "overview" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* ส่วนที่ 1 */}
          <button type="button" onClick={() => goView("people")} className={`${cardBtn} group flex flex-col gap-4 border-t-4 !border-t-[#1f6fd6]`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#1f6fd6]">ส่วนที่ 1</div>
                <div className="flex items-center gap-2 text-xl font-extrabold text-[#0e4a9a]"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#d3e6ff] text-[#1f6fd6]"><Icon name="users" size={20} /></span>สถิติและข้อมูลผู้รับบริการ</div>
                <div className="text-xs text-gray-500">กลุ่มผู้รับบริการ — ไว้หากลุ่มลูกค้าเป้าหมาย</div>
              </div>
              <span className="shrink-0 rounded-full bg-[#edf2f8] px-3 py-1 text-xs font-bold text-[#1259bd] group-hover:bg-[#dfe8f3]">ดูทั้งหมด →</span>
            </div>

            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div>
                <div className="text-5xl font-extrabold leading-none text-[#0e4a9a]">{base.length}</div>
                <div className="mt-1 text-xs text-gray-500">ผู้รับบริการ (ราย)</div>
              </div>
              <div className="rounded-2xl bg-[#edf2f8] px-3 py-2">
                <div className="text-[11px] text-gray-500">กลุ่มที่มามากที่สุด</div>
                <div className="text-sm font-bold text-[#1259bd]">
                  {base.length ? topSegLabel : "–"} {topSeg ? <span className="font-normal text-gray-500">· {pct(topSeg[1], base.length)}%</span> : null}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 text-[11px] text-gray-500">สัดส่วนเพศ</div>
              <DonutWithLegend slices={[{ label: "หญิง", value: female, color: "#f0616d" }, { label: "ชาย", value: male, color: "#1f6fd6" }]} big={String(base.length)} small="ราย" />
            </div>

            <div>
              <div className="mb-1 text-[11px] text-gray-500">ช่วงอายุ</div>
              <Columns data={ageCounts.map((a) => ({ label: a.key, value: a.n }))} color="from-[#6f93c2] to-[#1f6fd6]" unit="ราย" compact />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-gray-50 px-3 py-2">
                <div className="text-[11px] text-gray-500">บริษัท/เอเจนซี่หลัก</div>
                <div className="truncate font-semibold text-gray-800">{compSlices[0]?.label ?? "–"}</div>
              </div>
              <div className="rounded-xl bg-gray-50 px-3 py-2">
                <div className="text-[11px] text-gray-500">แพ็กเกจยอดนิยม</div>
                <div className="truncate font-semibold text-gray-800">{pkgSlices[0]?.label ?? "–"}</div>
              </div>
            </div>
          </button>

          {/* ส่วนที่ 2 */}
          <button type="button" onClick={() => goView("abn")} className={`${cardBtn} group flex flex-col gap-4 border-t-4 !border-t-[#f0616d]`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#f0616d]">ส่วนที่ 2</div>
                <div className="flex items-center gap-2 text-xl font-extrabold text-[#0e4a9a]"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#ffd9dc] text-[#d0384a]"><Icon name="pulse" size={20} /></span>สถิติผลตรวจสุขภาพ</div>
                <div className="text-xs text-gray-500">ผลตรวจที่ผิดปกติ — ไว้ออกแบบแพ็กเกจ</div>
              </div>
              <span className="shrink-0 rounded-full bg-[#edf2f8] px-3 py-1 text-xs font-bold text-[#1259bd] group-hover:bg-[#dfe8f3]">ดูทั้งหมด →</span>
            </div>

            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div>
                <div className="text-5xl font-extrabold leading-none text-[#0e4a9a]">
                  {withAbn.length} <span className="text-lg font-bold text-[#b3443a]">({pct(withAbn.length, base.length)}%)</span>
                </div>
                <div className="mt-1 text-xs text-gray-500">รายที่พบความผิดปกติ</div>
              </div>
              <div className="rounded-2xl bg-[#fdeeea] px-3 py-2">
                <div className="text-[11px] text-gray-500">ผิดปกติรวม</div>
                <div className="text-sm font-bold text-[#9a3f35]">
                  {totalItems} รายการ <span className="font-normal text-gray-500">· เฉลี่ย {withAbn.length ? Math.round((totalItems / withAbn.length) * 10) / 10 : 0}/ราย</span>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 text-[11px] text-gray-500">ปัญหาสุขภาพที่พบบ่อย</div>
              <DonutWithLegend slices={catSlices.slice(0, 5)} big={String(withAbn.length)} small="รายที่พบ" />
            </div>

            <div className="rounded-xl bg-gray-50 px-3 py-2 text-xs">
              <div className="text-[11px] text-gray-500">รายการตรวจที่ผิดปกติบ่อยที่สุด</div>
              <div className="font-semibold text-gray-800">
                {topItems[0] ? `${topItems[0].item} · ${topItems[0].n} ราย` : "–"}
              </div>
            </div>
          </button>
        </div>
      )}

      {view === "people" && (
        <>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <section className="relative col-span-2 overflow-hidden rounded-[24px] p-6 text-white shadow-lg shadow-blue-900/15 sm:p-7" style={{ background: "linear-gradient(130deg,#2a7fe8 0%,#1259bd 60%,#19b5d6 140%)" }}>
                <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-white/15" />
                <div className="pointer-events-none absolute -bottom-10 right-12 h-24 w-24 rounded-full bg-white/10" />
                <div className="relative">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">★ กลุ่มลูกค้าที่มาตรวจมากที่สุด</div>
                  <div className="mt-3 text-4xl font-extrabold leading-tight sm:text-5xl">{base.length ? topSegLabel : "–"}</div>
                  <div className="mt-2 text-base font-medium text-white/90">{topSeg ? `${topSeg[1]} ราย · ${pct(topSeg[1], base.length)}% ของผู้รับบริการ` : "ยังไม่มีข้อมูล"}</div>
                </div>
              </section>
              <Stat label="ผู้รับบริการ" value={base.length} unit="ราย" tone="bg-[#edf2f8] text-[#0e4a9a]" />
              <Stat label="บริษัท/เอเจนซี่" value={byCompany.filter((c) => c.name !== "บุคคลทั่วไป").length} unit="แห่ง" tone="bg-[#eef6f3] text-[#2c5f55]" />
            </div>
              <div className="grid gap-4 md:grid-cols-2">
                {/* เพศ */}
                <button type="button" onClick={() => setDetail("people")} className={cardBtn}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-gray-800">สัดส่วนเพศ</h2>
                    <More />
                  </div>
                  <DonutWithLegend
                    slices={[
                      { label: "หญิง", value: female, color: "#cf6f8f" },
                      { label: "ชาย", value: male, color: "#1f6fd6" },
                    ]}
                    big={String(base.length)}
                    small="ราย"
                  />
                </button>

                {/* อายุ */}
                <button type="button" onClick={() => setDetail("people")} className={cardBtn}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-gray-800">ช่วงอายุ</h2>
                    <More />
                  </div>
                  <Columns data={ageCounts.map((a) => ({ label: a.key, value: a.n }))} color="from-[#6f93c2] to-[#1f6fd6]" unit="ราย" />
                </button>

                {/* บริษัท */}
                <button type="button" onClick={() => setDetail("company")} className={cardBtn}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-gray-800">มาจากบริษัท / เอเจนซี่</h2>
                    <More />
                  </div>
                  <DonutWithLegend slices={compSlices} big={String(byCompany.length)} small="กลุ่ม" />
                </button>

                {/* แพ็กเกจ */}
                <button type="button" onClick={() => setDetail("package")} className={cardBtn}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-gray-800">แพ็กเกจที่เลือก</h2>
                    <More />
                  </div>
                  <DonutWithLegend slices={pkgSlices} big={String(pkgCounts.length)} small="แพ็กเกจ" />
                </button>
              </div>
          </div>
        </>
      )}

      {view === "abn" && (
        <>
          <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="ผู้รับบริการ" value={base.length} unit="ราย" tone="bg-[#edf2f8] text-[#0e4a9a]" />
                <Stat label="พบความผิดปกติ" value={withAbn.length} unit={`ราย · ${pct(withAbn.length, base.length)}%`} tone="bg-[#fdeeea] text-[#8f4a41]" />
                <Stat label="รายการผิดปกติรวม" value={totalItems} unit="รายการ" tone="bg-[#fbf6ea] text-[#7a5a1f]" />
                <Stat label="เฉลี่ยต่อราย" value={withAbn.length ? Math.round((totalItems / withAbn.length) * 10) / 10 : 0} unit="รายการ" tone="bg-[#eef6f3] text-[#2c5f55]" />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <button type="button" onClick={() => setDetail("cats")} className={cardBtn}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-gray-800">ปัญหาสุขภาพที่พบ</h2>
                    <More />
                  </div>
                  <DonutWithLegend slices={catSlices} big={String(withAbn.length)} small="รายที่พบ" />
                  <p className="mt-2 text-[11px] text-gray-400">จัดกลุ่มจากรายการตรวจ ไม่ใช่การวินิจฉัยโรค</p>
                </button>

                <button type="button" onClick={() => setDetail("items")} className={cardBtn}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-gray-800">รายการตรวจที่ผิดปกติบ่อย 5 อันดับ</h2>
                    <More />
                  </div>
                  <Columns data={topItems5.map((i) => ({ label: shortItem(i.item), value: i.n }))} color="from-[#e6a79e] to-[#f0616d]" unit="ราย" />
                </button>

                <button type="button" onClick={() => setDetail("ageRate")} className={`${cardBtn} md:col-span-2`}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-gray-800">อัตราการพบความผิดปกติ แยกตามช่วงอายุ</h2>
                    <More />
                  </div>
                  <Columns data={ageCounts.map((a) => ({ label: a.key, value: pct(a.abn, a.n) }))} color="from-[#ecc97f] to-[#f5a524]" unit="%" />
                </button>
              </div>
          </div>
        </>
      )}

      {view !== "overview" && (
        <div className="mt-4">
        {/* รายชื่อ + ดาวน์โหลด */}
        <section id="people-list" className={`${tile} !p-0 overflow-hidden scroll-mt-4`}>
          <div className="px-5 pt-5">
            <div className="mb-1 text-base font-bold text-blue-950">รายชื่อผู้รับบริการ ({list.length} ราย)</div>
            <div className="mb-3 text-xs text-gray-500">ตามกลุ่มที่เลือกด้านบน · ดาวน์โหลดเป็นไฟล์ Excel (CSV) ได้</div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-700">
                <input type="checkbox" checked={onlyAbn} onChange={(e) => resetPage(setOnlyAbn)(e.target.checked)} />
                เฉพาะที่พบความผิดปกติ
              </label>
              {itemF && (
                <button type="button" onClick={() => setItemF(null)} className="rounded-full bg-rose-100 px-3 py-1 font-medium text-rose-700">
                  รายการ: {itemF} ✕
                </button>
              )}
              {catF && (
                <button type="button" onClick={() => setCatF(null)} className="rounded-full bg-blue-100 px-3 py-1 font-medium text-blue-800">
                  ปัญหา: {catF} ✕
                </button>
              )}
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-blue-50 p-3">
              <div className="text-sm font-bold text-blue-950"><span className="inline-flex items-center gap-1.5"><Icon name="download" size={15} /> ดาวน์โหลด</span></div>
              <button type="button" onClick={exportPeople} disabled={!list.length} className="rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40">
                สรุปรายคน
              </button>
              <button type="button" onClick={exportItems} disabled={!list.length} className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-blue-800 ring-1 ring-blue-300 hover:bg-blue-100 disabled:opacity-40">
                แยกทุกรายการที่ผิดปกติ
              </button>
              <label className="ml-auto flex items-center gap-1.5 text-xs text-gray-700">
                <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
                ไม่ใส่ชื่อ/HN (แนะนำเมื่อส่งฝ่ายการตลาด)
              </label>
            </div>
            {!anon && (
              <div className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                ไฟล์จะมีชื่อและ HN ของผู้รับบริการ — เป็นข้อมูลสุขภาพส่วนบุคคล ควรส่งต่อเท่าที่จำเป็นและได้รับอนุญาต
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-5 py-2">วันที่</th>
                  <th className="px-3 py-2">ชื่อ / HN</th>
                  <th className="px-3 py-2">เพศ · อายุ</th>
                  <th className="px-3 py-2">บริษัท</th>
                  <th className="px-3 py-2">แพ็กเกจ</th>
                  <th className="px-3 py-2">ผลที่ผิดปกติ</th>
                  <th className="px-3 py-2">สถานะ</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-t border-gray-50 align-top hover:bg-gray-50">
                    <td className="whitespace-nowrap px-5 py-2 font-mono text-xs">{r.date}</td>
                    <td className="px-3 py-2">
                      <div className="whitespace-nowrap font-medium">{r.name}</div>
                      <div className="font-mono text-[11px] text-gray-400">{r.hn}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">
                      {r.gender} · {r.age} ปี
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">{r.companyName}</td>
                    <td className="px-3 py-2 text-xs">{r.packageName}</td>
                    <td className="px-3 py-2">
                      {r.items.length === 0 ? (
                        <span className="text-xs text-emerald-600">ปกติ</span>
                      ) : (
                        <div className="flex max-w-sm flex-wrap gap-1">
                          {r.items.map((i) => (
                            <span key={i.item} className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${i.flag === "abnormal" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700"}`}>
                              {i.item}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <StepBadge step={r.step} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <Link href={r.href} className="text-xs font-medium text-blue-800 hover:underline">
                        เปิด →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length === 0 && <div className="p-10 text-center text-sm text-gray-400">ไม่พบข้อมูลตามเงื่อนไขที่เลือก — ลองกด “ล้างตัวกรอง”</div>}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 text-xs text-gray-600">
              <span>
                หน้า {Math.min(page, pages)} / {pages}
              </span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg bg-gray-100 px-3 py-1.5 font-semibold disabled:opacity-40">
                  ← ก่อนหน้า
                </button>
                <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg bg-gray-100 px-3 py-1.5 font-semibold disabled:opacity-40">
                  ถัดไป →
                </button>
              </div>
            </div>
          )}
        </section>

          <div className="mt-4">{backBar("", "users")}</div>
        </div>
      )}

      {/* modal รายละเอียด */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <div className="absolute inset-0 bg-slate-900/45" onClick={() => setDetail(null)} />
          <div className="relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-blue-950">{detailTitle[detail]}</h2>
                <p className="text-xs text-gray-500">ตามกลุ่มที่เลือก · {base.length} ราย</p>
              </div>
              <button type="button" aria-label="ปิด" onClick={() => setDetail(null)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200">
                ✕
              </button>
            </div>
            <div className="overflow-y-auto">{detailBody()}</div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- ชิ้นส่วนกราฟ ----------
const PALETTE = ["#1f6fd6", "#19b5d6", "#22c08a", "#f5a524", "#f0616d", "#7c6cf0", "#9aa8ba"];

type Slice = { label: string; value: number; color?: string };

function topN(items: Slice[], n: number): Slice[] {
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, n);
  const rest = sorted.slice(n).reduce((s, x) => s + x.value, 0);
  const out = rest > 0 ? [...head, { label: "อื่นๆ", value: rest }] : head;
  return out.map((s, i) => ({ ...s, color: s.color ?? PALETTE[i % PALETTE.length] }));
}

function shortItem(s: string) {
  return s.replace(/\s*\(.*?\)/g, "").replace("Ultrasound ช่องท้อง", "US ช่องท้อง").replace("ไขมันในช่องท้อง", "ไขมันช่องท้อง").slice(0, 14);
}

function DonutWithLegend({ slices, big, small }: { slices: Slice[]; big: string; small: string }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  let acc = 0;
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="#eef3fb" strokeWidth="6" />
          {total > 0 &&
            slices.map((s) => {
              const p = (s.value / total) * 100;
              const el = (
                <circle
                  key={s.label}
                  cx="21"
                  cy="21"
                  r="15.915"
                  fill="none"
                  stroke={s.color}
                  strokeWidth="6"
                  strokeDasharray={`${Math.max(0, p - 0.6)} ${100 - Math.max(0, p - 0.6)}`}
                  strokeDashoffset={-acc}
                />
              );
              acc += p;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-2xl font-extrabold leading-none text-blue-950">{big}</div>
            <div className="mt-0.5 text-[10px] text-gray-500">{small}</div>
          </div>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate text-gray-700">{s.label}</span>
            <span className="shrink-0 font-semibold text-gray-900">
              {s.value} <span className="font-normal text-gray-400">({total ? Math.round((s.value / total) * 100) : 0}%)</span>
            </span>
          </li>
        ))}
        {slices.length === 0 && <li className="text-gray-400">ไม่พบข้อมูล</li>}
      </ul>
    </div>
  );
}

function Columns({ data, unit, compact }: { data: { label: string; value: number }[]; color?: string; unit: string; compact?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const size = compact ? 64 : 92;
  return (
    <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-4 py-1">
      {data.map((d, i) => {
        const p = Math.max(0.04, d.value / max);
        const col = PALETTE[i % PALETTE.length];
        return (
          <div key={d.label} className="flex flex-col items-center" style={{ width: size + 8 }}>
            <div className="relative" style={{ width: size, height: size }}>
              <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
                <circle cx="21" cy="21" r="16" fill="none" stroke={col} strokeOpacity="0.16" strokeWidth="5" />
                <circle cx="21" cy="21" r="16" fill="none" stroke={col} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${p * 100.5} 100.5`} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center font-extrabold leading-none text-gray-800" style={{ fontSize: compact ? 14 : 20 }}>
                {d.value}
                {unit === "%" && <span className="text-[10px] font-semibold text-gray-400">%</span>}
              </div>
            </div>
            <div className="mt-1.5 w-full truncate text-center text-[11px] font-medium text-gray-600" title={d.label}>
              {d.label}
            </div>
          </div>
        );
      })}
      {data.length === 0 && <div className="m-auto text-sm text-gray-400">ไม่พบข้อมูล</div>}
    </div>
  );
}

function Stat({ label, value, unit, tone }: { label: string; value: number; unit: string; tone: string }) {
  const dot = /fdeeea|8f4a41|rose/.test(tone) ? "#f0616d" : /fbf6ea|7a5a1f|amber/.test(tone) ? "#f5a524" : /eef6f3|2c5f55|emerald/.test(tone) ? "#22c08a" : "#1f6fd6";
  return (
    <div className="rounded-[20px] border border-[#e5e7eb] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: dot }} />
        {label}
      </div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className="text-4xl font-extrabold leading-none text-[#0e4a9a]">{value}</span>
        <span className="text-xs font-medium text-gray-600">{unit}</span>
      </div>
    </div>
  );
}
