"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import MasterDataNav from "@/components/MasterDataNav";
import PageHeader from "@/components/PageHeader";
import {
  SOURCE_LABEL,
  itemLabel,
  type ItemDTO,
  type ItemInput,
  type ItemSource,
  type LabxOption,
  type TopicDTO,
} from "@/lib/report-template";

const SOURCES: ItemSource[] = ["lab", "rad", "etc", "manual"];
const PANEL = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const INPUT = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1259bd] focus:outline-none focus:ring-2 focus:ring-blue-100";
const BUTTON = "rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40";
const PRIMARY = `${BUTTON} bg-[#1259bd] text-white hover:bg-[#0e4a9a]`;
const SECONDARY = `${BUTTON} border border-slate-300 bg-white text-[#0e4a9a] hover:bg-blue-50`;
const DELETE = `${BUTTON} text-red-700 hover:bg-red-50`;

type View = "items" | "topics";
type Editor<T> = { kind: "new" } | { kind: "edit"; record: T };
type Settings = { items: ItemDTO[]; topics: TopicDTO[] };
type Change =
  | ({ action: "saveItem"; id?: number } & ItemInput)
  | { action: "deleteItem"; id: number }
  | { action: "saveTopic"; id?: number; name: string; itemIds: number[]; active?: boolean }
  | { action: "deleteTopic"; id: number };
type Run = (change: Change, message: string) => Promise<boolean>;

function isItem(value: unknown): value is ItemDTO {
  return typeof value === "object" && value !== null
    && "id" in value && typeof value.id === "number"
    && "name" in value && typeof value.name === "string"
    && "source" in value && SOURCES.some((source) => source === value.source)
    && "code" in value && typeof value.code === "string"
    && "ser" in value && (value.ser === null || typeof value.ser === "number");
}

function isTopic(value: unknown): value is TopicDTO {
  return typeof value === "object" && value !== null
    && "id" in value && typeof value.id === "number"
    && "name" in value && typeof value.name === "string"
    && "sort" in value && typeof value.sort === "number"
    && "active" in value && typeof value.active === "boolean"
    && "items" in value && Array.isArray(value.items) && value.items.every(isItem);
}

function isLabxOption(value: unknown): value is LabxOption {
  return typeof value === "object" && value !== null
    && "code" in value && typeof value.code === "string"
    && "group" in value && typeof value.group === "string"
    && "ser" in value && typeof value.ser === "number"
    && "item" in value && typeof value.item === "string"
    && "unit" in value && typeof value.unit === "string";
}

async function request(url: string, change?: Change, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, change ? {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(change),
    signal,
  } : { cache: "no-store", signal });
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) return data;
  if (typeof data === "object" && data !== null && "error" in data && typeof data.error === "string") {
    throw new Error(data.error);
  }
  throw new Error("ติดต่อระบบไม่ได้ กรุณาลองอีกครั้ง");
}

async function fetchSettings(signal?: AbortSignal): Promise<Settings> {
  const data = await request("/api/templates", undefined, signal);
  if (typeof data === "object" && data !== null
    && "items" in data && Array.isArray(data.items) && data.items.every(isItem)
    && "topics" in data && Array.isArray(data.topics) && data.topics.every(isTopic)) {
    return { items: data.items, topics: data.topics };
  }
  throw new Error("อ่านข้อมูลรายการตรวจและหัวข้อไม่ได้");
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง";
}

export default function ReportSettings({ view }: { view: View }) {
  const isCatalog = view === "items";
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setSettings(await fetchSettings());
    } catch (error) {
      setError(errorMessage(error));
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void fetchSettings(controller.signal)
      .then(setSettings)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(error));
      });
    return () => controller.abort();
  }, []);

  const run: Run = async (change, success) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/templates", change);
      setMessage(success);
      await load();
      return true;
    } catch (error) {
      setError(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        icon={isCatalog ? "database" : "clip"}
        title={isCatalog ? "คลังรายการตรวจ" : "หัวข้อผลสรุป"}
        subtitle={isCatalog
          ? "จัดการรายการตรวจกลางที่ใช้ร่วมกันในหลายหัวข้อผลสรุป"
          : "เลือกรายการตรวจจากคลังที่ใช้ประกอบการสรุปแต่ละหัวข้อ"}
        actions={isCatalog
          ? <Link href="/templates" className={SECONDARY}>ไปที่หัวข้อผลสรุป</Link>
          : settings?.topics.some((topic) => topic.active) && (
            <Link href="/preo-map" className={PRIMARY}>ไปจับคู่ชุดตรวจ</Link>
          )}
      />
      <MasterDataNav current={isCatalog ? "/items" : "/templates"} />
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="mb-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
      {settings ? (
        <fieldset disabled={busy} className="min-w-0" aria-busy={busy}>
          {isCatalog
            ? <ItemCatalog settings={settings} run={run} />
            : <TopicCatalog settings={settings} run={run} />}
        </fieldset>
      ) : (
        <div className={PANEL}>
          {error ? (
            <button type="button" className={SECONDARY} onClick={() => { setError(""); void load(); }}>
              ลองโหลดอีกครั้ง
            </button>
          ) : <p role="status" className="text-sm text-slate-600">กำลังโหลดรายการตรวจและหัวข้อผลสรุป…</p>}
        </div>
      )}
    </div>
  );
}

