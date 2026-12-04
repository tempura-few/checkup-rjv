"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import MasterDataNav from "@/components/MasterDataNav";
import PageHeader from "@/components/PageHeader";
import type { PreoMapDTO, PreoEntry, PreoLabItem, TopicDTO } from "@/lib/report-template";

const CARD = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const IN = "min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#1259bd]";
const PRIMARY = "inline-flex min-h-10 items-center justify-center rounded-lg bg-[#1259bd] px-3 py-2 text-sm font-semibold text-white hover:bg-[#0e4a9a] disabled:opacity-45";
const SECONDARY = "inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-[#0e4a9a] hover:bg-blue-50 disabled:opacity-45";

type Status = "pending" | "checkup" | "not";
type Filter = Status | "all";
type Decision =
  | { isCheckup: true; topicIds: number[] }
  | { isCheckup: false }
  | { action: "clear" };

const FILTERS: { key: Filter; label: string }[] = [
  { key: "pending", label: "รอจับคู่" },
  { key: "checkup", label: "ตรวจสุขภาพ" },
  { key: "not", label: "ไม่นำเข้าคิว" },
  { key: "all", label: "ทั้งหมด" },
];

const statusLabels = {
  pending: "รอจับคู่",
  checkup: "ตรวจสุขภาพ",
  not: "ไม่นำเข้าคิว",
} satisfies Record<Status, string>;

const statusColors = {
  pending: "bg-amber-50 text-amber-800",
  checkup: "bg-emerald-50 text-emerald-800",
  not: "bg-slate-100 text-slate-700",
} satisfies Record<Status, string>;

function statusOf({ map }: PreoEntry): Status {
  if (!map) return "pending";
  return map.isCheckup ? "checkup" : "not";
}

type TopicOption = Pick<TopicDTO, "id" | "name" | "active">;
type PageData = { rows: PreoEntry[]; topics: TopicOption[] };
type Lookup =
  | { state: "idle" | "searching" }
  | { state: "error"; message: string }
  | { state: "found"; code: string; rows: PreoEntry[] };

