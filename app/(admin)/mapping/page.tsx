"use client";

import { Ico } from "@/components/Icons";
import PageHeader from "@/components/PageHeader";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PACKAGES, generateResults, type Sex } from "@/lib/data";
import {
  applyMapping,
  buildQueryPreview,
  defaultMapping,
  hasFemaleRange,
  MIS_READABLE,
  MIS_SOURCES,
  refTextOf,
  type MappingConfig,
  type MappingItem,
} from "@/lib/mapping";
import { useCheckup } from "@/lib/store";
import { FlagTag } from "@/components/StepBadge";

export default function MappingPage() {
  const { config, setConfig, txns } = useCheckup();
  // แพ็กเกจที่มีคิวตรวจอ้างถึง — ลบไม่ได้ (ไม่งั้นรายงานเก่าหาแพ็กเกจไม่เจอ)
  const usedPkgCodes = useMemo(() => new Set(txns.map((t) => t.packageId)), [txns]);
  const [newPkg, setNewPkg] = useState<{ code: string; name: string; copyFrom: string } | null>(null);
  const [draft, setDraft] = useState<MappingConfig>(config);
  const [testMsg, setTestMsg] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [previewPkg, setPreviewPkg] = useState(() => config.packageMeta[0]?.code ?? "");
  // แถวที่กด "แยกชาย/หญิง" แล้วแต่ยังไม่ได้กรอกเกณฑ์หญิง (กรอกแล้วจะแยกถาวรจากค่าใน draft)
  const [splitOpen, setSplitOpen] = useState<Set<number>>(new Set());

  // config ถูกโหลดจาก localStorage หลัง mount — รีเฟรช draft ตาม ไม่งั้นหน้าที่เปิดค้าง
  // หรือ reload จะแสดงค่าตั้งต้นแทนค่าที่บันทึกไว้
  const lastConfig = useRef(config);
  useEffect(() => {
    if (lastConfig.current !== config) {
      lastConfig.current = config;
      setDraft(config);
    }
  }, [config]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(config);

  function addItem() {
    setDraft((d) => ({
      ...d,
      items: [
        ...d.items,
        {
          key: "",
          group: "กลุ่มใหม่",
          unit: "",
          lo: null,
          hi: null,
          textItem: false,
          misTable: "lab",
          misColumn: "",
          transform: "raw",
          enabled: true,
          custom: true,
        },
      ],
    }));
  }

  function removeItem(idx: number) {
    setDraft((d) => {
      const target = d.items[idx];
      if (!target?.custom) return d;
      const key = target.key;
      return {
        ...d,
        items: d.items.filter((_, i) => i !== idx),
        packages: Object.fromEntries(
          Object.entries(d.packages).map(([pid, keys]) => [pid, keys.filter((k) => k !== key)])
        ),
      };
    });
  }

  function saveConfig() {
    // ตรวจความครบถ้วนของรายการที่เพิ่มเองก่อนบันทึก
    const bad = draft.items.filter(
      (i) => i.custom && (!i.key.trim() || !i.misColumn.trim())
    );
    const dupKeys = draft.items
      .map((i) => i.key.trim())
      .filter((k, idx, arr) => k !== "" && arr.indexOf(k) !== idx);
    if (bad.length) {
      setSavedMsg("บันทึกไม่ได้: รายการที่เพิ่มเองต้องระบุทั้ง “ชื่อรายการ” และ “MIS column”");
      return;
    }
    if (dupKeys.length) {
      setSavedMsg(`บันทึกไม่ได้: ชื่อรายการซ้ำ — ${[...new Set(dupKeys)].join(", ")}`);
      return;
    }
    setConfig(draft);
    setSavedMsg("บันทึกแล้ว — การ sync ครั้งถัดไปจะใช้โครงสร้างนี้");
  }

  // ④ เพิ่ม/ลดรายการตรวจในแพ็กเกจ — keys เป็นชื่อรายการ (หรือทั้งกลุ่ม)
  function addPkgItems(pkgId: string, keys: string[]) {
    setDraft((d) => {
      const cur = d.packages[pkgId] ?? [];
      return { ...d, packages: { ...d.packages, [pkgId]: [...cur, ...keys.filter((k) => !cur.includes(k))] } };
    });
  }
  // ④ สร้าง / แก้ชื่อ / ลบแพ็กเกจ (เก็บใน draft — มีผลเมื่อกดบันทึกโครงสร้าง)
  function suggestPkgCode(d: MappingConfig): string {
    for (let c = 65; c <= 90; c++) {
      const code = `CU-NEW-${String.fromCharCode(c)}`;
      if (!d.packageMeta.some((p) => p.code === code)) return code;
    }
    return `CU-NEW-${d.packageMeta.length + 1}`;
  }
  function createPackage() {
    if (!newPkg) return;
    const code = newPkg.code.trim().toUpperCase();
    const name = newPkg.name.trim();
    if (!code || !name) return setSavedMsg("สร้างแพ็กเกจ: ต้องระบุทั้งรหัสและชื่อ");
    if (draft.packageMeta.some((p) => p.code === code)) return setSavedMsg(`รหัส ${code} มีอยู่แล้ว`);
    setDraft((d) => ({
      ...d,
      packageMeta: [...d.packageMeta, { code, name, price: 0, hasEkg: false }],
      packages: { ...d.packages, [code]: newPkg.copyFrom ? [...(d.packages[newPkg.copyFrom] ?? [])] : [] },
    }));
    setNewPkg(null);
    setSavedMsg("");
  }
  function renamePackage(code: string, name: string) {
    setDraft((d) => ({ ...d, packageMeta: d.packageMeta.map((p) => (p.code === code ? { ...p, name } : p)) }));
  }
  function deletePackage(code: string) {
    if (usedPkgCodes.has(code)) return;
    if (!window.confirm(`ลบแพ็กเกจ ${code}? (มีผลเมื่อกดบันทึกโครงสร้าง)`)) return;
    setDraft((d) => {
      const pk = { ...d.packages };
      delete pk[code];
      return { ...d, packageMeta: d.packageMeta.filter((p) => p.code !== code), packages: pk };
    });
    if (previewPkg === code) setPreviewPkg(draft.packageMeta.find((p) => p.code !== code)?.code ?? "");
  }

  function removePkgItems(pkgId: string, keys: string[]) {
    setDraft((d) => ({
      ...d,
      packages: { ...d.packages, [pkgId]: (d.packages[pkgId] ?? []).filter((k) => !keys.includes(k)) },
    }));
  }

  // แพ็กเกจเฉพาะเพศ (Gold/Rose Gold ฯลฯ) ใช้เพศนั้น — แพ็กเกจทั่วไปให้เลือกเองได้
  const pkgSex = PACKAGES.find((p) => p.id === previewPkg)?.sex;
  const [previewSexPick, setPreviewSexPick] = useState<Sex>("ชาย");
  const previewSex: Sex = pkgSex ?? previewSexPick;

  const preview = useMemo(() => {
    // แพ็กเกจเพิ่มเองไม่มี groups ใน seed — สร้างจากสมาชิกที่เลือกไว้ใน mapping ④
    const memberKeys = draft.packages[previewPkg] ?? [];
    const groupsForPreview = [
      ...new Set(draft.items.filter((i) => memberKeys.includes(i.key)).map((i) => i.group)),
    ];
    const base = applyMapping(
      generateResults("mapping-preview:" + previewPkg, previewPkg, groupsForPreview, previewSex)
        .filter((r) => memberKeys.includes(r.item)),
      draft,
      previewSex
    );
    // รายการที่เพิ่มเองยังไม่มีแหล่งข้อมูลจำลอง — แสดงเป็นแถวรอข้อมูลจริงจาก MIS
    const customs = draft.items
      .filter((i) => i.custom && i.enabled && i.key.trim() && memberKeys.includes(i.key))
      .map((i) => ({
        group: i.group,
        item: i.key,
        value: "(รอข้อมูลจริงจาก MIS)",
        unit: i.unit,
        ref: refTextOf(i, previewSex),
        flag: "normal" as const,
      }));
    return [...base, ...customs];
  }, [draft, previewPkg, previewSex]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        icon="plug"
        tone="violet"
        title="ตั้งค่าโครงสร้างดึงข้อมูลจาก MIS"
        subtitle="กำหนดว่าแต่ละช่องในใบตรวจดึงจากตาราง/ช่องไหนของ MISW + เกณฑ์ปกติ + การจัด package — ต่อ รพ. ใหม่ก็ตั้งค่าหน้านี้ ไม่ต้องแก้โค้ด"
        actions={
          <>
            <button
              onClick={() => {
                setDraft(defaultMapping());
                setSavedMsg("");
              }}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-[#eef4fd]"
            >
              คืนค่าตั้งต้น
            </button>
            <button
              onClick={saveConfig}
              disabled={!dirty}
              className="rounded-xl bg-[#1259bd] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-700/25 hover:bg-[#0e4a9a] disabled:bg-gray-300 disabled:shadow-none"
            >
              บันทึกโครงสร้าง
            </button>
          </>
        }
      />
      {dirty && (
        <div className="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-700">
          มีการแก้ที่ยังไม่บันทึก — กด “บันทึกโครงสร้าง” เพื่อให้ sync ใช้ค่าใหม่
        </div>
      )}
      {savedMsg && (
        <div className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-xs text-emerald-700">{savedMsg}</div>
      )}

      {/* 1) การเชื่อมต่อ MIS */}
      <section className="mt-6 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm p-5">
        <h2 className="mb-3 text-base font-extrabold text-[#0e4a9a]">① การเชื่อมต่อ MIS (intranet)</h2>
        <div className="grid gap-3 md:grid-cols-4">
          <label className="text-xs text-gray-600">
            วิธีดึง
            <select
              value={draft.connection.type}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  connection: { ...d.connection, type: e.target.value as typeof d.connection.type },
                }))
              }
              className="mt-1 w-full rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-2 py-1.5 text-sm"
            >
              <option value="mysql">MySQL read-only (query ตรง)</option>
              <option value="api">REST API (pull)</option>
              <option value="file">ไฟล์ export (shared folder)</option>
            </select>
          </label>
          <label className="text-xs text-gray-600">
            Host / IP ใน LAN
            <input
              value={draft.connection.host}
              onChange={(e) =>
                setDraft((d) => ({ ...d, connection: { ...d.connection, host: e.target.value } }))
              }
              className="mt-1 w-full rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-2 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="text-xs text-gray-600">
            Database / path
            <input
              value={draft.connection.database}
              onChange={(e) =>
                setDraft((d) => ({ ...d, connection: { ...d.connection, database: e.target.value } }))
              }
              className="mt-1 w-full rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-2 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="text-xs text-gray-600">
            หมายเหตุ / สิทธิ์การเข้าถึง
            <input
              value={draft.connection.note}
              onChange={(e) =>
                setDraft((d) => ({ ...d, connection: { ...d.connection, note: e.target.value } }))
              }
              className="mt-1 w-full rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-2 py-1.5 text-sm"
            />
          </label>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={() =>
              setTestMsg(
                `เชื่อมต่อสำเร็จ (mock) — พบตาราง reg, mis, lab, labx, preord_ad, preo ที่ ${draft.connection.host}`
              )
            }
            className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700"
          >
            ทดสอบการเชื่อมต่อ
          </button>
          {testMsg && <span className="text-xs text-emerald-700">{testMsg}</span>}
        </div>
      </section>

      {/* 2) โครงสร้างดึง (query preview) */}
      <section className="mt-6 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm p-5">
        <h2 className="mb-2 text-base font-extrabold text-[#0e4a9a]">
          ② โครงสร้างการดึงที่ระบบจะสร้างจาก mapping นี้
        </h2>
        <pre className="overflow-x-auto rounded-lg bg-gray-900 p-4 text-[11px] leading-5 text-emerald-300">
          {buildQueryPreview(draft)}
        </pre>
      </section>

      {/* 3) ตาราง mapping รายการตรวจ */}
      <section className="mt-6 overflow-hidden rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
          <span className="text-sm font-semibold text-gray-700">
            ③ Mapping รายการตรวจ → ตำแหน่งใน MISW ({draft.items.filter((i) => i.enabled).length}/
            {draft.items.length} รายการเปิดใช้)
          </span>
          <button
            onClick={addItem}
            className="rounded-xl bg-[#1259bd] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0e4a9a]"
          >
            ＋ เพิ่มรายการ mapping
          </button>
        </div>

        {/* master data จัดการที่หน้า /master — ที่นี่แค่เลือกใช้ */}
        <div className="border-b border-gray-100 bg-gray-50/70 px-5 py-2 text-xs text-gray-500">
          หน่วยวัด / กลุ่มตรวจ / แพทย์ / บริษัท / แพ็กเกจ = master data กลาง —{" "}
          <Link href="/master" className="font-semibold text-teal-700 underline">
            จัดการได้ที่เมนู Master Data
          </Link>{" "}
          คอลัมน์ “หน่วย” และ “กลุ่ม” ด้านล่างเป็น dropdown ที่ดึงจาก master เท่านั้น
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#eef4fd] text-left text-gray-500">
              <tr>
                <th className="px-3 py-2">ใช้</th>
                <th className="px-2 py-2">กลุ่มในรายงาน</th>
                <th className="px-2 py-2">รายการ (ในใบรายงาน)</th>
                <th className="px-2 py-2">ตาราง MISW</th>
                <th className="px-2 py-2" title="reg: ชื่อช่อง · lab: รหัสย่อยใน lab.lst = labx.code (เช่น BUN หรือ L01:BUN) · radlbl: รหัส X-ray">
                  ช่อง / รหัส
                </th>
                <th className="px-2 py-2">หน่วย</th>
                <th className="px-2 py-2">เกณฑ์ปกติ (ต่ำ–สูง)</th>
                <th className="px-2 py-2">แปลงค่า</th>
                <th className="px-2 py-2" title="ผลออกช้า (เช่น Pap smear) — เริ่มใบประเมินได้โดยไม่ต้องรอ แล้วออกฉบับเพิ่มเติมภายหลัง">
                  ตามมาทีหลังได้
                </th>
                <th className="px-2 py-2">ลบ</th>
              </tr>
            </thead>
            <tbody>
              {draft.items.map((it, idx) => {
                // แก้ไขรายแถวด้วย index — รายการใหม่ยังไม่มีชื่อ จึงใช้ key เป็นตัวชี้ไม่ได้
                const up = (patch: Partial<MappingItem>) =>
                  setDraft((d) => ({
                    ...d,
                    items: d.items.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                  }));
                return (
                  <tr key={idx} className={`border-t border-gray-50 ${it.enabled ? "" : "opacity-40"}`}>
                    <td className="px-3 py-1.5">
                      <input
                        type="checkbox"
                        checked={it.enabled}
                        onChange={() => up({ enabled: !it.enabled })}
                        className="h-3.5 w-3.5 accent-teal-700"
                        aria-label={`เปิดใช้ ${it.key || "รายการใหม่"}`}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={it.group}
                        onChange={(e) => up({ group: e.target.value })}
                        className="w-28 rounded border border-gray-200 px-1.5 py-1"
                      >
                        {!draft.groups.includes(it.group) && (
                          <option value={it.group}>{it.group} (นอก master)</option>
                        )}
                        {draft.groups.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5 font-medium text-gray-800">
                      {it.custom ? (
                        <input
                          value={it.key}
                          placeholder="ชื่อในใบรายงาน เช่น Vitamin D"
                          onChange={(e) => up({ key: e.target.value })}
                          className="w-40 rounded border border-teal-300 bg-teal-50/40 px-1.5 py-1"
                        />
                      ) : (
                        it.key
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={it.misTable}
                        onChange={(e) => {
                          const src = MIS_SOURCES.find((x) => x.table === e.target.value);
                          up({ misTable: e.target.value, misColumn: src?.columns?.[0]?.value ?? it.misColumn });
                        }}
                        title={MIS_SOURCES.find((x) => x.table === it.misTable)?.hint}
                        className={`w-36 rounded border px-1.5 py-1 ${
                          MIS_READABLE.has(it.misTable) ? "border-gray-200" : "border-amber-300 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {!MIS_SOURCES.some((x) => x.table === it.misTable) && <option value={it.misTable}>{it.misTable}</option>}
                        {MIS_SOURCES.map((x) => (
                          <option key={x.table} value={x.table}>
                            {x.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      {MIS_SOURCES.find((x) => x.table === it.misTable)?.columns ? (
                        <select
                          value={it.misColumn}
                          onChange={(e) => up({ misColumn: e.target.value })}
                          className="w-28 rounded border border-gray-200 px-1.5 py-1 font-mono"
                        >
                          {MIS_SOURCES.find((x) => x.table === it.misTable)!.columns!.map((c) => (
                            <option key={c.value} value={c.value} title={c.label}>
                              {c.value}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          value={it.misColumn}
                          placeholder={it.misTable === "lab" ? "เช่น BUN หรือ L01:BUN" : ""}
                          title={MIS_SOURCES.find((x) => x.table === it.misTable)?.hint}
                          onChange={(e) => up({ misColumn: e.target.value })}
                          className="w-28 rounded border border-gray-200 px-1.5 py-1 font-mono"
                        />
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={it.unit}
                        onChange={(e) => up({ unit: e.target.value })}
                        className="w-24 rounded border border-gray-200 px-1.5 py-1"
                        title={draft.units.find((u) => u.code === it.unit)?.th}
                      >
                        {!draft.units.some((u) => u.code === it.unit) && (
                          <option value={it.unit}>{it.unit} (นอก master)</option>
                        )}
                        {draft.units.map((u) => (
                          <option key={u.code} value={u.code}>
                            {u.code === "" ? "(ไม่มีหน่วย)" : u.code}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      {it.textItem ? (
                        <span className="text-gray-400">ข้อความ ({refTextOf(it)})</span>
                      ) : (
                        (() => {
                          const split = hasFemaleRange(it) || splitOpen.has(idx);
                          const num = (v: string) => (v === "" ? null : Number(v));
                          const box = "w-16 rounded border px-1.5 py-1";
                          // ป้ายบอกเพศหน้าช่องเกณฑ์ — อ่านได้ทันทีว่าแถวไหนของใคร
                          const tag = (label: string, cls: string) => (
                            <span className={`w-12 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-semibold ${cls}`}>{label}</span>
                          );
                          return (
                            <span className="flex flex-col gap-1">
                              <span className="flex items-center gap-1">
                                {split ? tag("ชาย", "bg-sky-100 text-sky-800") : tag("ทุกเพศ", "bg-gray-100 text-gray-600")}
                                <input type="number" value={it.lo ?? ""} placeholder="—" aria-label={`เกณฑ์ต่ำ${split ? " (ชาย)" : ""} ${it.key}`}
                                  onChange={(e) => up({ lo: num(e.target.value) })} className={`${box} border-gray-200`} />
                                –
                                <input type="number" value={it.hi ?? ""} placeholder="—" aria-label={`เกณฑ์สูง${split ? " (ชาย)" : ""} ${it.key}`}
                                  onChange={(e) => up({ hi: num(e.target.value) })} className={`${box} border-gray-200`} />
                                {!split && (
                                  <button
                                    onClick={() => setSplitOpen((o) => new Set(o).add(idx))}
                                    className="ml-1 whitespace-nowrap text-[10px] text-gray-400 underline hover:text-teal-700"
                                  >
                                    แยกชาย/หญิง
                                  </button>
                                )}
                              </span>
                              {split && (
                                <span className="flex items-center gap-1">
                                  {tag("หญิง", "bg-pink-100 text-pink-800")}
                                  <input type="number" value={it.loF ?? ""} placeholder="—" aria-label={`เกณฑ์ต่ำ (หญิง) ${it.key}`}
                                    onChange={(e) => up({ loF: num(e.target.value) })} className={`${box} border-pink-200`} />
                                  –
                                  <input type="number" value={it.hiF ?? ""} placeholder="—" aria-label={`เกณฑ์สูง (หญิง) ${it.key}`}
                                    onChange={(e) => up({ hiF: num(e.target.value) })} className={`${box} border-pink-200`} />
                                  <button
                                    onClick={() => {
                                      up({ loF: null, hiF: null });
                                      setSplitOpen((o) => {
                                        const n = new Set(o);
                                        n.delete(idx);
                                        return n;
                                      });
                                    }}
                                    title="ใช้เกณฑ์เดียวกันทุกเพศ"
                                    className="ml-1 whitespace-nowrap text-[10px] text-gray-400 underline hover:text-red-600"
                                  >
                                    รวมเป็นเกณฑ์เดียว
                                  </button>
                                </span>
                              )}
                            </span>
                          );
                        })()
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={it.transform}
                        onChange={(e) => up({ transform: e.target.value as MappingItem["transform"] })}
                        className="rounded border border-gray-200 px-1.5 py-1"
                      >
                        <option value="raw">raw</option>
                        <option value="code_text">code→ข้อความ</option>
                        <option value="div10">÷10</option>
                        <option value="mul10">×10</option>
                      </select>
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={!!it.late}
                        onChange={() => up({ late: !it.late })}
                        className="h-3.5 w-3.5 accent-amber-600"
                        aria-label={`${it.key || "รายการใหม่"} ผลตามมาทีหลังได้`}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      {it.custom && (
                        <button
                          onClick={() => removeItem(idx)}
                          className="rounded px-1.5 py-0.5 text-xs text-red-500 hover:bg-red-50"
                          aria-label="ลบรายการ"
                        >
                          ✕
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4) โครงสร้าง package */}
      <section className="mt-6 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm p-5">
        <h2 className="text-base font-extrabold text-[#0e4a9a]">
          ④ โครงสร้าง Package — รายการตรวจที่อยู่ในแต่ละแพ็กเกจ
        </h2>
        <p className="mb-3 mt-1 text-xs text-gray-500">
          สร้างแพ็กเกจใหม่ได้ที่การ์ดสุดท้าย · แก้ชื่อที่หัวการ์ด · กด ✕ เอารายการออก · “+ เพิ่มรายการตรวจ” เพิ่มทีละรายการหรือทั้งกลุ่ม · เสร็จแล้วกด “บันทึกโครงสร้าง” ด้านบน
        </p>
        <div className="grid gap-4 lg:grid-cols-3">
          {draft.packageMeta.map((pm) => {
            const p = { id: pm.code, name: pm.name };
            const inUse = usedPkgCodes.has(p.id);
            const active = draft.items.filter((i) => i.enabled && i.key.trim());
            const members = draft.packages[p.id] ?? [];
            const inPkg = active.filter((i) => members.includes(i.key));
            const notIn = active.filter((i) => !members.includes(i.key));
            const groupsOf = (list: typeof active) => [...new Set(list.map((i) => i.group))];
            return (
              <div key={p.id} className="flex flex-col rounded-lg border border-gray-200">
                <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
                  <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500">{p.id}</span>
                  <input
                    value={p.name}
                    onChange={(e) => renamePackage(p.id, e.target.value)}
                    aria-label={`ชื่อแพ็กเกจ ${p.id}`}
                    className="min-w-0 flex-1 rounded border border-transparent px-1 py-0.5 text-xs font-semibold text-gray-700 hover:border-gray-200 focus:border-teal-400 focus:outline-none"
                  />
                  <span className="shrink-0 rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                    {inPkg.length}
                  </span>
                  <button
                    onClick={() => deletePackage(p.id)}
                    disabled={inUse}
                    title={inUse ? "มีคิวตรวจใช้แพ็กเกจนี้อยู่ — ลบไม่ได้" : "ลบแพ็กเกจ"}
                    aria-label={`ลบแพ็กเกจ ${p.id}`}
                    className="shrink-0 rounded px-1 text-xs text-gray-300 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-300"
                  >
                    <Ico name="trash" />
                  </button>
                </div>

                <div className="flex-1 space-y-2 px-3 py-2">
                  {inPkg.length === 0 && (
                    <div className="py-4 text-center text-xs text-gray-400">ยังไม่มีรายการตรวจในแพ็กเกจนี้</div>
                  )}
                  {groupsOf(inPkg).map((g) => {
                    const items = inPkg.filter((i) => i.group === g);
                    return (
                      <div key={g}>
                        <div className="flex items-center justify-between text-[11px] font-semibold text-gray-500">
                          {g}
                          <button
                            onClick={() => removePkgItems(p.id, items.map((i) => i.key))}
                            className="font-normal text-gray-400 hover:text-red-600"
                            title={`เอากลุ่ม ${g} ออกทั้งกลุ่ม`}
                          >
                            ลบทั้งกลุ่ม
                          </button>
                        </div>
                        <ul className="mt-0.5">
                          {items.map((i) => (
                            <li
                              key={i.key}
                              className="group flex items-center justify-between rounded px-1.5 py-0.5 text-xs hover:bg-gray-50"
                            >
                              <span>{i.key}</span>
                              <button
                                onClick={() => removePkgItems(p.id, [i.key])}
                                aria-label={`เอา ${i.key} ออกจาก ${p.name}`}
                                className="rounded px-1 text-gray-300 hover:bg-red-50 hover:text-red-600"
                              >
                                ✕
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-gray-100 px-3 py-2">
                  <select
                    value=""
                    disabled={notIn.length === 0}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v.startsWith("group:")) {
                        const g = v.slice(6);
                        addPkgItems(p.id, notIn.filter((i) => i.group === g).map((i) => i.key));
                      } else if (v) addPkgItems(p.id, [v]);
                    }}
                    className="w-full rounded-lg border border-dashed border-teal-300 bg-teal-50/40 px-2 py-1.5 text-xs text-teal-800 disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400"
                  >
                    <option value="">{notIn.length ? `+ เพิ่มรายการตรวจ (${notIn.length})` : "ครบทุกรายการแล้ว"}</option>
                    {groupsOf(notIn).map((g) => {
                      const items = notIn.filter((i) => i.group === g);
                      return (
                        <optgroup key={g} label={g}>
                          {items.length > 1 && <option value={`group:${g}`}>ทั้งกลุ่ม {g} ({items.length})</option>}
                          {items.map((i) => (
                            <option key={i.key} value={i.key}>
                              {i.key}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>
              </div>
            );
          })}

          {/* การ์ดสร้างแพ็กเกจใหม่ */}
          {newPkg ? (
            <div className="flex flex-col gap-2 rounded-lg border border-teal-300 bg-teal-50/40 p-3 text-xs">
              <div className="font-semibold text-teal-800">สร้างแพ็กเกจใหม่</div>
              <label className="flex flex-col gap-1">
                รหัส
                <input
                  value={newPkg.code}
                  onChange={(e) => setNewPkg({ ...newPkg, code: e.target.value })}
                  className="rounded border border-gray-300 bg-white px-2 py-1 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                ชื่อแพ็กเกจ
                <input
                  autoFocus
                  value={newPkg.name}
                  onChange={(e) => setNewPkg({ ...newPkg, name: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && createPackage()}
                  placeholder="เช่น Package D — ตรวจสุขภาพก่อนเข้างาน"
                  className="rounded border border-gray-300 bg-white px-2 py-1"
                />
              </label>
              <label className="flex flex-col gap-1">
                เริ่มจาก
                <select
                  value={newPkg.copyFrom}
                  onChange={(e) => setNewPkg({ ...newPkg, copyFrom: e.target.value })}
                  className="rounded border border-gray-300 bg-white px-2 py-1"
                >
                  <option value="">แพ็กเกจว่าง (เลือกรายการเอง)</option>
                  {draft.packageMeta.map((p) => (
                    <option key={p.code} value={p.code}>
                      คัดลอกรายการจาก {p.name} ({(draft.packages[p.code] ?? []).length})
                    </option>
                  ))}
                </select>
              </label>
              <div className="mt-1 flex gap-2">
                <button
                  onClick={createPackage}
                  className="rounded-xl bg-[#1259bd] px-3.5 py-2 font-semibold text-white shadow-sm hover:bg-[#0e4a9a]"
                >
                  ＋ สร้าง
                </button>
                <button onClick={() => setNewPkg(null)} className="rounded-lg px-3 py-1.5 text-gray-500 hover:bg-gray-100">
                  ยกเลิก
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setNewPkg({ code: suggestPkgCode(draft), name: "", copyFrom: "" })}
              className="flex min-h-40 items-center justify-center rounded-lg border-2 border-dashed border-gray-200 text-sm text-gray-400 hover:border-teal-300 hover:bg-teal-50/40 hover:text-teal-700"
            >
              ＋ สร้างแพ็กเกจใหม่
            </button>
          )}
        </div>
      </section>

      {/* 5) Preview ผลลัพธ์หลัง mapping */}
      <section className="mt-6 rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#0e4a9a]">
            ⑤ ตัวอย่างผลลัพธ์หลังผ่าน mapping (ข้อมูลสมมติ)
          </h2>
          <div className="flex items-center gap-2">
            <select
              value={previewPkg}
              onChange={(e) => setPreviewPkg(e.target.value)}
              className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-2 py-1 text-xs"
            >
              {draft.packageMeta.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={previewSex}
              disabled={!!pkgSex}
              onChange={(e) => setPreviewSexPick(e.target.value as Sex)}
              aria-label="เพศของคนไข้ตัวอย่าง"
              title={pkgSex ? "แพ็กเกจนี้กำหนดเพศไว้แล้ว" : "เลือกเพศเพื่อดูเกณฑ์ปกติที่ใช้"}
              className="rounded-[24px] border border-[#e5e7eb] bg-white shadow-sm px-2 py-1 text-xs disabled:bg-gray-50 disabled:text-gray-500"
            >
              <option value="ชาย">ชาย</option>
              <option value="หญิง">หญิง</option>
            </select>
          </div>
        </div>
        <table className="w-full text-xs">
          <thead className="bg-[#eef4fd] text-left text-gray-500">
            <tr>
              <th className="px-3 py-1.5">กลุ่ม</th>
              <th className="px-2 py-1.5">รายการ</th>
              <th className="px-2 py-1.5">ผล</th>
              <th className="px-2 py-1.5">หน่วย</th>
              <th className="px-2 py-1.5">ค่าอ้างอิง (จาก mapping)</th>
            </tr>
          </thead>
          <tbody>
            {preview.map((r) => (
              <tr key={r.item} className="border-t border-gray-50">
                <td className="px-3 py-1.5 text-gray-500">{r.group}</td>
                <td className="px-2 py-1.5">
                  {r.item}
                  <FlagTag flag={r.flag} />
                </td>
                <td
                  className={`px-2 py-1.5 font-mono ${
                    r.flag === "abnormal" ? "font-bold text-red-600" : ""
                  }`}
                >
                  {r.value}
                </td>
                <td className="px-2 py-1.5 text-gray-500">{r.unit}</td>
                <td className="px-2 py-1.5 text-gray-600">{r.ref}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-gray-400">
          แก้เกณฑ์ต่ำ–สูงด้านบนแล้วดูที่นี่: flag จะคำนวณใหม่ทันทีตาม mapping ที่ตั้งไว้
        </p>
      </section>
    </div>
  );
}

