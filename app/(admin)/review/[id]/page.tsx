"use client";

import { FULL_TEXT_ITEMS, groupThai, thaiLab } from "@/lib/labThai";
import { claimCase, heartbeat, releaseCase, useClaims } from "@/lib/claims";
import { Ico } from "@/components/Icons";
import { Fragment, Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  DOCTOR_SESSION_KEY,
  getAllDoctors,
  customerOf,
  packageOf,
  companyOf,
  type LabResult,
} from "@/lib/data";
import { fetchMisResults, useCheckup } from "@/lib/store";
import type { MisResults } from "@/lib/mis/types";
import { applyMapping } from "@/lib/mapping";

// ผลการเทียบ snapshot ของเรากับค่าใน MIS ตอนนี้ (ก่อนแพทย์เซ็น)
type Verify =
  | { state: "same"; at: string }
  | { state: "changed"; live: MisResults; diffs: { item: string; ours: string; mis: string }[] }
  | { state: "error"; msg: string };

function diffResults(ours: LabResult[], live: MisResults, unitsOnly: boolean) {
  const a = new Map(ours.map((r) => [r.item, r]));
  const b = new Map(live.items.map((r) => [r.item, r]));
  const display = (r: LabResult) => [r.value, r.unit].filter(Boolean).join(" ");
  const out: { item: string; ours: string; mis: string }[] = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    if (k === PE_ITEM) continue; // แพทย์บันทึกเองในระบบเรา ไม่เทียบกับ MIS
    const stored = a.get(k);
    const current = b.get(k);
    if (unitsOnly && (!stored || !current || stored.unit === current.unit)) continue;
    const before = stored ? display(stored) : "—";
    const after = current ? display(current) : "(ไม่มีใน MIS)";
    if (before !== after) out.push({ item: k, ours: before, mis: after });
  }
  return out;
}
import StepBadge, { FlagTag } from "@/components/StepBadge";
import SignPad from "@/components/SignPad";
import PhysicalExamForm from "@/components/PhysicalExamForm";
import { PE_ITEM, emptyPe, peMissing, type PhysicalExam } from "@/lib/pe";

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="text-gray-400">กำลังโหลด…</div>}>
      <ReviewInner />
    </Suspense>
  );
}

const NOTE_TEMPLATES = [
  "ผลคลาดเคลื่อนจากยาที่ผู้รับบริการใช้",
  "ไม่สอดคล้องกับประวัติและการตรวจร่างกาย",
  "ตรวจซ้ำแล้วอยู่ในเกณฑ์ปกติ",
  "ค่าเหมาะสมกับผู้รับบริการรายนี้",
];

type Flag = "normal" | "borderline" | "abnormal";