export default function PreoMapPage() {
  const [code, setCode] = useState("");
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [data, setData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState<{ name: string; status: Status; addedItems?: number } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const [packages, topics] = await Promise.all([
          fetch("/api/preo-map", { cache: "no-store", signal: controller.signal }),
          fetch("/api/templates", { cache: "no-store", signal: controller.signal }),
        ]);
        const packageData: { rows: PreoEntry[]; error?: string } = await packages.json();
        const topicData: { topics: TopicOption[]; error?: string } = await topics.json();
        if (!packages.ok) throw new Error(packageData.error ?? "โหลดชุดตรวจที่ตั้งค่าแล้วไม่ได้");
        if (!topics.ok) throw new Error(topicData.error ?? "โหลดหัวข้อผลสรุปไม่ได้");
        if (!controller.signal.aborted) {
          setData({ rows: packageData.rows, topics: topicData.topics });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "โหลดข้อมูลไม่ได้");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [loadAttempt]);

  async function findPackage() {
    const query = code.trim();
    if (!query || !data || saving || lookup.state === "searching") return;

    setLookup({ state: "searching" });
    setEditing(null);
    setSaveError("");
    setSaved(null);
    try {
      const params = new URLSearchParams({ code: query });
      const response = await fetch(`/api/preo-map?${params}`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
      const result: { rows: PreoEntry[]; error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "ค้นหาชุดตรวจใน MIS ไม่ได้");
      setLookup({ state: "found", code: query, rows: result.rows });
      if (result.rows.length === 1) setEditing(result.rows[0].preoTxn);
    } catch (error) {
      setLookup({
        state: "error",
        message: error instanceof Error && error.name !== "TimeoutError" ? error.message : "MIS ใช้เวลาตอบนาน กรุณาลองอีกครั้ง",
      });
    }
  }

  async function createTopic(name: string): Promise<number> {
    const response = await fetch("/api/templates", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "saveTopic", name, itemIds: [] }),
    });
    const result: { id?: number; error?: string } = await response.json();
    if (!response.ok || typeof result.id !== "number") {
      throw new Error(result.error ?? "สร้างหัวข้อผลสรุปไม่ได้");
    }
    const topic = { id: result.id, name, active: true };
    setData((current) => current && { ...current, topics: [...current.topics, topic] });
    return topic.id;
  }

  async function save(row: PreoEntry, decision: Decision) {
    if (saving) return;
    setSaving(true);
    setSaveError("");
    setSaved(null);
    try {
      const response = await fetch("/api/preo-map", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          preoTxn: row.preoTxn, preoCode: row.preoCode, ...decision,
        }),
      });
      const result: { map?: PreoMapDTO; addedItems?: number; error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "บันทึกการจับคู่ไม่ได้");
      if (!("action" in decision) && !result.map) throw new Error("ไม่ได้รับข้อมูลการจับคู่หลังบันทึก");
      const { map } = result;
      const updated: PreoEntry = "action" in decision || !map
        ? { ...row, map: null }
        : {
            ...row,
            preoTxn: map.preoTxn,
            preoCode: map.preoCode,
            preoName: map.preoName,
            map,
            missingLabItems: map.isCheckup && row.labItems ? 0 : row.missingLabItems,
          };
      setData((current) => {
        if (!current) return current;
        const otherRows = current.rows.filter((entry) => entry.preoTxn !== row.preoTxn);
        const rows = updated.map ? [...otherRows, updated].sort((a, b) => a.preoTxn - b.preoTxn) : otherRows;
        return { ...current, rows };
      });
      setLookup((current) => current.state === "found"
        ? { ...current, rows: current.rows.map((entry) => entry.preoTxn === row.preoTxn ? updated : entry) }
        : current);
      setEditing(null);
      setSaved({
        name: updated.preoName || updated.preoCode,
        status: statusOf(updated),
        addedItems: map?.isCheckup ? result.addedItems : undefined,
      });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "บันทึกการจับคู่ไม่ได้");
    } finally {
      setSaving(false);
    }
  }

  const rows = data?.rows;
  const counts = useMemo(() => {
    const result = { pending: 0, checkup: 0, not: 0, all: rows?.length ?? 0 };
    for (const row of rows ?? []) result[statusOf(row)]++;
    return result;
  }, [rows]);

  const showingLookup = lookup.state === "found";
  const shown = showingLookup
    ? lookup.rows
    : rows?.filter((row) => filter === "all" || statusOf(row) === filter) ?? [];
  const topics = data?.topics ?? [];
  const topicsById = new Map(topics.map((topic) => [topic.id, topic]));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        icon="plug"
        title="จับคู่ชุดตรวจ"
        subtitle="กรอกรหัสชุดตรวจเพื่อดูรายการจาก MIS และบันทึกการจับคู่"
        actions={<Link href="/templates" className={SECONDARY}>จัดการหัวข้อผลสรุป</Link>}
      />
      <MasterDataNav current="/preo-map" />

      <div className={CARD}>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
          event.preventDefault();
          void findPackage();
        }}>
          <label className="grid w-full min-w-0 gap-1 text-sm font-semibold text-slate-700 sm:max-w-sm">
            รหัสชุดตรวจจาก MIS (preo.code)
            <input
              type="search"
              className={IN}
              value={code}
              maxLength={200}
              required
              disabled={lookup.state === "searching" || saving}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <button type="submit" disabled={!code.trim() || !data || loading || lookup.state === "searching" || saving} className={PRIMARY}>
            {lookup.state === "searching" ? "กำลังค้นจาก MIS…" : "ค้นหาชุดตรวจ"}
          </button>
        </form>
        {lookup.state === "error" && <p role="alert" className="mt-3 text-sm text-red-800">{lookup.message}</p>}
      </div>

      {loadError && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800">
          <span>{loadError}</span>
          <button type="button" className={SECONDARY} onClick={() => { setLoading(true); setLoadError(""); setLoadAttempt((value) => value + 1); }}>ลองโหลดอีกครั้ง</button>
        </div>
      )}
      {loading && <p role="status" className={`${CARD} mt-4 text-sm text-slate-600`}>กำลังโหลดชุดตรวจ…</p>}
      {data && !loading && !loadError && lookup.state !== "searching" && (
        <>
          {saved && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <p role="status">
                บันทึก {saved.name} เป็น “{statusLabels[saved.status]}” แล้ว
                {saved.addedItems !== undefined && (
                  <span className="mt-1 block">
                    {saved.addedItems > 0 ? `เพิ่มเข้าคลัง ${saved.addedItems} รายการ` : "ไม่มีรายการใหม่ที่ต้องเพิ่มเข้าคลัง"}
                  </span>
                )}
              </p>
              {!showingLookup && filter !== saved.status && filter !== "all" && (
                <button type="button" className="font-semibold underline" onClick={() => setFilter(saved.status)}>
                  ดูในกลุ่ม{statusLabels[saved.status]}
                </button>
              )}
            </div>
          )}
          {showingLookup ? (
            <div className="my-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">ผลการค้นหา {lookup.code}</h2>
              <button type="button" className={SECONDARY} disabled={saving} onClick={() => {
                setLookup({ state: "idle" });
                setEditing(null);
                setSaved(null);
              }}>ดูชุดตรวจที่ตั้งค่าแล้ว</button>
            </div>
          ) : (
            <>
              <h2 className="mt-5 text-base font-bold text-slate-900">ชุดตรวจที่ตั้งค่าแล้ว</h2>
              <div role="group" aria-label="กรองสถานะชุดตรวจ" className="my-4 flex flex-wrap gap-2">
                {FILTERS.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    disabled={saving}
                    aria-pressed={filter === key}
                    className={filter === key ? PRIMARY : SECONDARY}
                    onClick={() => setFilter(key)}
                  >
                    {label} <span className="ml-1 tabular-nums">{counts[key]}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {shown.length === 0 ? (
            <p className={`${CARD} text-sm text-slate-600`}>
              {showingLookup ? "ไม่พบรหัสชุดตรวจนี้ใน MIS กรุณาตรวจสอบรหัสแล้วค้นอีกครั้ง" : "ไม่มีชุดตรวจในกลุ่มนี้"}
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {shown.map((row) => {
                const status = statusOf(row);
                const label = row.preoName || row.preoCode || `ชุดตรวจ ${row.preoTxn}`;
                const topicIds = row.map?.topicIds ?? [];
                const isEditing = editing === row.preoTxn;
                return (
                  <li key={row.preoTxn} className="p-4 sm:px-5">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,0.55fr)_auto]">
                      <div>
                        <h2 className="font-semibold text-slate-900">{label}</h2>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {row.preoCode ? `รหัส ${row.preoCode} · ` : ""}เลขอ้างอิง MIS {row.preoTxn}
                        </p>
                      </div>
                      <div>
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusColors[status]}`}>{statusLabels[status]}</span>
                        {topicIds.length > 0 && (
                          <ol aria-label="หัวข้อผลสรุปในชุดตรวจ" className="ml-5 mt-2 list-decimal space-y-0.5 break-words text-sm text-slate-700">
                            {topicIds.map((id) => <li key={id}>{topicsById.get(id)?.name ?? `หัวข้อ #${id}`}</li>)}
                          </ol>
                        )}
                        {row.map?.isCheckup && topicIds.length === 0 && (
                          <p className="mt-1 text-sm text-slate-700">ยังไม่มีหัวข้อผลสรุป</p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-expanded={isEditing}
                        aria-label={`${isEditing ? "ยกเลิก" : status === "pending" ? "ตั้งค่า" : "แก้ไข"} ${label}`}
                        disabled={saving}
                        className={`${SECONDARY} col-start-2 row-start-1 justify-self-end sm:col-start-3`}
                        onClick={() => {
                          setSaveError("");
                          setEditing(isEditing ? null : row.preoTxn);
                        }}
                      >
                        {isEditing ? "ยกเลิก" : status === "pending" ? "ตั้งค่า" : "แก้ไข"}
                      </button>
                    </div>
                    {row.labItems && <PackageLabList items={row.labItems} missing={row.missingLabItems ?? 0} />}
                    {isEditing && (
                      <PackageEditor
                        row={row}
                        topics={topics}
                        saving={saving}
                        error={saveError}
                        onCreateTopic={createTopic}
                        onSave={(decision) => void save(row, decision)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function PackageLabList({ items, missing }: { items: PreoLabItem[]; missing: number }) {
  const groups = new Map<string, PreoLabItem[]>();
  for (const item of items) {
    const group = groups.get(item.code) ?? [];
    group.push(item);
    groups.set(item.code, group);
  }

  if (!items.length) return <p className="mt-3 text-sm text-slate-600">ชุดนี้ไม่มีรายการย่อยแล็บใน MIS</p>;

  return (
    <details open className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-slate-900">
        รายการตรวจในชุด ({items.length})
      </summary>
      {missing > 0 && (
        <p className="mt-2 text-xs text-slate-600">
          มี {missing} รายการที่จะเพิ่มเข้าคลังเมื่อบันทึกเป็นชุดตรวจสุขภาพ
        </p>
      )}
      <div className="mt-2 max-h-80 space-y-3 overflow-y-auto">
        {[...groups].map(([code, group]) => (
          <div key={code}>
            <h3 className="mb-1 text-xs font-semibold text-slate-700">
              {code} {group.find(({ labx }) => labx?.group)?.labx?.group}
            </h3>
            <ul className="grid gap-1 sm:grid-cols-2">
              {group.map(({ name, labx }) => (
                <li key={name} className="flex flex-wrap items-baseline justify-between gap-x-2 rounded-md bg-white px-2 py-1 text-sm">
                  <span>{labx?.item ?? name}</span>
                  <span className="text-xs text-slate-600">
                    {labx ? [labx.unit, `เลขรายการ ${labx.ser}`].filter(Boolean).join(" · ") : "ต้องตรวจสอบข้อมูลแล็บ"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

function PackageEditor({ row, topics, saving, error, onCreateTopic, onSave }: {
  row: PreoEntry;
  topics: TopicOption[];
  saving: boolean;
  error: string;
  onCreateTopic: (name: string) => Promise<number>;
  onSave: (decision: Decision) => void;
}) {
  const [classification, setClassification] = useState<"" | "checkup" | "not">(() => {
    if (!row.map) return "";
    return row.map.isCheckup ? "checkup" : "not";
  });
  const savedTopicIds = row.map?.topicIds ?? [];
  const [topicIds, setTopicIds] = useState(savedTopicIds);
  const [newTopic, setNewTopic] = useState<string | null>(null);
  const [topicError, setTopicError] = useState("");
  const [creatingTopic, setCreatingTopic] = useState(false);
  const topicsById = new Map(topics.map((topic) => [topic.id, topic]));
  const availableTopics = topics.filter((topic) => topic.active && !topicIds.includes(topic.id));
  const topicsChanged = topicIds.length !== savedTopicIds.length || topicIds.some((id, index) => id !== savedTopicIds[index]);
  const canSave = classification === "not"
    ? row.map?.isCheckup !== false
    : classification === "checkup"
      && (row.map?.isCheckup !== true || topicsChanged || (row.missingLabItems ?? 0) > 0);

  async function addTopic() {
    const name = newTopic?.trim();
    if (!name || creatingTopic || saving) return;
    setCreatingTopic(true);
    setTopicError("");
    try {
      const id = await onCreateTopic(name);
      setTopicIds((current) => [...current, id]);
      setNewTopic(null);
    } catch (error) {
      setTopicError(error instanceof Error ? error.message : "สร้างหัวข้อผลสรุปไม่ได้");
    } finally {
      setCreatingTopic(false);
    }
  }

  function moveTopic(index: number, offset: -1 | 1) {
    setTopicIds((current) => {
      const nextIndex = index + offset;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
      return reordered;
    });
  }

  return (
    <form
      className="mt-3 rounded-xl border border-blue-100 bg-blue-50/50 p-3 sm:p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (saving || creatingTopic || !canSave) return;
        if (classification === "not") onSave({ isCheckup: false });
        else if (classification === "checkup") onSave({ isCheckup: true, topicIds });
      }}
    >
      <fieldset disabled={saving || creatingTopic} className="min-w-0">
        <div className="grid gap-4">
          <label className="grid max-w-sm gap-1 text-sm font-semibold text-slate-700">
            การนำเข้าคิว
            <select className="w-full" value={classification} required onChange={(event) => {
              const value = event.target.value;
              if (value === "" || value === "checkup" || value === "not") setClassification(value);
            }}>
              <option value="">เลือกการนำเข้าคิว</option>
              <option value="checkup">ชุดตรวจสุขภาพ</option>
              <option value="not">ไม่นำเข้าคิวตรวจสุขภาพ</option>
            </select>
          </label>
          {classification === "checkup" && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-semibold text-slate-700">หัวข้อผลสรุปในชุดตรวจ (ไม่บังคับ)</legend>
              {topicIds.length === 0 && <p className="text-sm text-slate-600">บันทึกก่อนได้ แล้วค่อยเพิ่มหัวข้อภายหลัง</p>}
              {topicIds.length > 0 && (
                <ol className="overflow-hidden rounded-lg border border-blue-100 bg-white">
                  {topicIds.map((id, index) => {
                    const topic = topicsById.get(id);
                    const name = topic?.name ?? `หัวข้อ #${id}`;
                    return (
                      <li key={id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-blue-100 p-2 last:border-b-0">
                        <span className="min-w-6 text-center text-xs tabular-nums text-slate-500">{index + 1}</span>
                        <span className="break-words text-sm font-medium text-slate-800">
                          {name}
                          {topic && !topic.active && <span className="block text-xs text-slate-500">ปิดใช้งาน</span>}
                        </span>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            aria-label={`เลื่อน ${name} ขึ้น`}
                            disabled={index === 0}
                            className={SECONDARY}
                            onClick={() => moveTopic(index, -1)}
                          >↑</button>
                          <button
                            type="button"
                            aria-label={`เลื่อน ${name} ลง`}
                            disabled={index === topicIds.length - 1}
                            className={SECONDARY}
                            onClick={() => moveTopic(index, 1)}
                          >↓</button>
                          <button
                            type="button"
                            aria-label={`เอา ${name} ออก`}
                            className={SECONDARY}
                            onClick={() => setTopicIds((current) => current.filter((topicId) => topicId !== id))}
                          >เอาออก</button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
              <label className="grid max-w-sm gap-1 text-sm font-medium text-slate-700">
                เพิ่มหัวข้อผลสรุป
                <select className="w-full" value="" onChange={(event) => {
                  const value = event.target.value;
                  if (value === "new") {
                    setNewTopic("");
                    setTopicError("");
                  } else {
                    const selected = availableTopics.find((topic) => String(topic.id) === value);
                    if (selected) setTopicIds((current) => [...current, selected.id]);
                  }
                }}>
                  <option value="">เลือกหัวข้อ</option>
                  {availableTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
                  <option value="new">สร้างหัวข้อใหม่</option>
                </select>
              </label>
              {newTopic !== null && (
                <div className="grid gap-2 rounded-lg border border-blue-100 bg-white p-3">
                  <label className="grid max-w-sm gap-1 text-sm font-medium text-slate-700">
                    ชื่อหัวข้อใหม่
                    <input className={IN} value={newTopic} maxLength={200}
                      onChange={(event) => setNewTopic(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                        event.preventDefault();
                        void addTopic();
                      }} />
                  </label>
                  {topicError && <p role="alert" className="text-sm text-red-800">{topicError}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={PRIMARY} disabled={!newTopic.trim()} onClick={() => void addTopic()}>
                      {creatingTopic ? "กำลังสร้าง…" : "สร้างและเลือกหัวข้อ"}
                    </button>
                    <button type="button" className={SECONDARY} onClick={() => setNewTopic(null)}>ยกเลิกการสร้างหัวข้อ</button>
                  </div>
                </div>
              )}
            </fieldset>
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="submit" className={PRIMARY} disabled={!canSave}>
            {saving ? "กำลังบันทึก…" : classification === "not" ? "บันทึกว่าไม่นำเข้าคิว" : "บันทึกการจับคู่"}
          </button>
          {row.map && (
            <button type="button" className="px-1 py-2 text-sm font-medium text-slate-700 underline sm:ml-auto"
              onClick={() => onSave({ action: "clear" })}>
              คืนเป็นรอจับคู่
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
