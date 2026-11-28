"use client";

import { Ico } from "@/components/Icons";
import { Fragment, useState } from "react";
import Link from "next/link";
import { CUSTOMERS } from "@/lib/data";
import { useCheckup } from "@/lib/store";
import type { MappingConfig } from "@/lib/mapping";
import PageHeader from "@/components/PageHeader";
import SignPad from "@/components/SignPad";

type Tab = "units" | "groups" | "doctors" | "companies" | "packages";

const TABS: { key: Tab; label: string }[] = [
  { key: "units", label: "หน่วยวัด" },
  { key: "groups", label: "กลุ่มการตรวจ" },
  { key: "doctors", label: "แพทย์" },
  { key: "companies", label: "บริษัท/องค์กร" },
  { key: "packages", label: "แพ็กเกจตรวจ" },
];

const TH = "border border-[#e3ebf7] px-3 py-2 text-left text-xs font-bold text-[#0e4a9a]";
const TD = "border border-[#e3ebf7] px-3 py-3";
const IN = "w-full rounded border border-gray-200 px-2 py-1 text-sm focus:border-[#1f6fd6] focus:outline-none";

export default function MasterPage() {
  const { config, setConfig, txns } = useCheckup();
  const [draft, setDraft] = useState<MappingConfig>(config);
  const [tab, setTab] = useState<Tab>("units");
  const [msg, setMsg] = useState("");

  const dirty = JSON.stringify(draft) !== JSON.stringify(config);

  function save() {
    setConfig(draft);
    setMsg("บันทึกแล้ว — ทุกหน้าใช้ master ชุดนี้ทันที");
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        icon="database"
        tone="cyan"
        title="Master Data"
        subtitle={
          <>
            ข้อมูลหลักที่ใช้ทั้งระบบ แก้ที่นี่ที่เดียว ทุกหน้าใช้ตามทันที ·{" "}
            <Link href="/mapping" className="font-semibold text-[#1259bd] underline">
              ไปหน้า mapping โครงสร้างดึงข้อมูล →
            </Link>
          </>
        }
        actions={
          <>
            <button
              onClick={() => {
                setDraft(config);
                setMsg("");
              }}
              disabled={!dirty}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-[#eef4fd] disabled:opacity-40"
            >
              ยกเลิกการแก้
            </button>
            <button
              onClick={save}
              disabled={!dirty}
              className="rounded-xl bg-[#1259bd] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-700/25 hover:bg-[#0e4a9a] disabled:bg-gray-300 disabled:shadow-none"
            >
              บันทึก master
            </button>
          </>
        }
      />
      {dirty && (
        <div className="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-700">
          มีการแก้ที่ยังไม่บันทึก
        </div>
      )}
      {msg && <div className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-xs text-emerald-700">{msg}</div>}

      <div className="mt-5 flex gap-2 overflow-x-auto rounded-2xl bg-white p-2 shadow-sm ring-1 ring-[#e5e7eb]">
        {TABS.map((t) => {
          const n =
            t.key === "units" ? draft.units.length : t.key === "groups" ? draft.groups.length : t.key === "doctors" ? draft.doctors.length : t.key === "companies" ? draft.companies.length : draft.packageMeta.length;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm whitespace-nowrap transition ${
                active ? "font-bold text-white shadow-md shadow-blue-700/25" : "font-medium text-gray-600 hover:bg-[#eef4fd]"
              }`}
              style={active ? { background: "linear-gradient(135deg,#2a7fe8,#1259bd)" } : undefined}
            >
              {t.label}
              <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${active ? "bg-white/25 text-white" : "bg-[#eef4fd] text-[#1259bd]"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 rounded-[24px] border border-[#e5e7eb] bg-white p-5 shadow-sm">
        {tab === "units" && <UnitsTab draft={draft} setDraft={setDraft} />}
        {tab === "groups" && <GroupsTab draft={draft} setDraft={setDraft} />}
        {tab === "doctors" && (
          <DoctorsTab draft={draft} setDraft={setDraft} usedNames={txns.map((t) => t.doctor ?? "")} />
        )}
        {tab === "companies" && (
          <CompaniesTab
            draft={draft}
            setDraft={setDraft}
            usedIds={[
              ...txns.map((t) => t.companyId ?? ""),
              ...CUSTOMERS.map((c) => c.companyId ?? ""),
            ]}
          />
        )}
        {tab === "packages" && (
          <PackagesTab draft={draft} setDraft={setDraft} usedCodes={txns.map((t) => t.packageId)} />
        )}
      </div>
    </div>
  );
}

type SetDraft = (fn: (d: MappingConfig) => MappingConfig) => void;

function DelBtn({ disabled, title, onClick }: { disabled: boolean; title: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="rounded px-2 py-0.5 text-xs text-red-500 hover:bg-red-50 disabled:text-gray-300 disabled:hover:bg-transparent"
    >
      ✕ ลบ
    </button>
  );
}

/* ---------- หน่วยวัด ---------- */
function UnitsTab({ draft, setDraft }: { draft: MappingConfig; setDraft: SetDraft }) {
  const [code, setCode] = useState("");
  const [th, setTh] = useState("");
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const c = code.trim();
          if (!c || draft.units.some((u) => u.code === c)) return;
          setDraft((d) => ({ ...d, units: [...d.units, { code: c, th: th.trim() || c }] }));
          setCode("");
          setTh("");
        }}
        className="mb-3 flex gap-2"
      >
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="code เช่น mmol/L" className="w-40 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 font-mono text-sm" />
        <input value={th} onChange={(e) => setTh(e.target.value)} placeholder="ชื่อไทย" className="w-52 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 text-sm" />
        <button className="rounded-lg bg-[#1259bd] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0e4a9a]">＋ เพิ่มหน่วย</button>
      </form>
      <table className="w-full border border-gray-200 text-sm">
        <thead className="bg-[#eef4fd]">
          <tr>
            <th className={`${TH} w-40`}>Code</th>
            <th className={TH}>ชื่อไทย</th>
            <th className={`${TH} w-28`}>ใช้ใน mapping</th>
            <th className={`${TH} w-20`}></th>
          </tr>
        </thead>
        <tbody>
          {draft.units.map((u, idx) => {
            const useCount = draft.items.filter((i) => i.unit === u.code).length;
            return (
              <tr key={idx}>
                <td className={`${TD} font-mono text-xs font-semibold text-gray-700`}>
                  {u.code === "" ? "(ไม่มีหน่วย)" : u.code}
                </td>
                <td className={TD}>
                  <input
                    value={u.th}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        units: d.units.map((x, i) => (i === idx ? { ...x, th: e.target.value } : x)),
                      }))
                    }
                    className={IN}
                  />
                </td>
                <td className={`${TD} text-center text-xs text-gray-500`}>
                  {useCount > 0 ? `${useCount} รายการ` : "—"}
                </td>
                <td className={`${TD} text-center`}>
                  {u.code !== "" && (
                    <DelBtn
                      disabled={useCount > 0}
                      title={useCount > 0 ? "มีรายการใช้อยู่ — ลบไม่ได้" : "ลบหน่วยนี้"}
                      onClick={() =>
                        setDraft((d) => ({ ...d, units: d.units.filter((_, i) => i !== idx) }))
                      }
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- กลุ่มการตรวจ ---------- */
function GroupsTab({ draft, setDraft }: { draft: MappingConfig; setDraft: SetDraft }) {
  const [name, setName] = useState("");
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const g = name.trim();
          if (!g || draft.groups.includes(g)) return;
          setDraft((d) => ({ ...d, groups: [...d.groups, g] }));
          setName("");
        }}
        className="mb-3 flex gap-2"
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ชื่อกลุ่มใหม่ เช่น Hormone" className="w-52 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 text-sm" />
        <button className="rounded-lg bg-[#1259bd] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0e4a9a]">＋ เพิ่มกลุ่ม</button>
      </form>
      <table className="w-full border border-gray-200 text-sm">
        <thead className="bg-[#eef4fd]">
          <tr>
            <th className={`${TH} w-64`}>ชื่อกลุ่ม</th>
            <th className={`${TH} w-28`}>จำนวนรายการ</th>
            <th className={TH}>หมายเหตุ</th>
            <th className={`${TH} w-20`}></th>
          </tr>
        </thead>
        <tbody>
          {draft.groups.map((g, idx) => {
            const useCount = draft.items.filter((i) => i.group === g).length;
            return (
              <tr key={idx}>
                <td className={TD}>
                  <input
                    value={g}
                    onChange={(e) => {
                      const nv = e.target.value;
                      setDraft((d) => ({
                        ...d,
                        groups: d.groups.map((x, i) => (i === idx ? nv : x)),
                        // เปลี่ยนชื่อกลุ่ม → เลื่อนรายการที่สังกัดอยู่ตามไปด้วย
                        items: d.items.map((i) => (i.group === g ? { ...i, group: nv } : i)),
                      }));
                    }}
                    className={IN}
                  />
                </td>
                <td className={`${TD} text-center text-xs text-gray-500`}>{useCount} รายการ</td>
                <td className={`${TD} text-xs text-gray-400`}>
                  {useCount > 0 ? "แก้ชื่อได้ — รายการใน mapping เลื่อนตามอัตโนมัติ" : "ยังไม่มีรายการสังกัด"}
                </td>
                <td className={`${TD} text-center`}>
                  <DelBtn
                    disabled={useCount > 0}
                    title={useCount > 0 ? "มีรายการใช้อยู่ — ลบไม่ได้" : "ลบกลุ่มนี้"}
                    onClick={() =>
                      setDraft((d) => ({ ...d, groups: d.groups.filter((_, i) => i !== idx) }))
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- แพทย์ ---------- */
function DoctorsTab({
  draft,
  setDraft,
  usedNames,
}: {
  draft: MappingConfig;
  setDraft: SetDraft;
  usedNames: string[];
}) {
  const [name, setName] = useState("");
  const [license, setLicense] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [drawIdx, setDrawIdx] = useState<number | null>(null);
  const [err, setErr] = useState("");

  function uploadSign(idx: number, file: File) {
    if (!file.type.startsWith("image/")) {
      setErr("รองรับเฉพาะไฟล์ภาพ (PNG พื้นหลังโปร่งใสแนะนำที่สุด)");
      return;
    }
    if (file.size > 400_000) {
      setErr("ไฟล์ใหญ่เกิน 400 KB — กรุณาใช้ภาพลายเซ็นขนาดเล็ก");
      return;
    }
    setErr("");
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      setDraft((d) => ({
        ...d,
        doctors: d.doctors.map((x, i) => (i === idx ? { ...x, sign: url } : x)),
      }));
    };
    reader.readAsDataURL(file);
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n || draft.doctors.some((d) => d.name === n)) return;
          setDraft((d) => ({
            ...d,
            doctors: [
              ...d.doctors,
              {
                name: n,
                license: license.trim(),
                username: username.trim() || undefined,
                password: password.trim() || undefined,
              },
            ],
          }));
          setName("");
          setLicense("");
          setUsername("");
          setPassword("");
        }}
        className="mb-3 flex gap-2"
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ชื่อแพทย์ เช่น พญ. ใหม่ สุขใจ" className="w-52 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 text-sm" />
        <input value={license} onChange={(e) => setLicense(e.target.value)} placeholder="เลขที่ใบประกอบวิชาชีพ" className="w-40 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 font-mono text-sm" />
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" className="w-28 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 font-mono text-sm" />
        <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="password" className="w-28 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 font-mono text-sm" />
        <button className="rounded-lg bg-[#1259bd] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0e4a9a]">＋ เพิ่มแพทย์</button>
      </form>
      {err && <div className="mb-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-600">{err}</div>}
      <table className="w-full border border-gray-200 text-sm">
        <thead className="bg-[#eef4fd]">
          <tr>
            <th className={`${TH} w-56`}>ชื่อแพทย์</th>
            <th className={`${TH} w-40`}>เลขที่ใบประกอบวิชาชีพ</th>
            <th className={`${TH} w-56`}>ลายเซ็น e-sign (ใช้ลงรายงานอัตโนมัติ)</th>
            <th className={`${TH} w-40`}>บัญชี login</th>
            <th className={TH}>สถานะ</th>
            <th className={`${TH} w-20`}></th>
          </tr>
        </thead>
        <tbody>
          {draft.doctors.map((doc, idx) => {
            const inUse = usedNames.includes(doc.name);
            return (
              <Fragment key={idx}>
                <tr>
                  <td className={TD}>
                    <input
                      value={doc.name}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          doctors: d.doctors.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                        }))
                      }
                      className={IN}
                    />
                  </td>
                  <td className={TD}>
                    <input
                      value={doc.license}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          doctors: d.doctors.map((x, i) => (i === idx ? { ...x, license: e.target.value } : x)),
                        }))
                      }
                      className={`${IN} font-mono text-xs`}
                    />
                  </td>
                  <td className={TD}>
                    <div className="flex items-center gap-2">
                      {doc.sign ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={doc.sign} alt={`ลายเซ็น ${doc.name}`} className="h-9 rounded border border-gray-100 bg-white object-contain px-1" />
                          <label className="cursor-pointer rounded border border-gray-300 px-1.5 py-0.5 text-[10px] text-gray-600 hover:bg-gray-50" title="อัปโหลดไฟล์ลายเซ็นใหม่">
                            <Ico name="upload" />เปลี่ยน
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) uploadSign(idx, f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          <button
                            onClick={() => setDrawIdx(drawIdx === idx ? null : idx)}
                            className="rounded border border-gray-300 px-1.5 py-0.5 text-[10px] text-gray-600 hover:bg-gray-50"
                            title="วาดลายเซ็นใหม่ด้วยมือ"
                          >
                            <Ico name="pencil" />วาด
                          </button>
                          <button
                            onClick={() =>
                              setDraft((d) => ({
                                ...d,
                                doctors: d.doctors.map((x, i) => (i === idx ? { ...x, sign: undefined } : x)),
                              }))
                            }
                            className="text-[10px] text-red-400 hover:text-red-600"
                            title="ลบลายเซ็น"
                          >
                            ✕
                          </button>
                        </>
                      ) : (
                        <>
                          <label className="cursor-pointer rounded-lg bg-violet-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-violet-700" title="อัปโหลดไฟล์ลายเซ็น (PNG โปร่งใสแนะนำ)">
                            <Ico name="upload" />อัปโหลดลายเซ็น
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) uploadSign(idx, f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          <button
                            onClick={() => setDrawIdx(drawIdx === idx ? null : idx)}
                            className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-2 py-1 text-[11px] text-gray-600 hover:bg-gray-50"
                          >
                            <Ico name="pencil" />วาดใหม่
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className={TD}>
                    <div className="flex gap-1">
                      <input
                        value={doc.username ?? ""}
                        placeholder="username"
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            doctors: d.doctors.map((x, i) =>
                              i === idx ? { ...x, username: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-20 rounded border border-gray-200 px-1.5 py-1 font-mono text-xs"
                      />
                      <input
                        value={doc.password ?? ""}
                        placeholder="password"
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            doctors: d.doctors.map((x, i) =>
                              i === idx ? { ...x, password: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-20 rounded border border-gray-200 px-1.5 py-1 font-mono text-xs"
                      />
                    </div>
                  </td>
                  <td className={`${TD} text-xs`}>
                    {inUse ? (
                      <span className="text-emerald-600">เคยเซ็นรายงานแล้ว</span>
                    ) : (
                      <span className="text-gray-400">ยังไม่เคยใช้งาน</span>
                    )}
                  </td>
                  <td className={`${TD} text-center`}>
                    <DelBtn
                      disabled={inUse}
                      title={inUse ? "มีลายเซ็นในรายงานแล้ว — ลบไม่ได้" : "ลบ"}
                      onClick={() =>
                        setDraft((d) => ({ ...d, doctors: d.doctors.filter((_, i) => i !== idx) }))
                      }
                    />
                  </td>
                </tr>
                {drawIdx === idx && (
                  <tr className="bg-violet-50/40">
                    <td colSpan={6} className={`${TD} py-3`}>
                      <SignPad
                        label={`วาดลายเซ็นของ ${doc.name || "แพทย์"} — บันทึกแล้วจะใช้ลงรายงานอัตโนมัติ`}
                        onSave={(url) => {
                          setDraft((d) => ({
                            ...d,
                            doctors: d.doctors.map((x, i) => (i === idx ? { ...x, sign: url } : x)),
                          }));
                          setDrawIdx(null);
                        }}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-gray-400">
        ลายเซ็นที่บันทึกไว้ที่นี่จะถูกดึงไปลงรายงานอัตโนมัติเมื่อแพทย์คนนั้นอนุมัติที่หน้ารีวิวผล
      </p>
    </div>
  );
}

/* ---------- บริษัท ---------- */
function CompaniesTab({
  draft,
  setDraft,
  usedIds,
}: {
  draft: MappingConfig;
  setDraft: SetDraft;
  usedIds: string[];
}) {
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cid = id.trim();
          const n = name.trim();
          if (!cid || !n || draft.companies.some((c) => c.id === cid)) return;
          setDraft((d) => ({ ...d, companies: [...d.companies, { id: cid, name: n }] }));
          setId("");
          setName("");
        }}
        className="mb-3 flex gap-2"
      >
        <input value={id} onChange={(e) => setId(e.target.value)} placeholder="รหัส เช่น C04" className="w-28 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 font-mono text-sm" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ชื่อบริษัท" className="w-72 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 text-sm" />
        <button className="rounded-lg bg-[#1259bd] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0e4a9a]">＋ เพิ่มบริษัท</button>
      </form>
      <table className="w-full border border-gray-200 text-sm">
        <thead className="bg-[#eef4fd]">
          <tr>
            <th className={`${TH} w-28`}>รหัส</th>
            <th className={TH}>ชื่อบริษัท/องค์กร</th>
            <th className={`${TH} w-44`}>สถานะ</th>
            <th className={`${TH} w-20`}></th>
          </tr>
        </thead>
        <tbody>
          {draft.companies.map((c, idx) => {
            const inUse = usedIds.includes(c.id);
            return (
              <tr key={idx}>
                <td className={`${TD} font-mono text-xs text-gray-500`}>{c.id}</td>
                <td className={TD}>
                  <input
                    value={c.name}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        companies: d.companies.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                      }))
                    }
                    className={IN}
                  />
                </td>
                <td className={`${TD} text-xs`}>
                  {inUse ? (
                    <span className="text-emerald-600">มีลูกค้า/คิวผูกอยู่</span>
                  ) : (
                    <span className="text-gray-400">ยังไม่ใช้งาน</span>
                  )}
                </td>
                <td className={`${TD} text-center`}>
                  <DelBtn
                    disabled={inUse}
                    title={inUse ? "มีข้อมูลผูกอยู่ — ลบไม่ได้" : "ลบ"}
                    onClick={() =>
                      setDraft((d) => ({ ...d, companies: d.companies.filter((_, i) => i !== idx) }))
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- แพ็กเกจ ---------- */
function PackagesTab({
  draft,
  setDraft,
  usedCodes,
}: {
  draft: MappingConfig;
  setDraft: SetDraft;
  usedCodes: string[];
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const c = code.trim();
          const n = name.trim();
          if (!c || !n || draft.packageMeta.some((p) => p.code === c)) return;
          setDraft((d) => ({
            ...d,
            packageMeta: [...d.packageMeta, { code: c, name: n, price: 0, hasEkg: false }],
            packages: { ...d.packages, [c]: [] },
          }));
          setCode("");
          setName("");
        }}
        className="mb-3 flex gap-2"
      >
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="รหัส เช่น CU-VIP" className="w-28 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 font-mono text-sm" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ชื่อแพ็กเกจ" className="w-72 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-3 py-1.5 text-sm" />
        <button className="rounded-lg bg-[#1259bd] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0e4a9a]">＋ เพิ่มแพ็กเกจ</button>
      </form>
      <table className="w-full border border-gray-200 text-sm">
        <thead className="bg-[#eef4fd]">
          <tr>
            <th className={`${TH} w-24`}>รหัส</th>
            <th className={TH}>ชื่อแพ็กเกจ</th>
            <th className={`${TH} w-28`}>ราคา (บาท)</th>
            <th className={`${TH} w-24`}>มี EKG</th>
            <th className={`${TH} w-32`}>รายการตรวจ</th>
            <th className={`${TH} w-20`}></th>
          </tr>
        </thead>
        <tbody>
          {draft.packageMeta.map((p, idx) => {
            const inUse = usedCodes.includes(p.code);
            return (
              <tr key={idx}>
                <td className={`${TD} font-mono text-xs text-gray-500`}>{p.code}</td>
                <td className={TD}>
                  <input
                    value={p.name}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        packageMeta: d.packageMeta.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                      }))
                    }
                    className={IN}
                  />
                </td>
                <td className={TD}>
                  <input
                    type="number"
                    value={p.price}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        packageMeta: d.packageMeta.map((x, i) =>
                          i === idx ? { ...x, price: Number(e.target.value) } : x
                        ),
                      }))
                    }
                    className={`${IN} font-mono text-xs`}
                  />
                </td>
                <td className={`${TD} text-center`}>
                  <input
                    type="checkbox"
                    checked={p.hasEkg}
                    onChange={() =>
                      setDraft((d) => ({
                        ...d,
                        packageMeta: d.packageMeta.map((x, i) =>
                          i === idx ? { ...x, hasEkg: !x.hasEkg } : x
                        ),
                      }))
                    }
                    className="h-4 w-4 accent-teal-700"
                    aria-label={`แพ็กเกจ ${p.code} มี EKG`}
                  />
                </td>
                <td className={`${TD} text-center text-xs text-gray-500`}>
                  {(draft.packages[p.code] ?? []).length} รายการ{" "}
                  <Link href="/mapping" className="text-teal-700 underline">
                    เลือก
                  </Link>
                </td>
                <td className={`${TD} text-center`}>
                  <DelBtn
                    disabled={inUse}
                    title={inUse ? "มีคิวตรวจใช้อยู่ — ลบไม่ได้" : "ลบ"}
                    onClick={() =>
                      setDraft((d) => {
                        if (inUse) return d;
                        const pk = { ...d.packages };
                        delete pk[p.code];
                        return { ...d, packageMeta: d.packageMeta.filter((_, i) => i !== idx), packages: pk };
                      })
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