function ReviewInner() {
  const params = useParams<{ id: string }>();
  const v2 = useSearchParams().get("v") === "2"; // หน้าแบบที่ 2: แสดงทุกกลุ่มเปิดตลอด + รับทราบรายกลุ่ม
  const router = useRouter();
  const { txns, approveReview, refreshSnapshot, addAddendum, config } = useCheckup();
  const t = txns.find((x) => x.id === params.id);

  const [acks, setAcks] = useState<Record<string, boolean>>(t?.review?.acks ?? {});
  const [note, setNote] = useState(t?.review?.note ?? "");
  // หมายเหตุแพทย์รายรายการ (พิมพ์ลงรายงาน)
  // แพทย์แก้สถานะรายรายการ (item → สถานะใหม่) — ไม่แก้ = ใช้ค่าจากระบบ
  const [overrides, setOverrides] = useState<Record<string, Flag>>(() =>
    Object.fromEntries(Object.entries(t?.review?.itemOverrides ?? {}).map(([k, v]) => [k, v.to]))
  );
  const [itemNotes, setItemNotes] = useState<Record<string, string>>(t?.review?.itemNotes ?? {});
  // ผลอ่าน EKG — แพทย์บันทึกเอง
  const [ekgResult, setEkgResult] = useState<"ปกติ" | "ผิดปกติ" | "">(t?.review?.ekg?.result ?? "");
  const [ekgText, setEkgText] = useState(t?.review?.ekg?.text ?? "");
  // การตรวจร่างกาย — แพทย์บันทึกเอง
  const [pe, setPe] = useState<PhysicalExam>(t?.review?.pe ?? emptyPe());
  // ตัวตนแพทย์มาจาก user ที่ login เท่านั้น — ไม่เลือกจาก dropdown
  const [sessionDoc, setSessionDoc] = useState<string | null>(null);
  useEffect(() => {
    setSessionDoc(sessionStorage.getItem(DOCTOR_SESSION_KEY));
  }, []);
  // ล็อกเคส: เปิดหน้านี้ = จองเคสให้หมอคนนี้ (ถ้าหมอท่านอื่นถืออยู่แล้วจะอนุมัติไม่ได้)
  const { holder: claimHolder, refresh: refreshClaims, loaded: claimsLoaded } = useClaims();
  const [lostMsg, setLostMsg] = useState("");
  const [activeOther, setActiveOther] = useState<string | null>(null); // หมอท่านนี้ยังมีเคสอื่นค้างอยู่
  const [gAcks, setGAcks] = useState<Record<string, boolean>>({}); // v2: หมอรับทราบรายกลุ่ม
  const [scrollPct, setScrollPct] = useState(0); // อ่านเลื่อนหน้ามาแล้วกี่ %
  useEffect(() => {
    const h = (e: Event) => {
      const el = (e.target === document ? document.scrollingElement : e.target) as HTMLElement | null;
      if (!el || el.scrollHeight - el.clientHeight < 200) return;
      setScrollPct(Math.min(100, Math.round((el.scrollTop / (el.scrollHeight - el.clientHeight)) * 100)));
    };
    document.addEventListener("scroll", h, true);
    return () => document.removeEventListener("scroll", h, true);
  }, []);
  const [openG, setOpenG] = useState<Record<string, boolean>>({}); // กลุ่มที่เปิด/ปิดเอง (ค่าเริ่มต้น: เปิดเฉพาะกลุ่มที่มีรายการต้องดู)
  const [noteOpen, setNoteOpen] = useState<Record<string, boolean>>({});
  const lockHolder = t ? claimHolder(t.id) : undefined;
  const lockedByOther = !!sessionDoc && t?.step === "checklist" && ((!!lockHolder && lockHolder.doctor !== sessionDoc) || !!activeOther);
  const tid = t?.id;
  const tstep = t?.step;
  useEffect(() => {
    if (!sessionDoc || !tid || tstep !== "checklist") return;
    claimCase(tid, sessionDoc).then((r) => {
      if (!r.ok) {
        if (r.active) setActiveOther(r.active);
        refreshClaims();
      }
    });
    const h = setInterval(async () => {
      const ok = await heartbeat(tid, sessionDoc);
      if (!ok) {
        // หมดเวลา/ถูกปล่อยไปแล้ว → ลองจองใหม่ ถ้าหมอท่านอื่นได้ไปก่อนจะกลายเป็นดูอย่างเดียว
        const r = await claimCase(tid, sessionDoc);
        if (!r.ok) {
          if (r.active) setActiveOther(r.active);
          else setLostMsg(`${r.by} รับเคสนี้ไปแล้ว`);
        }
        refreshClaims();
      }
    }, 60000);
    return () => clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionDoc, tid, tstep]);
  // ลายเซ็นดึงจาก Master Data ของแพทย์ที่ login อัตโนมัติ
  const [signUrl, setSignUrl] = useState<string | null>(null);
  useEffect(() => {
    if (sessionDoc) {
      setSignUrl(getAllDoctors().find((d) => d.name === sessionDoc)?.sign ?? null);
    }
  }, [sessionDoc]);
  const [done, setDone] = useState(false);

  // เทียบค่ากับ MIS ทุกครั้งที่เปิดหน้า / หลังรีเฟรช snapshot (เฉพาะคิวที่ดึงมาจาก MIS จริง)
  const [verify, setVerify] = useState<{ key: string; v: Verify } | null>(null);
  const verifyKey = t?.vn && t.step === "checklist" ? `${t.vn}:${t.snapshotHash}:${t.snapshotAt}` : null;
  async function checkMis(): Promise<Verify | null> {
    if (!t?.vn || !verifyKey) return null;
    let v: Verify;
    try {
      const live = await fetchMisResults(t.vn);
      const sameHash = live.hash === t.snapshotHash;
      const diffs = diffResults(t.results, live, sameHash);
      v =
        sameHash && diffs.length === 0
          ? { state: "same", at: live.fetchedAt }
          : { state: "changed", live, diffs };
    } catch (e) {
      v = { state: "error", msg: e instanceof Error ? e.message : String(e) };
    }
    setVerify({ key: verifyKey, v });
    return v;
  }
  useEffect(() => {
    if (!verifyKey) return;
    const h = setTimeout(() => void checkMis(), 0);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ตรวจใหม่เมื่อ snapshot เปลี่ยนเท่านั้น
  }, [verifyKey]);
  const v = verify && verify.key === verifyKey ? verify.v : null;

  // ฉบับเพิ่มเติม: เซ็นฉบับแรกแล้ว แต่ยังมีรายการรอผล — ดึงผลที่ตามมาจาก MIS มาให้แพทย์อนุมัติ
  const addendumKey =
    t?.vn && ["signed", "issued"].includes(t.step) && t.pending?.length ? `${t.vn}:${t.pending.map((p) => p.item).join("|")}` : null;
  const [addLive, setAddLive] = useState<{ key: string; live: MisResults | null; error?: string } | null>(null);
  const [addAcks, setAddAcks] = useState<Record<string, boolean>>({});
  const [addNote, setAddNote] = useState("");
  const [addDone, setAddDone] = useState(false);
  useEffect(() => {
    if (!addendumKey || !t?.vn) return;
    const vn = t.vn;
    const h = setTimeout(async () => {
      try {
        setAddLive({ key: addendumKey, live: await fetchMisResults(vn) });
      } catch (e) {
        setAddLive({ key: addendumKey, live: null, error: e instanceof Error ? e.message : String(e) });
      }
    }, 0);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- โหลดใหม่เมื่อรายการที่รอเปลี่ยนเท่านั้น
  }, [addendumKey]);
  const addState = addLive && addLive.key === addendumKey ? addLive : null;
  const addResults =
    addState?.live && t?.pending
      ? applyMapping(
          addState.live.items.filter((i) => t.pending!.some((p) => p.item === i.item)),
          config,
          t.sex
        )
      : [];
  const addAttention = addResults.filter((r) => r.flag !== "normal");
  const addAcksDone = addAttention.every((r) => addAcks[r.item]);
  const verifying = !!verifyKey && !v;
  const misChanged = v?.state === "changed";

  const doctor = sessionDoc ?? "";

  const needsPeEarly = t ? (config.packages[t.packageId] ?? []).includes(PE_ITEM) : false;
  const eff = (r: { item: string; flag: Flag }): Flag => overrides[r.item] ?? r.flag;
  const attention = useMemo(
    () => (t ? t.results.filter((r) => (overrides[r.item] ?? r.flag) !== "normal" && r.item !== PE_ITEM) : []),
    [t, overrides]
  );
  const acksDone = attention.every((r) => acks[r.item]);
  const ackGroups = useMemo(
    () => (t ? Array.from(new Set(t.results.filter((r) => !(needsPeEarly && r.item === PE_ITEM)).map((r) => r.group))) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t]
  );
  const groupsDone = !v2 || ackGroups.every((g) => gAcks[g]);
  // รายการที่แพทย์แก้สถานะ → ต้องมีหมายเหตุเหตุผล
  const changed = t ? t.results.filter((r) => overrides[r.item] && overrides[r.item] !== r.flag) : [];
  // ระบบแจ้ง "ใกล้เกณฑ์" → แพทย์ต้องตัดสินเป็นปกติ/ไม่ปกติเอง (ไม่ต้องใส่เหตุผล) · แก้จากปกติ/ผิดปกติต้องใส่เหตุผล
  const undecided = t ? t.results.filter((r) => r.flag === "borderline" && !overrides[r.item] && !(needsPeEarly && r.item === PE_ITEM)) : [];
  const borderDone = undecided.length === 0;
  const overrideNotesDone = changed.filter((r) => r.flag !== "borderline").every((r) => (itemNotes[r.item] ?? "").trim() !== "");

  if (!t) return <div className="text-gray-500">ไม่พบรายการ (TXN นี้)</div>;

  const c = customerOf(t.hn);
  const pkg = packageOf(t.packageId);
  const approved = ["signed", "issued"].includes(t.step);
  const canApprove = t.step === "checklist";
  const pendingItems = t.pending ?? [];
  // คอลัมน์หมายเหตุ: แสดงตอนแพทย์กำลังรีวิว หรือเมื่อมีหมายเหตุที่บันทึกไว้แล้ว
  const savedNotes = t.review?.itemNotes ?? {};
  const showNotes = canApprove || Object.values(savedNotes).some((v) => v?.trim());
  // แพ็กเกจที่มี EKG ต้องอ่านผลก่อนอนุมัติ · ผิดปกติต้องระบุรายละเอียด
  // แพ็กเกจที่มีตรวจร่างกาย ต้องบันทึกครบทุกระบบก่อนอนุมัติ
  const needsPe = (config.packages[t.packageId] ?? []).includes(PE_ITEM);
  const peDone = !needsPe || peMissing(pe).length === 0;
  // ต้องมีภาพ EKG ที่เจ้าหน้าที่แนบก่อน แพทย์จึงอ่านผลและอนุมัติได้ (ไม่มีภาพ = ไม่มีหลักฐานให้อ่าน)
  const ekgImageOk = !pkg.hasEkg || !!t.ekgImage;
  const ekgDone =
    !pkg.hasEkg ||
    (ekgImageOk && (ekgResult === "ปกติ" || (ekgResult === "ผิดปกติ" && ekgText.trim() !== "")));

  // เคสถัดไปที่รอแพทย์ — ลำดับเดียวกับแท็บ "รอแพทย์" (ผิดปกติมากก่อน แล้วมาก่อนทำก่อน)
  const abn = (x: typeof t) => x.results.filter((r) => r.flag === "abnormal").length;
  const queue = txns
    .filter((x) => x.step === "checklist" && x.id !== t.id)
    .sort((a, b) => abn(b) - abn(a) || (a.date === b.date ? a.txn - b.txn : a.date < b.date ? -1 : 1));
  const nextCase = queue[0];

  // ---- งานที่แพทย์ต้องทำก่อนอนุมัติ (ใช้ทั้งการ์ดด้านบน และแถบอนุมัติที่ติดขอบล่างจอ) ----
  const ackedCount = attention.filter((r) => acks[r.item]).length;
  const tasks: { key: string; label: string; detail: string; done: boolean; target: string }[] = [
    ...(needsPe
      ? [
          {
            key: "pe",
            label: "ตรวจร่างกาย",
            detail: peDone ? "บันทึกครบ" : `ขาด ${peMissing(pe).length} รายการ`,
            done: peDone,
            target: "sec-pe",
          },
        ]
      : []),
    ...(v2
      ? [
          {
            key: "groups",
            label: "รับทราบผลตรวจทุกกลุ่ม",
            detail: `${ackGroups.filter((g) => gAcks[g]).length}/${ackGroups.length} กลุ่ม`,
            done: groupsDone,
            target: "sec-acks",
          },
        ]
      : []),
    ...(t && t.results.some((r) => r.flag === "borderline")
      ? [
          {
            key: "border",
            label: "ตัดสินรายการใกล้เกณฑ์",
            detail: borderDone ? "เลือกครบแล้ว" : `เหลือ ${undecided.length} รายการ`,
            done: borderDone,
            target: "sec-acks",
          },
        ]
      : []),
    {
      key: "acks",
      label: "รับทราบรายการผิดปกติ",
      detail: attention.length === 0 ? "ไม่มีรายการผิดปกติ" : `${ackedCount}/${attention.length} รายการ`,
      done: acksDone,
      target: "sec-acks",
    },
    ...(pkg.hasEkg
      ? [
          {
            key: "ekg",
            label: "ผลอ่าน EKG",
            detail: ekgDone
              ? ekgResult
              : !ekgImageOk
                ? "ยังไม่มีภาพ EKG"
                : ekgResult === "ผิดปกติ"
                  ? "ระบุสิ่งที่พบ"
                  : "ยังไม่เลือก",
            done: ekgDone,
            target: "sec-ekg",
          },
        ]
      : []),
    {
      key: "sign",
      label: "ลายเซ็น e-sign",
      detail: signUrl ? "พร้อมแล้ว" : "ยังไม่มีลายเซ็น",
      done: !!signUrl && !!sessionDoc,
      target: "sec-sign",
    },
  ];
  const nextTask = tasks.find((k) => !k.done);
  const canClickApprove = !(!borderDone || !acksDone || !groupsDone || !overrideNotesDone || !ekgDone || !peDone || !signUrl || !sessionDoc || misChanged || verifying || lockedByOther);
  const blockReason = !sessionDoc
    ? "ต้อง login ด้วยบัญชีแพทย์"
    : lockedByOther
      ? activeOther
        ? "ท่านยังมีคิวที่ค้างอยู่ — ทำให้เสร็จก่อน"
        : `${lockHolder?.doctor ?? "แพทย์ท่านอื่น"} กำลังตรวจเคสนี้อยู่`
    : verifying
      ? "กำลังเทียบค่ากับ MIS…"
      : misChanged
        ? "ค่าใน MIS เปลี่ยน — ดูแถบสีแดงด้านบน"
        : !overrideNotesDone
          ? "ใส่หมายเหตุให้รายการที่แก้สถานะ"
          : nextTask
          ? `ยังเหลือ: ${tasks.filter((k) => !k.done).map((k) => k.label).join(" · ")}`
          : "";
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const goNextAck = () =>
    document.querySelector("[data-ack-pending]")?.scrollIntoView({ behavior: "smooth", block: "center" });

  async function approve() {
    if (!t || !signUrl || !borderDone || !acksDone || !groupsDone || !overrideNotesDone || !ekgDone || !peDone || !sessionDoc || misChanged || lockedByOther) return;
    // เทียบกับ MIS อีกรอบตอนกดเซ็น — กันกรณี LIS แก้ค่าระหว่างที่แพทย์กำลังอ่าน
    const latest = await checkMis();
    if (latest?.state === "changed") return;
    // ถามผู้ตัดสิน (server) อีกครั้งก่อนบันทึก — กันกรณีเคสถูกหมอท่านอื่นรับไปแล้วระหว่างที่เปิดหน้าทิ้งไว้
    const hold = await claimCase(t.id, sessionDoc);
    if (!hold.ok) {
      setLostMsg(`${hold.by} รับเคสนี้ไปแล้ว — บันทึกไม่ได้เพื่อกันตรวจซ้ำ`);
      refreshClaims();
      return;
    }
    approveReview(
      t.id,
      {
        acks,
        note,
        ...(Object.values(itemNotes).some((v) => v.trim())
          ? {
              itemNotes: Object.fromEntries(
                Object.entries(itemNotes)
                  .map(([k, v]) => [k, v.trim()] as const)
                  .filter(([, v]) => v)
              ),
            }
          : {}),
        ...(changed.length
          ? { itemOverrides: Object.fromEntries(changed.map((r) => [r.item, { from: r.flag, to: overrides[r.item] }])) }
          : {}),
        ...(pkg.hasEkg && ekgResult ? { ekg: { result: ekgResult, text: ekgText.trim() } } : {}),
        ...(needsPe ? { pe } : {}),
      },
      sessionDoc,
      signUrl
    );
    releaseCase(t.id, sessionDoc);
    setDone(true);
  }

  function approveAddendum() {
    if (!t || !addState?.live || !sessionDoc || !signUrl || !addResults.length || !addAcksDone) return;
    addAddendum(t.id, addState.live, sessionDoc, signUrl, addNote);
    setAddDone(true);
    setAddAcks({});
    setAddNote("");
  }

  function useLatest() {
    if (!t || v?.state !== "changed") return;
    refreshSnapshot(t.id, v.live);
    setAcks({}); // ค่าเปลี่ยน → ต้องรับทราบรายการผิดปกติใหม่
  }

  function logout() {
    sessionStorage.removeItem(DOCTOR_SESSION_KEY);
    setSessionDoc(null);
    setSignUrl(null);
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/process" className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-700/30 transition hover:-translate-x-0.5 print:hidden" style={{ background: "linear-gradient(135deg,#2a7fe8,#1259bd)" }}>
            ← กลับไปคิวงาน
          </Link>
          <div className="mt-3 flex items-center gap-2">
            <h1 className="text-lg font-bold">แพทย์ตรวจทานผลและอนุมัติ</h1>
            <StepBadge step={t.step} />
            <Link href={v2 ? `/review/${t.id}` : `/review/${t.id}?v=2`} className="no-print rounded-full border border-[#bcd8ff] bg-white px-3 py-1 text-[11px] font-bold text-[#1259bd] hover:bg-[#eef5ff]">
              {v2 ? "หน้าแบบที่ 2 (ทดลอง) · กดเพื่อดูแบบเดิม" : "ดูหน้าแบบที่ 2 (ทดลอง)"}
            </Link>
          </div>
          <div className="text-xs text-gray-500">
            TXN #{String(t.txn).padStart(3, "0")} · {t.date} · {t.hn} · {c.name} ·{" "}
            {pkg.short} · {t.companyId ? companyOf(t.companyId)?.name : "รายบุคคล"}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {approved && (
            <Link
              href={`/report/${t.id}`}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              เปิดรายงาน
            </Link>
          )}
          {sessionDoc ? (
            <Link
              href="/pick"
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                approved ? "bg-teal-700 text-white hover:bg-teal-800" : "border border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              กลับไปคิวกลาง →
            </Link>
          ) : nextCase ? (
            <Link
              href={`/review/${nextCase.id}`}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                approved ? "bg-teal-700 text-white hover:bg-teal-800" : "border border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              เคสถัดไป → <span className="font-normal opacity-80">(เหลือ {queue.length})</span>
            </Link>
          ) : (
            approved && <span className="text-xs text-gray-500">ไม่มีเคสรอรีวิวแล้ว </span>
          )}
        </div>
      </div>

      {(lockedByOther || lostMsg) && (
        <div className="no-print sticky top-2 z-30 mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-[#f3d99a] bg-[#fff4d9] px-4 py-3 text-sm text-[#8a5300] shadow-md">
          <Ico name="lock" />
          <span>
            {activeOther ? (
              <><b>ท่านยังมีคิวที่รอตรวจค้างอยู่</b> กรุณาทำรายการตรวจให้เสร็จสิ้นก่อนเลือกเคสถัดไป — เคสนี้ดูได้อย่างเดียว</>
            ) : (
              <><b>{lockHolder?.doctor ?? "แพทย์ท่านอื่น"}</b> กำลังตรวจเคสนี้อยู่ — คุณดูผลได้อย่างเดียว แก้ไขหรืออนุมัติไม่ได้ เพื่อกันตรวจซ้ำ</>
            )}
            {lostMsg && <span className="ml-1 text-xs">({lostMsg})</span>}
          </span>
          {activeOther ? (
            <Link href={`/review/${activeOther}`} className="ml-auto rounded-xl bg-[#1259bd] px-4 py-2 text-xs font-bold text-white">ไปตรวจเคสที่ค้างอยู่ →</Link>
          ) : (
            <Link href="/pick" className="ml-auto rounded-xl bg-[#1259bd] px-4 py-2 text-xs font-bold text-white">ไปเลือกเคสอื่น →</Link>
          )}
        </div>
      )}
      {sessionDoc && !lockedByOther && !approved && lockHolder?.doctor === sessionDoc && (() => {
        const doneN = tasks.filter((k) => k.done).length;
        const pct = Math.round((doneN / tasks.length) * 100);
        return (
          <div className="no-print sticky top-2 z-30 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-[#cfe0f7] bg-white/95 px-4 py-2.5 shadow-md backdrop-blur" title="เคสนี้ล็อกให้คุณคนเดียว หมอท่านอื่นแก้ไขไม่ได้">
            <span className="flex items-center gap-1.5 text-sm font-extrabold text-[#0e4a9a]"><Ico name="lock" />กำลังตรวจเคสนี้</span>
            {canApprove && (
              <div className="flex min-w-[14rem] flex-1 items-center gap-3">
                <span className="whitespace-nowrap text-xs font-bold text-gray-500">ความคืบหน้า {doneN}/{tasks.length}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#e6eefa]">
                  <span className="block h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(pct, 3)}%`, background: "linear-gradient(90deg,#4f95ea,#1259bd)" }} />
                </span>
                <span className="flex items-center gap-1">
                  {tasks.map((k, i) => (
                    <button
                      key={k.key}
                      type="button"
                      onClick={() => go(k.target)}
                      title={`${k.label} — ${k.detail}`}
                      aria-label={`${k.label}: ${k.detail}`}
                      className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-extrabold transition hover:scale-110 ${
                        k.done ? "bg-[#1259bd] text-white" : k === nextTask ? "border-2 border-[#1259bd] bg-white text-[#1259bd]" : "border border-[#d6e3f5] bg-white text-gray-400"
                      }`}
                    >
                      {k.done ? "✓" : i + 1}
                    </button>
                  ))}
                </span>
                {nextTask && <span className="hidden whitespace-nowrap text-xs font-semibold text-[#1259bd] md:inline">ต่อไป: {nextTask.label}</span>}
              </div>
            )}
            <button
              type="button"
              onClick={async () => { await releaseCase(t.id, sessionDoc); router.push("/pick"); }}
              title="ไม่ตรวจเคสนี้แล้ว ส่งกลับเข้าคิวกลางให้หมอท่านอื่นเลือกได้"
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-[#f0616d] bg-white px-3 py-1.5 text-xs font-bold text-[#c0392b] hover:bg-[#fff1f2]"
            >
              <Ico name="refresh" />คืนเข้าคิวกลาง
            </button>
          </div>
        );
      })()}
      {/* ข้อมูลผู้รับบริการ — การ์ดเดียว ให้แพทย์เทียบกับตัวบุคคลตรงหน้า */}
      <section id="sec-patient" className="no-print scroll-mt-4 relative mb-4 overflow-hidden rounded-3xl p-6 text-white shadow-lg shadow-blue-700/20 print:hidden" style={{ background: "linear-gradient(135deg,#2a7fe8 0%,#1259bd 60%,#0d4296 100%)" }}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-bold tracking-wide text-white/80">ผู้รับบริการ</div>
            <div className="mt-1 text-4xl font-extrabold leading-tight">{c.name}</div>
            <div className="mt-1 text-sm font-semibold text-white/90">{c.hn} · {c.gender} · อายุ {c.age} ปี · โทร {c.phone}</div>
          </div>
        </div>
        {(() => {
          const val = (k: string) => t.results.find((r) => r.item === k)?.value;
          const bp = val("ความดันตัวบน (SBP)") && val("ความดันตัวล่าง (DBP)") ? `${Math.round(Number(val("ความดันตัวบน (SBP)")))}/${Math.round(Number(val("ความดันตัวล่าง (DBP)")))}` : null;
          const items: [string, string | null, string][] = [
            ["น้ำหนัก", val("น้ำหนัก") ?? null, "kg"],
            ["ส่วนสูง", val("ส่วนสูง") ?? null, "cm"],
            ["ดัชนีมวลกาย (BMI)", val("BMI") ?? null, "kg/m²"],
            ["ความดันโลหิต", bp, "mmHg"],
            ["ชีพจร", val("ชีพจร") ?? null, "ครั้ง/นาที"],
          ];
          return (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {items.map(([l, v, u]) => (
                <div key={l} className="rounded-2xl bg-white/15 px-3 py-2">
                  <div className="text-[11px] font-semibold text-white/75">{l}</div>
                  <div className="text-xl font-extrabold leading-tight">{v ?? "—"} <span className="text-[11px] font-semibold text-white/75">{v ? u : ""}</span></div>
                </div>
              ))}
            </div>
          );
        })()}
        <div className="mt-4 grid gap-x-6 gap-y-2 border-t border-white/25 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["แพ็กเกจ", pkg.short],
            ["ที่มา", t.companyId ? companyOf(t.companyId)?.name ?? "องค์กร" : "บุคคลทั่วไป (รายบุคคล)"],
            ["วันที่ตรวจ", t.date],
            ["รหัสรายการ", `TXN #${String(t.txn).padStart(3, "0")}${c.organizeId ? " · " + c.organizeId : ""}`],
          ].map(([l, v]) => (
            <div key={l}>
              <div className="text-[11px] font-semibold text-white/70">{l}</div>
              <div className="font-bold">{v}</div>
            </div>
          ))}
        </div>
      </section>
      {done && (
        <div className="no-print mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          ✓ อนุมัติแล้ว — รายงานปลดล็อกพร้อมออก PDF ฉบับสมบูรณ์
        </div>
      )}
      {verifying && (
        <div className="no-print mb-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-500">
          <Ico name="refresh" />กำลังเทียบค่ากับ MIS…
        </div>
      )}
      {v?.state === "same" && (
        <div className="no-print mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
          ✓ ค่าตรงกับ MIS ณ {new Date(v.at).toLocaleTimeString("th-TH")} · ดึงมาเก็บเมื่อ{" "}
          {t.snapshotAt ? new Date(t.snapshotAt).toLocaleString("th-TH") : "—"}
        </div>
      )}
      {v?.state === "error" && (
        <div className="no-print mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          <Ico name="alert" />เทียบค่ากับ MIS ไม่ได้ ({v.msg}) — อนุมัติได้ แต่ค่าที่เห็นอาจไม่ใช่ค่าล่าสุดใน MIS{" "}
          <button onClick={() => void checkMis()} className="underline">
            ลองใหม่
          </button>
        </div>
      )}
      {v?.state === "changed" && (
        <div className="no-print mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          <div className="font-semibold">
            {v.diffs.every((d) => d.ours === "—")
              ? "มีผลตามมาเพิ่มใน MIS หลังจากดึงมาทำใบประเมิน — ดึงเข้ามาก่อนอนุมัติ"
              : "ผลตรวจหรือหน่วยที่เก็บไว้ต่างจาก MIS กรุณาดึงข้อมูลล่าสุดก่อนอนุมัติ"}
          </div>
          <table className="mt-2 text-xs">
            <thead className="text-red-600">
              <tr>
                <th className="pr-6 text-left font-medium">รายการ</th>
                <th className="pr-6 text-left font-medium">ค่าที่เราเก็บไว้</th>
                <th className="text-left font-medium">ค่าใน MIS ตอนนี้</th>
              </tr>
            </thead>
            <tbody>
              {v.diffs.map((d) => (
                <tr key={d.item}>
                  <td className="pr-6">{d.item}</td>
                  <td className="pr-6 font-mono line-through opacity-70">{d.ours}</td>
                  <td className="font-mono font-semibold">{d.mis}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            onClick={useLatest}
            className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            <Ico name="refresh" />ใช้ค่าล่าสุดจาก MIS (ต้องรับทราบรายการผิดปกติใหม่)
          </button>
        </div>
      )}
      {canApprove && !sessionDoc && (
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span><Ico name="lock" />ต้อง login ด้วยบัญชีแพทย์จึงจะติกรับทราบ/อนุมัติได้ — ตอนนี้ดูผลแบบอ่านอย่างเดียว</span>
          <Link
            href={`/login?next=/review/${t.id}`}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            <Ico name="lock" />login แพทย์
          </Link>
        </div>
      )}
      {canApprove && pendingItems.length > 0 && (
        <div className="no-print mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Ico name="clock" />ยังรอผล: <b>{pendingItems.map((p) => p.item).join(", ")}</b> — อนุมัติตอนนี้จะเป็น
          <b> ฉบับแรก</b> (รายงานระบุ “รอผล”) เมื่อผลมาครบ ระบบจะให้อนุมัติ <b>ฉบับเพิ่มเติม</b> แยกอีกครั้ง
        </div>
      )}

      {needsPe && (
        <div id="sec-pe" className="scroll-mt-4 mb-4">
          <PhysicalExamForm value={pe} onChange={setPe} disabled={approved || !sessionDoc || lockedByOther} />
        </div>
      )}

      {/* ตารางผลตรวจ — แพทย์ดูค่าจริง */}
      <section id="sec-acks" className="scroll-mt-4 rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-700">ผลตรวจทั้งหมด (ดูค่าจริง)</h2>
        {canApprove && !v2 && attention.length > 0 && (
          <div className="no-print mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2">
            <span className="text-sm font-semibold text-violet-900">ต้องรับทราบ {attention.length} รายการ</span>
            <span className="h-2 w-40 overflow-hidden rounded-full bg-violet-100">
              <span
                className="block h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${Math.round((ackedCount / attention.length) * 100)}%` }}
              />
            </span>
            <span className="text-xs text-violet-800">
              {ackedCount}/{attention.length}
            </span>
            {acksDone ? (
              <span className="ml-auto text-xs font-semibold text-emerald-700">✓ รับทราบครบแล้ว</span>
            ) : (
              <>
              <button
                type="button"
                disabled={!sessionDoc || lockedByOther}
                onClick={() => setAcks((a) => ({ ...a, ...Object.fromEntries(attention.map((r) => [r.item, true])) }))}
                className="ml-auto rounded-lg border-2 border-emerald-600 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
              >
                ✓ รับทราบทุกรายการที่เหลือ ({attention.length - ackedCount})
              </button>
              <button
                type="button"
                onClick={goNextAck}
                className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
              >
                ไปรายการถัดไปที่ยังไม่รับทราบ ↓
              </button>
              </>
            )}
          </div>
        )}
        {(() => {
          const GRID = "lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,0.9fr)_172px_minmax(0,1.5fr)_108px]";
          const rows = t.results.filter((r) => !(needsPe && r.item === PE_ITEM)); // ตรวจร่างกายบันทึกในฟอร์มด้านล่าง
          const order: string[] = [];
          [...rows.map((r) => r.group), ...pendingItems.map((p) => p.group)].forEach((g) => { if (!order.includes(g)) order.push(g); });
          const label = (fl: Flag) => (fl === "abnormal" ? "ผิดปกติ" : fl === "borderline" ? "ใกล้เกณฑ์" : "ปกติ");
          const setFlag = (r: { item: string; flag: Flag }, v: Flag) =>
            setOverrides((m) => {
              const n = { ...m };
              if (v === r.flag) delete n[r.item];
              else n[r.item] = v;
              return n;
            });
          return (
            <div className="space-y-3">
              {v2 ? (
                canApprove && (
                  <div className="no-print flex flex-wrap items-center gap-3 rounded-2xl border border-[#bcd8ff] bg-[#eef5ff] px-4 py-2.5">
                    <span className="text-sm font-bold text-[#0e4a9a]">อ่านผลทีละกลุ่ม แล้วกด “รับทราบกลุ่มนี้” {ackGroups.filter((g) => gAcks[g]).length}/{ackGroups.length}</span>
                    <span className="h-2 w-32 overflow-hidden rounded-full bg-white">
                      <span className="block h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${ackGroups.length ? Math.round((ackGroups.filter((g) => gAcks[g]).length / ackGroups.length) * 100) : 0}%` }} />
                    </span>
                    <button
                      type="button"
                      disabled={!sessionDoc || lockedByOther}
                      onClick={() => {
                        setGAcks(Object.fromEntries(ackGroups.map((g) => [g, true])));
                        setAcks((a) => ({ ...a, ...Object.fromEntries(attention.map((r) => [r.item, true])) }));
                      }}
                      className="ml-auto rounded-lg border-2 border-emerald-600 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
                    >
                      ✓ รับทราบทุกกลุ่ม
                    </button>
                  </div>
                )
              ) : null}
              {order.map((g) => {
                const gr = rows.filter((r) => r.group === g);
                const gp = pendingItems.filter((p) => p.group === g);
                const abn = gr.filter((r) => eff(r) !== "normal").length;
                const isOpen = true; // แพทย์ต้องเห็นผลทุกรายการ — ไม่พับ
                const gDone = !!gAcks[g];
                const toggleG = () => {
                  const on = !gDone;
                  setGAcks((m) => ({ ...m, [g]: on }));
                  setAcks((a) => ({ ...a, ...Object.fromEntries(gr.filter((r) => eff(r) !== "normal").map((r) => [r.item, on])) }));
                };
                return (
                  <div key={g} className="overflow-hidden rounded-2xl border border-[#d6e3f5] bg-white">
                    {true ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" style={{ background: abn > 0 ? "linear-gradient(90deg,#fff1e0,#fffaf2)" : "linear-gradient(90deg,#eaf2fe,#f6f9ff)" }}>
                      <div className="flex items-center gap-2 text-sm font-extrabold text-[#0e4a9a]">
                        
                        {groupThai(g).th}
                        {groupThai(g).en && <span className="text-[11px] font-semibold text-[#6b8bb8]">{groupThai(g).en}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span className="rounded-full bg-white px-2 py-0.5 text-[#4a6fa5]">{gr.length + gp.length} รายการ</span>
                        {abn > 0 ? (
                          <span className="rounded-full bg-[#fde4e4] px-2 py-0.5 text-[#c0392b]">ต้องดู {abn}</span>
                        ) : (
                          <span className="rounded-full bg-[#d3f5e0] px-2 py-0.5 text-[#1b7a4b]">ปกติทั้งกลุ่ม</span>
                        )}
                        
                      </div>
                        {v2 && canApprove && gr.length > 0 && (
                          <button
                            type="button"
                            disabled={!sessionDoc || lockedByOther}
                            onClick={toggleG}
                            aria-pressed={gDone}
                            className={`ml-1 rounded-xl border-2 px-4 py-1.5 text-sm font-bold transition disabled:opacity-40 ${gDone ? "border-emerald-600 bg-emerald-600 text-white" : "border-[#1259bd] bg-white text-[#1259bd] hover:bg-[#eef5ff]"}`}
                          >
                            {gDone ? "✓ รับทราบแล้ว" : "รับทราบกลุ่มนี้"}
                          </button>
                        )}
                      </div>
                    ) : (
                    <button
                      type="button"
                      onClick={() => setOpenG((m) => ({ ...m, [g]: !isOpen }))}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
                      style={{ background: abn > 0 ? "linear-gradient(90deg,#fff1e0,#fffaf2)" : "linear-gradient(90deg,#eaf2fe,#f6f9ff)" }}
                    >
                      <div className="flex items-center gap-2 text-sm font-extrabold text-[#0e4a9a]">
                        <span className={`inline-block transition ${isOpen ? "rotate-90" : ""}`}>▸</span>
                        {groupThai(g).th}
                        {groupThai(g).en && <span className="text-[11px] font-semibold text-[#6b8bb8]">{groupThai(g).en}</span>}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        <span className="rounded-full bg-white px-2 py-0.5 text-[#4a6fa5]">{gr.length + gp.length} รายการ</span>
                        {abn > 0 ? (
                          <span className="rounded-full bg-[#fde4e4] px-2 py-0.5 text-[#c0392b]">ต้องดู {abn}</span>
                        ) : (
                          <span className="rounded-full bg-[#d3f5e0] px-2 py-0.5 text-[#1b7a4b]">ปกติทั้งกลุ่ม</span>
                        )}
                        <span className="text-[11px] font-semibold text-[#4a6fa5]">{isOpen ? "ซ่อน" : "ดูค่า"}</span>
                      </div>
                    </button>
                    )}
                    {isOpen && (<>
                    <div className={`hidden gap-3 border-y border-[#e5edf8] bg-[#f8fafe] px-4 py-1.5 text-[11px] font-bold text-gray-500 lg:grid ${GRID}`}>
                      <div>รายการตรวจ</div>
                      <div>ผลตรวจ</div>
                      <div>ค่าอ้างอิง</div>
                      <div>สถานะ</div>
                      <div>หมายเหตุ</div>
                      <div className="text-center">รับทราบ</div>
                    </div>
                    {gr.map((r) => {
                      const f = eff(r);
                      const edited = !!overrides[r.item] && overrides[r.item] !== r.flag;
                      const mustNote = edited && r.flag !== "borderline";
                      const tl = thaiLab(r.item);
                      const fullText = FULL_TEXT_ITEMS.has(r.item);
                      const ro = !sessionDoc || lockedByOther;
                      const bg =
                        canApprove && f !== "normal" && acks[r.item]
                          ? "bg-emerald-50/60"
                          : f === "abnormal"
                            ? "bg-red-50"
                            : f === "borderline"
                              ? "bg-amber-50"
                              : "";
                      return (
                        <div key={r.item} className={`border-t border-gray-100 first:border-t-0 ${bg}`}>
                          <div
                            {...(canApprove && f !== "normal" && !acks[r.item] ? { "data-ack-pending": "" } : {})}
                            className={`grid items-start gap-x-3 gap-y-2 border-l-4 px-4 py-2.5 ${GRID} ${
                              f === "normal" ? "border-transparent" : canApprove && acks[r.item] ? "border-emerald-400" : f === "abnormal" ? "border-red-500" : "border-amber-400"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-gray-900">{tl.th}</div>
                              {tl.med && <div className="text-[11px] text-gray-500">{tl.med}</div>}
                              {tl.desc && f !== "normal" && <div className="mt-0.5 text-[11px] text-gray-400">{tl.desc}</div>}
                            </div>
                            <div className={`font-mono text-base font-bold ${f === "abnormal" ? "text-red-600" : "text-gray-900"}`}>
                              {fullText ? (
                                <span className="font-sans text-xs font-medium text-gray-500">ดูผลอ่านเต็มด้านล่าง ↓</span>
                              ) : (
                                <>
                                  {r.value}
                                  {r.unit && <span className="ml-1 font-sans text-xs font-medium text-gray-500">{r.unit}</span>}
                                </>
                              )}
                            </div>
                            <div className="text-xs text-gray-600">
                              <span className="lg:hidden text-gray-400">ค่าอ้างอิง: </span>
                              {r.ref || "—"}
                            </div>
                            <div>
                              {canApprove ? (
                                <>
                                  <div className="inline-flex overflow-hidden rounded-xl border border-gray-300" role="group" aria-label={`สถานะ ${tl.th}`}>
                                    <button
                                      type="button"
                                      disabled={ro}
                                      aria-pressed={f === "normal"}
                                      onClick={() => setFlag(r, "normal")}
                                      className={`px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 ${f === "normal" ? "bg-[#14a874] text-white" : "bg-white text-gray-500 hover:bg-[#effaf4]"}`}
                                    >
                                      ปกติ
                                    </button>
                                    <button
                                      type="button"
                                      disabled={ro}
                                      aria-pressed={f === "abnormal"}
                                      onClick={() => setFlag(r, "abnormal")}
                                      className={`border-l border-gray-300 px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 ${f === "abnormal" ? "bg-[#e5484d] text-white" : "bg-white text-gray-500 hover:bg-[#fff1f2]"}`}
                                    >
                                      ไม่ปกติ
                                    </button>
                                  </div>
                                  {f === "borderline" && <div className="mt-1 text-[11px] font-bold text-[#a86400]">⚠ ระบบแจ้งใกล้เกณฑ์ — แพทย์เลือกผลเอง</div>}
                                  {mustNote && <div className="mt-1 text-[10px] font-bold text-[#4b3fc4]">แพทย์แก้ (ระบบแจ้ง: {label(r.flag)})</div>}
                                </>
                              ) : (
                                <FlagTag flag={f} />
                              )}
                            </div>
                            <div>
                              {canApprove && !mustNote && !(itemNotes[r.item] ?? "").trim() && !noteOpen[r.item] ? (
                                <button type="button" disabled={ro} onClick={() => setNoteOpen((m) => ({ ...m, [r.item]: true }))} className="rounded-lg px-2 py-1 text-xs font-semibold text-[#1259bd] hover:bg-[#eef5ff] disabled:opacity-40">
                                  ＋ หมายเหตุ
                                </button>
                              ) : canApprove ? (
                                <>
                                  <textarea
                                    value={itemNotes[r.item] ?? ""}
                                    onChange={(e) => setItemNotes((n) => ({ ...n, [r.item]: e.target.value }))}
                                    disabled={ro}
                                    maxLength={200}
                                    rows={1}
                                    placeholder={mustNote ? "ระบุเหตุผลที่แก้สถานะ (จำเป็น)" : "หมายเหตุ (ลงรายงาน)"}
                                    aria-label={`หมายเหตุ ${tl.th}`}
                                    className={`w-full resize-y rounded-lg border bg-white px-2 py-1.5 text-xs leading-snug focus:border-[#1f6fd6] focus:outline-none disabled:bg-gray-50 ${
                                      mustNote && !(itemNotes[r.item] ?? "").trim() ? "border-[#f0616d]" : "border-gray-300"
                                    }`}
                                  />
                                  {edited && !ro && (
                                    <div className="mt-1 flex flex-wrap gap-1">
                                      {NOTE_TEMPLATES.map((tpl) => (
                                        <button key={tpl} type="button" onClick={() => setItemNotes((n) => ({ ...n, [r.item]: tpl }))} className="rounded-full bg-[#eef5ff] px-2 py-0.5 text-[10px] font-medium text-[#1259bd] hover:bg-[#dbeafe]">
                                          {tpl}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="whitespace-pre-wrap text-xs text-gray-700">{savedNotes[r.item] ?? ""}</span>
                              )}
                            </div>
                            <div className="text-center">
                              {canApprove && f !== "normal" ? (
                                <button
                                  type="button"
                                  disabled={ro}
                                  aria-pressed={!!acks[r.item]}
                                  aria-label={`รับทราบ ${tl.th}`}
                                  onClick={() => setAcks((a) => ({ ...a, [r.item]: !a[r.item] }))}
                                  className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                                    acks[r.item] ? "border-emerald-600 bg-emerald-600 text-white" : "border-[#1f6fd6] bg-white text-[#1259bd] hover:bg-[#eef5ff]"
                                  }`}
                                >
                                  {acks[r.item] ? "✓ รับทราบแล้ว" : "รับทราบ"}
                                </button>
                              ) : (
                                <span className="text-[10px] text-gray-300">—</span>
                              )}
                            </div>
                          </div>
                          {fullText && (
                            <div className="px-4 pb-3">
                              <div className="rounded-2xl border border-[#d6e3f5] bg-white p-3">
                                <div className="mb-1 text-[11px] font-bold text-[#1259bd]">ผลอ่านเต็ม — {tl.th}</div>
                                <div className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800">{r.value}</div>
                                <div className="mt-1.5 text-[10px] text-gray-400">ฟอร์มรายงานเต็มตามที่โรงพยาบาลกำหนดจะเพิ่มภายหลัง</div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {gp.map((pi) => (
                      <div key={`pending-${pi.item}`} className="flex items-center gap-3 border-t border-gray-100 px-4 py-2.5 text-sm">
                        <span className="font-semibold text-gray-700">{thaiLab(pi.item).th}</span>
                        <span className="text-xs italic text-amber-700">รอผล</span>
                      </div>
                    ))}
                    </>)}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </section>

      {/* ฉบับเพิ่มเติมที่อนุมัติแล้ว */}
      {(t.addenda ?? []).map((a, i) => (
        <section key={a.at} className="mt-4 rounded-xl border border-violet-200 bg-white p-5">
          <h2 className="mb-2 text-sm font-semibold text-violet-900">
            ✓ ฉบับเพิ่มเติม (ฉบับที่ {i + 2}) — อนุมัติโดย {a.doctor} · {new Date(a.at).toLocaleString("th-TH")}
          </h2>
          <ul className="text-sm text-gray-700">
            {a.results.map((r) => (
              <li key={r.item}>
                {r.item}: <span className={`font-mono ${r.flag === "abnormal" ? "font-bold text-red-600" : ""}`}>{r.value}</span>
                <FlagTag flag={r.flag} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {/* อนุมัติฉบับเพิ่มเติม — ผลที่ตามมาหลังเซ็นฉบับแรก */}
      {addendumKey && (
        <section className="no-print mt-4 rounded-xl border-2 border-violet-300 bg-violet-50/40 p-5">
          <h2 className="text-sm font-semibold text-violet-900">ฉบับเพิ่มเติม — ผลที่ตามมาหลังอนุมัติฉบับแรก</h2>
          {addDone && (
            <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              ✓ อนุมัติฉบับเพิ่มเติมแล้ว — รายงานแสดงผลใหม่พร้อมลายเซ็น
            </div>
          )}
          {!addState && <p className="mt-2 text-xs text-gray-500"><Ico name="refresh" />กำลังตรวจผลใน MIS…</p>}
          {addState?.error && <p className="mt-2 text-xs text-red-600"><Ico name="alert" />ดึงผลจาก MIS ไม่ได้: {addState.error}</p>}
          {addState?.live && addResults.length === 0 && (
            <p className="mt-2 text-sm text-gray-600">
              <Ico name="clock" />ยังไม่มีผล {pendingItems.map((p) => p.item).join(", ")} ใน MIS — ระบบจะแจ้งในคิวงานเมื่อผลมา
            </p>
          )}
          {addResults.length > 0 && (
            <>
              <table className="mt-3 w-full text-sm">
                <thead className="bg-white text-left text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5">รายการ</th>
                    <th className="px-2 py-1.5">ผล</th>
                    <th className="px-2 py-1.5">ค่าอ้างอิง</th>
                    <th className="px-2 py-1.5">แพทย์รับทราบ</th>
                  </tr>
                </thead>
                <tbody>
                  {addResults.map((r) => (
                    <tr key={r.item} className={`border-t border-violet-100 ${r.flag === "abnormal" ? "bg-red-50/60" : ""}`}>
                      <td className="px-3 py-1.5">
                        {r.item}
                        <FlagTag flag={r.flag} />
                      </td>
                      <td className={`px-2 py-1.5 font-mono ${r.flag === "abnormal" ? "font-bold text-red-600" : ""}`}>{r.value}</td>
                      <td className="px-2 py-1.5 text-xs text-gray-600">{r.ref}</td>
                      <td className="px-2 py-1.5 text-center">
                        {r.flag !== "normal" ? (
                          <input
                            type="checkbox"
                            checked={!!addAcks[r.item]}
                            disabled={!sessionDoc || lockedByOther}
                            onChange={() => setAddAcks((a) => ({ ...a, [r.item]: !a[r.item] }))}
                            className="h-4 w-4 accent-violet-700 disabled:opacity-40"
                            aria-label={`รับทราบ ${r.item} (ฉบับเพิ่มเติม)`}
                          />
                        ) : (
                          <span className="text-[10px] text-gray-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {pendingItems.length > addResults.length && (
                <p className="mt-2 text-xs text-amber-700">
                  ยังรอ: {pendingItems.filter((p) => !addResults.some((r) => r.item === p.item)).map((p) => p.item).join(", ")}
                  {" "}— จะออกเป็นฉบับถัดไป
                </p>
              )}
              <textarea
                value={addNote}
                onChange={(e) => setAddNote(e.target.value)}
                disabled={!sessionDoc || lockedByOther}
                rows={2}
                placeholder="ความเห็นแพทย์สำหรับฉบับเพิ่มเติม (พิมพ์ลงรายงาน)"
                className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-xs text-gray-500">
                  {!sessionDoc
                    ? "ต้อง login ด้วยบัญชีแพทย์"
                    : !signUrl
                      ? "ยังไม่มีลายเซ็นของแพทย์ใน Master Data"
                      : !addAcksDone
                        ? "ต้องรับทราบรายการผิดปกติครบก่อน"
                        : `ลงชื่อในนาม ${sessionDoc}`}
                </span>
                <button
                  onClick={approveAddendum}
                  disabled={!sessionDoc || !signUrl || !addAcksDone}
                  className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:bg-gray-300"
                >
                  ✓ อนุมัติฉบับเพิ่มเติม (e-sign)
                </button>
              </div>
            </>
          )}
        </section>
      )}


      {/* ภาพ EKG ที่เจ้าหน้าที่แนบ — แพทย์ดูแล้วบันทึกผลอ่านเอง */}
      {pkg.hasEkg && (
        <section id="sec-ekg" className="mt-4 scroll-mt-4 rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-gray-700">
            คลื่นไฟฟ้าหัวใจ (EKG){" "}
            <span className="font-normal text-gray-400">— ไฟล์ภาพจากเครื่องตรวจ</span>
          </h2>
          {t.ekgImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={t.ekgImage} alt="คลื่นไฟฟ้าหัวใจ (EKG)" className="w-full rounded border border-gray-200" />
          ) : (
            <div
              className={`rounded border border-dashed p-6 text-center text-xs ${
                approved ? "border-gray-300 bg-gray-50 text-gray-400" : "border-red-300 bg-red-50 text-red-700"
              }`}
            >
              {approved
                ? "ไม่มีไฟล์ภาพ EKG แนบไว้"
                : "ยังไม่มีภาพ EKG — อนุมัติไม่ได้จนกว่าเจ้าหน้าที่จะแนบภาพ (ให้เจ้าหน้าที่แนบแล้วส่งเคสมาใหม่)"}
            </div>
          )}
          <div className="mt-4">
            <div className="mb-2 text-xs font-semibold text-gray-700">
              ผลอ่าน EKG โดยแพทย์ <span className="font-normal text-gray-400">(พิมพ์ลงรายงาน)</span>
            </div>
            <div className="flex gap-2">
              {(["ปกติ", "ผิดปกติ"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setEkgResult(v)}
                  disabled={approved || !sessionDoc || !ekgImageOk}
                  aria-pressed={ekgResult === v}
                  className={`rounded-lg border px-4 py-1.5 text-sm font-medium disabled:opacity-60 ${
                    ekgResult === v
                      ? v === "ปกติ"
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-red-600 bg-red-600 text-white"
                      : "border-gray-300 text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {v === "ปกติ" ? "✓ ปกติ" : "ผิดปกติ"}
                </button>
              ))}
            </div>
            <textarea
              value={ekgText}
              onChange={(e) => setEkgText(e.target.value)}
              disabled={approved || !sessionDoc || lockedByOther}
              rows={2}
              placeholder={
                ekgResult === "ผิดปกติ"
                  ? "ระบุสิ่งที่พบ (จำเป็น) เช่น Sinus bradycardia, HR 52 bpm, LVH"
                  : "รายละเอียดเพิ่มเติม (ถ้ามี) เช่น Normal sinus rhythm, HR 72 bpm"
              }
              className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none disabled:bg-gray-50"
            />
            {!approved && !ekgDone && (
              <div className="mt-1 text-[11px] text-amber-700">
                {!ekgImageOk
                  ? "ต้องมีภาพ EKG ก่อนจึงอ่านผลและอนุมัติได้"
                  : ekgResult === "ผิดปกติ"
                    ? "ระบุสิ่งที่พบก่อนอนุมัติ"
                    : "เลือกผลอ่าน EKG ก่อนอนุมัติ"}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ความเห็นแพทย์ */}
      <section className="mt-4 rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-2 text-sm font-semibold text-gray-700">
          ความเห็น / คำแนะนำแพทย์ <span className="font-normal text-gray-400">(พิมพ์ลงรายงาน)</span>
        </h2>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={approved || !sessionDoc || lockedByOther}
          rows={3}
          placeholder="เช่น แนะนำตรวจ HbA1c ซ้ำใน 3 เดือน, ปรึกษาอายุรแพทย์ต่อมไร้ท่อ"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none disabled:bg-gray-50"
        />
      </section>

      {/* e-sign + อนุมัติ */}
      <section id="sec-sign" className="mt-4 scroll-mt-4 rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            {sessionDoc ? (
              <div className="no-print mb-2 flex items-center gap-2">
                <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">
                  <Ico name="stethoscope" />ลงชื่อในนาม: {sessionDoc}
                </span>
                <button
                  onClick={logout}
                  className="text-[11px] text-gray-400 hover:underline"
                >
                  ออกจากระบบ
                </button>
              </div>
            ) : (
              !approved && (
                <div className="no-print mb-2 text-xs text-red-500">
                  ยังไม่ได้ login ในฐานะแพทย์
                </div>
              )
            )}
            {(approved || sessionDoc) && (
              <SignPad
                label="e-sign แพทย์ผู้อนุมัติผล"
                saved={approved ? t.signDoctor : signUrl ?? undefined}
                onSave={(url) => setSignUrl(url)}
                saveLabel="ยืนยันลายเซ็น"
              />
            )}
            <div className="no-print mt-1 max-w-xs text-[10px] text-gray-400">
              ลายเซ็นดึงจาก Master Data ของแพทย์ที่ login อัตโนมัติ — กด “แก้ไขลายเซ็น”
              เพื่อวาดใหม่เฉพาะรายการนี้
            </div>
          </div>
          <div className="text-right">
            {approved ? (
              <div className="text-sm text-gray-600">
                <div className="font-semibold text-emerald-700">อนุมัติแล้ว</div>
                <div className="text-xs">
                  {t.doctor} · {t.review?.reviewedAt ?? "-"}
                </div>
                {t.review?.note && (
                  <div className="mt-1 max-w-xs rounded bg-gray-50 px-2 py-1 text-xs text-gray-600">
                    “{t.review.note}”
                  </div>
                )}
              </div>
            ) : (
              <div className="no-print max-w-[14rem] text-xs text-gray-500">
                ตรวจครบแล้วกดปุ่ม <b>อนุมัติ</b> ที่แถบด้านล่างของหน้าจอ
              </div>
            )}
          </div>
        </div>
      </section>

      {/* แถบอนุมัติ — ติดขอบล่างจอ แพทย์ไม่ต้องเลื่อนกลับไปหาปุ่ม */}
      {(canApprove || approved) && (
        <div className="no-print sticky bottom-3 z-20 mt-5">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-violet-200 bg-white/95 px-4 py-3 shadow-lg shadow-violet-900/10 backdrop-blur">
            {approved ? (
              <>
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-100">✓</span>
                  อนุมัติแล้ว · {t.doctor}
                </div>
                <div className="ml-auto flex items-center gap-2">
                  <Link
                    href={`/report/${t.id}`}
                    className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    เปิดรายงาน
                  </Link>
                  {nextCase && (
                    <Link
                      href={`/review/${nextCase.id}`}
                      className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
                    >
                      เคสถัดไป → <span className="font-normal opacity-80">(เหลือ {queue.length})</span>
                    </Link>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex min-w-[10rem] flex-1 items-center gap-3">
                  <span className="whitespace-nowrap text-xs font-bold text-[#0e4a9a]">อ่านผลมาแล้ว {scrollPct}%</span>
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#e6eefa]">
                    <span className="block h-full rounded-full bg-[#19b5d6] transition-all" style={{ width: `${Math.max(scrollPct, 2)}%` }} />
                  </span>
                </div>
                <div className="ml-auto flex items-center gap-3">
                  <span className={`text-xs ${canClickApprove ? "font-semibold text-emerald-700" : "text-gray-500"}`}>
                    {canClickApprove ? "พร้อมอนุมัติ ✓" : blockReason}
                  </span>
                  <button
                    onClick={() => void approve()}
                    disabled={!canClickApprove}
                    className="rounded-xl bg-violet-700 px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-violet-800 disabled:bg-gray-300 disabled:shadow-none"
                  >
                    {pendingItems.length > 0 ? "✓ อนุมัติฉบับแรก" : "✓ อนุมัติผลตรวจ"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
