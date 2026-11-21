"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { getAllPackages, generateResults } from "@/lib/data";
import {
  applyMapping,
  buildQueryPreview,
  defaultMapping,
  refTextOf,
  type MappingConfig,
  type MappingItem,
} from "@/lib/mapping";
import { useCheckup } from "@/lib/store";
import { FlagTag } from "@/components/StepBadge";

export default function MappingPage() {
  const { config, setConfig } = useCheckup();
  const [draft, setDraft] = useState<MappingConfig>(config);
  const [testMsg, setTestMsg] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [previewPkg, setPreviewPkg] = useState("PKG-B");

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
          misTable: "lab_result",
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
      setSavedMsg("⚠️ บันทึกไม่ได้: รายการที่เพิ่มเองต้องระบุทั้ง “ชื่อรายการ” และ “MIS column”");
      return;
    }
    if (dupKeys.length) {
      setSavedMsg(`⚠️ บันทึกไม่ได้: ชื่อรายการซ้ำ — ${[...new Set(dupKeys)].join(", ")}`);
      return;
    }
    setConfig(draft);
    setSavedMsg("บันทึกแล้ว — การ sync ครั้งถัดไปจะใช้โครงสร้างนี้");
  }

  function togglePkgItem(pkgId: string, key: string) {
    setDraft((d) => {
      const cur = d.packages[pkgId] ?? [];
      return {
        ...d,
        packages: {
          ...d.packages,
          [pkgId]: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key],
        },
      };
    });
  }

  const preview = useMemo(() => {
    // แพ็กเกจเพิ่มเองไม่มี groups ใน seed — สร้างจากสมาชิกที่เลือกไว้ใน mapping ④
    const memberKeys = draft.packages[previewPkg] ?? [];
    const groupsForPreview = [
      ...new Set(draft.items.filter((i) => memberKeys.includes(i.key)).map((i) => i.group)),
    ];
    const base = applyMapping(
      generateResults("mapping-preview:" + previewPkg, previewPkg, groupsForPreview),
      draft
    );
    // รายการที่เพิ่มเองยังไม่มีแหล่งข้อมูลจำลอง — แสดงเป็นแถวรอข้อมูลจริงจาก MIS
    const customs = draft.items
      .filter((i) => i.custom && i.enabled && i.key.trim())
      .map((i) => ({
        group: i.group,
        item: i.key,
        value: "(รอข้อมูลจริงจาก MIS)",
        unit: i.unit,
        ref: refTextOf(i),
        flag: "normal" as const,
      }));
    return [...base, ...customs];
  }, [draft, previewPkg]);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">ตั้งค่าโครงสร้างดึงข้อมูลจาก MIS</h1>
          <p className="text-sm text-gray-500">
            กำหนดว่าแต่ละช่องในใบตรวจสุขภาพดึงจาก table/column ไหนของ MIS + เกณฑ์ปกติ +
            การจัด package — sync และรายงานจะใช้โครงสร้างนี้ (ต่อ รพ. ใหม่ก็ตั้งค่าหน้านี้ ไม่ต้องแก้โค้ด)
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setDraft(defaultMapping());
              setSavedMsg("");
            }}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            คืนค่าตั้งต้น
          </button>
          <button
            onClick={saveConfig}
            disabled={!dirty}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-gray-300"
          >
            💾 บันทึกโครงสร้าง
          </button>
        </div>
      </div>
      {dirty && (
        <div className="mt-3 rounded-lg bg-amber-50 px-4 py-2 text-xs text-amber-700">
          มีการแก้ที่ยังไม่บันทึก — กด “บันทึกโครงสร้าง” เพื่อให้ sync ใช้ค่าใหม่
        </div>
      )}
      {savedMsg && (
        <div className="mt-3 rounded-lg bg-emerald-50 px-4 py-2 text-xs text-emerald-700">{savedMsg}</div>
      )}

      {/* 1) การเชื่อมต่อ MIS */}
      <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-700">① การเชื่อมต่อ MIS (intranet)</h2>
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
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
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
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="text-xs text-gray-600">
            Database / path
            <input
              value={draft.connection.database}
              onChange={(e) =>
                setDraft((d) => ({ ...d, connection: { ...d.connection, database: e.target.value } }))
              }
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 font-mono text-sm"
            />
          </label>
          <label className="text-xs text-gray-600">
            หมายเหตุ / สิทธิ์การเข้าถึง
            <input
              value={draft.connection.note}
              onChange={(e) =>
                setDraft((d) => ({ ...d, connection: { ...d.connection, note: e.target.value } }))
              }
              className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
            />
          </label>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={() =>
              setTestMsg(
                `เชื่อมต่อสำเร็จ (mock) — พบตาราง visit, lab_result, order_result_text ที่ ${draft.connection.host}`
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
      <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-2 text-sm font-semibold text-gray-700">
          ② โครงสร้างการดึงที่ระบบจะสร้างจาก mapping นี้
        </h2>
        <pre className="overflow-x-auto rounded-lg bg-gray-900 p-4 text-[11px] leading-5 text-emerald-300">
          {buildQueryPreview(draft)}
        </pre>
      </section>

      {/* 3) ตาราง mapping รายการตรวจ */}
      <section className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
          <span className="text-sm font-semibold text-gray-700">
            ③ Mapping รายการตรวจ → ฟิลด์ฝั่ง MIS ({draft.items.filter((i) => i.enabled).length}/
            {draft.items.length} รายการเปิดใช้)
          </span>
          <button
            onClick={addItem}
            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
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
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="px-3 py-2">ใช้</th>
                <th className="px-2 py-2">กลุ่มในรายงาน</th>
                <th className="px-2 py-2">รายการ (ในใบรายงาน)</th>
                <th className="px-2 py-2">MIS table</th>
                <th className="px-2 py-2">MIS column</th>
                <th className="px-2 py-2">หน่วย</th>
                <th className="px-2 py-2">เกณฑ์ต่ำ–สูง</th>
                <th className="px-2 py-2">แปลงค่า</th>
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
                      <input
                        value={it.misTable}
                        onChange={(e) => up({ misTable: e.target.value })}
                        className="w-32 rounded border border-gray-200 px-1.5 py-1 font-mono"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={it.misColumn}
                        placeholder="เช่น vit_d"
                        onChange={(e) => up({ misColumn: e.target.value })}
                        className="w-28 rounded border border-gray-200 px-1.5 py-1 font-mono"
                      />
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
                        <span className="flex items-center gap-1">
                          <input
                            type="number"
                            value={it.lo ?? ""}
                            placeholder="—"
                            onChange={(e) => up({ lo: e.target.value === "" ? null : Number(e.target.value) })}
                            className="w-16 rounded border border-gray-200 px-1.5 py-1"
                          />
                          –
                          <input
                            type="number"
                            value={it.hi ?? ""}
                            placeholder="—"
                            onChange={(e) => up({ hi: e.target.value === "" ? null : Number(e.target.value) })}
                            className="w-16 rounded border border-gray-200 px-1.5 py-1"
                          />
                        </span>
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
      <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-700">
          ④ โครงสร้าง Package — รายการตรวจที่อยู่ในแต่ละแพ็กเกจ
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {getAllPackages().map((p) => (
            <div key={p.id} className="rounded-lg border border-gray-200 p-3">
              <div className="mb-2 text-xs font-semibold text-gray-700">{p.name}</div>
              <div className="flex flex-wrap gap-1">
                {draft.items
                  .filter((i) => i.enabled && i.key.trim())
                  .map((i) => {
                    const on = (draft.packages[p.id] ?? []).includes(i.key);
                    return (
                      <button
                        key={i.key}
                        onClick={() => togglePkgItem(p.id, i.key)}
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          on
                            ? "bg-teal-100 font-semibold text-teal-800"
                            : "bg-gray-100 text-gray-400 hover:bg-gray-200"
                        }`}
                      >
                        {i.key}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5) Preview ผลลัพธ์หลัง mapping */}
      <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-700">
            ⑤ ตัวอย่างผลลัพธ์หลังผ่าน mapping (ข้อมูลสมมติ)
          </h2>
          <select
            value={previewPkg}
            onChange={(e) => setPreviewPkg(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1 text-xs"
          >
            {getAllPackages().map((p) => (
              <option key={p.id} value={p.id}>
                {p.short}
              </option>
            ))}
          </select>
        </div>
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-left text-gray-500">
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