function ItemCatalog({ settings, run }: { settings: Settings; run: Run }) {
  const [editor, setEditor] = useState<Editor<ItemDTO> | null>(null);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const items = settings.items.filter((item) => itemLabel(item).toLowerCase().includes(term) || item.code.toLowerCase().includes(term));
  const uses = new Map<number, number>();
  for (const topic of settings.topics) {
    for (const item of topic.items) uses.set(item.id, (uses.get(item.id) ?? 0) + 1);
  }

  return (
    <section className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-[#0e4a9a]">รายการตรวจทั้งหมด ({settings.items.length})</h2>
        {editor === null && <button type="button" className={PRIMARY} onClick={() => setEditor({ kind: "new" })}>เพิ่มรายการตรวจ</button>}
      </div>
      {editor && (
        <ItemForm
          key={editor.kind === "edit" ? editor.record.id : "new"}
          item={editor.kind === "edit" ? editor.record : undefined}
          items={settings.items}
          run={run}
          onClose={() => setEditor(null)}
        />
      )}
      {settings.items.length > 0 && (
        <label className="mt-4 block max-w-sm text-sm font-semibold text-slate-700">
          ค้นหารายการตรวจ
          <input className={`${INPUT} mt-1`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      )}
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-slate-600">{term ? "ไม่พบรายการตรวจที่ตรงกับคำค้น" : "ยังไม่มีรายการตรวจในคลัง"}</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
          {items.map((item) => {
            const count = uses.get(item.id) ?? 0;
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0 grow">
                  <p className="break-words text-sm font-semibold text-slate-900">{itemLabel(item)}</p>
                  <p className="text-xs text-slate-600">{SOURCE_LABEL[item.source]} · ใช้ใน {count} หัวข้อ</p>
                </div>
                {editor === null && (
                  <div className="flex gap-1">
                    <button type="button" className={SECONDARY} aria-label={`แก้ไข ${item.name}`} onClick={() => setEditor({ kind: "edit", record: item })}>แก้ไข</button>
                    {count === 0 && (
                      <button type="button" className={DELETE} aria-label={`ลบ ${item.name}`} onClick={() => {
                        if (confirm(`ลบรายการตรวจ “${item.name}” จากคลังหรือไม่`)) {
                          void run({ action: "deleteItem", id: item.id }, `ลบรายการตรวจ “${item.name}” แล้ว`);
                        }
                      }}>ลบ</button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ItemForm({ item, items, run, onClose }: {
  item?: ItemDTO;
  items: ItemDTO[];
  run: Run;
  onClose: () => void;
}) {
  const [source, setSource] = useState<ItemSource>(item?.source ?? "lab");
  const [code, setCode] = useState(item?.code ?? "");
  const [name, setName] = useState(item?.name ?? "");
  const [lab, setLab] = useState<LabOption | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = {
      source,
      name: name.trim(),
      code: item?.code ?? (source === "lab" ? lab?.code ?? "" : source === "manual" ? name.trim() : code.trim()),
      ser: item?.ser ?? lab?.ser ?? null,
    };
    if (!fields.name || !fields.code) return;
    const saved = await run({ action: "saveItem", id: item?.id, ...fields }, `บันทึกรายการตรวจ “${fields.name}” แล้ว`);
    if (saved) onClose();
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
      <h3 className="font-bold text-[#0e4a9a]">{item ? "แก้ไขชื่อรายการตรวจ" : "เพิ่มรายการตรวจเข้าคลัง"}</h3>
      {item ? (
        <p className="text-sm text-slate-700">{itemLabel(item)} · {SOURCE_LABEL[item.source]}</p>
      ) : (
        <label className="block max-w-sm text-sm font-semibold text-slate-700">
          แหล่งรายการตรวจ
          <select autoFocus className={`${INPUT} mt-1`} value={source} onChange={(event) => {
            const next = SOURCES.find((entry) => entry === event.target.value);
            if (!next) return;
            setSource(next);
            setName("");
            setLab(null);
            setCode("");
          }}>
            {SOURCES.map((entry) => <option key={entry} value={entry}>{SOURCE_LABEL[entry]}</option>)}
          </select>
        </label>
      )}
      {!item && source === "lab" && (
        <LabPicker items={items} selected={lab} onSelect={(selection) => {
          setLab(selection);
          setName(selection.name);
        }} />
      )}
      {!item && (source === "rad" || source === "etc") && (
        <label className="block max-w-sm text-sm font-semibold text-slate-700">
          รหัสรายการตรวจ
          <input className={`${INPUT} mt-1`} value={code} onChange={(event) => setCode(event.target.value)} required />
        </label>
      )}
      {(item || source !== "lab" || lab) && (
        <label className="block max-w-md text-sm font-semibold text-slate-700">
          ชื่อรายการตรวจ
          <input autoFocus={Boolean(item)} className={`${INPUT} mt-1`} value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className={PRIMARY}
          disabled={!name.trim() || (item ? name.trim() === item.name : source === "lab" ? !lab : source !== "manual" && !code.trim())}
        >บันทึกรายการตรวจ</button>
        <button type="button" className={SECONDARY} onClick={onClose}>ยกเลิก</button>
      </div>
    </form>
  );
}

type LabOption = Omit<ItemInput, "source">;

function LabPicker({ items, selected, onSelect }: {
  items: ItemDTO[];
  selected: LabOption | null;
  onSelect: (option: LabOption) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LabxOption[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const data = await request("/api/mis/labx", undefined, controller.signal);
        if (typeof data !== "object" || data === null || !("rows" in data) || !Array.isArray(data.rows) || !data.rows.every(isLabxOption)) {
          throw new Error("อ่านรายการแล็บจาก MIS ไม่ได้");
        }
        setResults(data.rows);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorMessage(error));
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  const term = query.trim().toLowerCase();
  const matches: LabOption[] = term ? (results ?? [])
    .filter((option) => `${option.code} ${option.item} ${option.group}`.toLowerCase().includes(term))
    .slice(0, 12)
    .map((option) => ({ code: option.code, ser: option.ser, name: option.item })) : [];
  const group = results?.find((option) => option.code.toLowerCase() === term);
  if (/^l\d+$/.test(term)) {
    matches.unshift({ code: group?.code ?? term.toUpperCase(), ser: null, name: group?.group ?? term.toUpperCase() });
  }

  return (
    <div>
      <label className="block max-w-md text-sm font-semibold text-slate-700">
        ค้นหาแล็บจาก MIS
        <input className={`${INPUT} mt-1`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="เช่น FBS, Creatinine หรือ L14" />
      </label>
      {error && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-red-800">
          <p role="alert">{error}</p>
          <button type="button" className={SECONDARY} onClick={() => { setError(""); setAttempt(attempt + 1); }}>
            ลองโหลดอีกครั้ง
          </button>
        </div>
      )}
      {!error && results === null && <p role="status" className="mt-2 text-xs text-slate-600">กำลังโหลดรายการแล็บ…</p>}
      {selected && <p className="mt-2 text-sm text-slate-700">เลือกแล้ว {itemLabel({ source: "lab", ...selected })}</p>}
      {results && term && matches.length === 0 && <p className="mt-2 text-sm text-slate-600">ไม่พบรายการแล็บที่ตรงกับคำค้น</p>}
      {matches.length > 0 && (
        <ul className="mt-2 max-h-56 divide-y divide-slate-200 overflow-auto rounded-lg border border-slate-200 bg-white">
          {matches.map((option) => {
            const exists = items.some((item) => item.source === "lab" && item.code === option.code && item.ser === option.ser);
            return (
              <li key={`${option.code}:${option.ser}`}>
                <button
                  type="button"
                  disabled={exists}
                  className="flex w-full flex-wrap justify-between gap-1 px-3 py-2 text-left text-sm text-slate-800 hover:bg-blue-50 disabled:text-slate-500"
                  onClick={() => { onSelect(option); setQuery(""); }}
                >
                  <span>{itemLabel({ source: "lab", ...option })}</span>
                  <span className="flex flex-wrap gap-2 text-xs text-slate-600">
                    {option.ser !== null && <span>เลขรายการ {option.ser}</span>}
                    {exists && <span>มีในคลังแล้ว</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TopicCatalog({ settings, run }: { settings: Settings; run: Run }) {
  const [editor, setEditor] = useState<Editor<TopicDTO> | null>(null);

  return (
    <section className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-[#0e4a9a]">หัวข้อทั้งหมด ({settings.topics.length})</h2>
        {editor === null && <button type="button" className={PRIMARY} onClick={() => setEditor({ kind: "new" })}>เพิ่มหัวข้อผลสรุป</button>}
      </div>
      {editor && (
        <TopicForm
          key={editor.kind === "edit" ? editor.record.id : "new"}
          topic={editor.kind === "edit" ? editor.record : undefined}
          items={settings.items}
          run={run}
          onClose={() => setEditor(null)}
        />
      )}
      {settings.topics.length === 0 ? <p className="mt-4 text-sm text-slate-600">ยังไม่มีหัวข้อผลสรุปให้เลือกใช้กับชุดตรวจ</p> : (
        <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
          {settings.topics.map((topic) => (
            <li key={topic.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
              <div className="min-w-0 grow">
                <p className="break-words text-sm font-semibold text-slate-900">{topic.name}</p>
                <p className="mt-0.5 text-xs text-slate-600">{topic.items.map((item) => item.name).join(", ") || "ยังไม่มีรายการตรวจ"}</p>
              </div>
              {editor === null && (
                <div className="flex gap-1">
                  <button type="button" className={SECONDARY} aria-label={`แก้ไข ${topic.name}`} onClick={() => setEditor({ kind: "edit", record: topic })}>แก้ไข</button>
                  <button type="button" className={DELETE} aria-label={`ลบ ${topic.name}`} onClick={() => {
                    if (confirm(`ลบหัวข้อ “${topic.name}” ออกจากทุกชุดตรวจที่ใช้หัวข้อนี้หรือไม่`)) {
                      void run({ action: "deleteTopic", id: topic.id }, `ลบหัวข้อ “${topic.name}” แล้ว`);
                    }
                  }}>ลบ</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TopicForm({ topic, items, run, onClose }: {
  topic?: TopicDTO;
  items: ItemDTO[];
  run: Run;
  onClose: () => void;
}) {
  const [name, setName] = useState(topic?.name ?? "");
  const [itemIds, setItemIds] = useState(() => topic?.items.map((item) => item.id) ?? []);
  const [query, setQuery] = useState("");
  const selected = itemIds.flatMap((id) => items.find((item) => item.id === id) ?? []);
  const selectedIds = selected.map((item) => item.id);
  const term = query.trim().toLowerCase();
  const available = items.filter((item) => !itemIds.includes(item.id) && itemLabel(item).toLowerCase().includes(term));
  const dirty = !topic || name.trim() !== topic.name || selectedIds.join(",") !== topic.items.map((item) => item.id).join(",");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !dirty) return;
    const saved = await run(
      { action: "saveTopic", id: topic?.id, name: name.trim(), itemIds: selectedIds, active: topic?.active },
      `บันทึกหัวข้อ “${name.trim()}” แล้ว`,
    );
    if (saved) onClose();
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
      <h3 className="font-bold text-[#0e4a9a]">{topic ? "แก้ไขหัวข้อผลสรุป" : "เพิ่มหัวข้อผลสรุป"}</h3>
      <label className="block max-w-md text-sm font-semibold text-slate-700">
        ชื่อหัวข้อ
        <input autoFocus className={`${INPUT} mt-1`} value={name} onChange={(event) => setName(event.target.value)} required />
      </label>
      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold text-slate-700">รายการตรวจในหัวข้อ ({selected.length})</legend>
        {selected.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {selected.map((item) => (
              <li key={item.id} className="flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-1 text-xs text-[#0e4a9a]">
                {itemLabel(item)}
                <button type="button" aria-label={`เอา ${item.name} ออกจากหัวข้อ`} className="text-base leading-none hover:text-red-700"
                  onClick={() => setItemIds((ids) => ids.filter((id) => id !== item.id))}>×</button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1 text-xs text-slate-600">ยังไม่ได้เลือกรายการตรวจ</p>}
        {items.length > 0 ? (
          <>
            <label className="mt-3 block max-w-md text-sm font-semibold text-slate-700">
              ค้นหาเพื่อเพิ่มจากคลัง
              <input className={`${INPUT} mt-1`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            {available.length > 0 ? (
              <ul className="mt-2 max-h-48 divide-y divide-slate-200 overflow-auto rounded-lg border border-slate-200 bg-white">
                {available.map((item) => (
                  <li key={item.id}>
                    <button type="button" className="w-full px-3 py-2 text-left text-sm text-[#0e4a9a] hover:bg-blue-50"
                      onClick={() => setItemIds((ids) => [...ids, item.id])}>
                      เพิ่ม {itemLabel(item)}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-xs text-slate-600">ไม่มีรายการในคลังให้เลือกเพิ่ม</p>}
          </>
        ) : (
          <Link href="/items" className={`${SECONDARY} mt-3 inline-flex`}>ไปเพิ่มรายการตรวจในคลัง</Link>
        )}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={PRIMARY} disabled={!name.trim() || !dirty}>บันทึกหัวข้อผลสรุป</button>
        <button type="button" className={SECONDARY} onClick={onClose}>ยกเลิก</button>
      </div>
    </form>
  );
}
