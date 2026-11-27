"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  DOCTOR_SESSION_KEY,
  getAllDoctors,
  customerOf,
  packageOf,
  companyOf,
} from "@/lib/data";
import { fetchMisResults, useCheckup } from "@/lib/store";
import type { MisResults } from "@/lib/mis/types";
import { applyMapping } from "@/lib/mapping";

// ผลการเทียบ snapshot ของเรากับค่าใน MIS ตอนนี้ (ก่อนแพทย์เซ็น)
type Verify =
  | { state: "same"; at: string }
  | { state: "changed"; live: MisResults; diffs: { item: string; ours: string; mis: string }[] }
  | { state: "error"; msg: string };

function diffResults(ours: { item: string; value: string }[], live: MisResults) {
  const a = new Map(ours.map((r) => [r.item, r.value]));
  const b = new Map(live.items.map((r) => [r.item, r.value]));
  const out: { item: string; ours: string; mis: string }[] = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    if (k === PE_ITEM) continue; // แพทย์บันทึกเองในระบบเรา ไม่เทียบกับ MIS
    if (a.get(k) !== b.get(k)) out.push({ item: k, ours: a.get(k) ?? "—", mis: b.get(k) ?? "(ไม่มีใน MIS)" });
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

function ReviewInner() {
  const params = useParams<{ id: string }>();
  const { txns, approveReview, refreshSnapshot, addAddendum, config } = useCheckup();
  const t = txns.find((x) => x.id === params.id);

  const [acks, setAcks] = useState<Record<string, boolean>>(t?.review?.acks ?? {});
  const [note, setNote] = useState(t?.review?.note ?? "");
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
  const verifyKey = t?.vn && t.step === "checklist" ? `${t.vn}:${t.snapshotHash}` : null;
  async function checkMis(): Promise<Verify | null> {
    if (!t?.vn || !verifyKey) return null;
    let v: Verify;
    try {
      const live = await fetchMisResults(t.vn);
      v =
        live.hash === t.snapshotHash
          ? { state: "same", at: live.fetchedAt }
          : { state: "changed", live, diffs: diffResults(t.results, live) };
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

  const attention = useMemo(
    () => (t ? t.results.filter((r) => r.flag !== "normal" && r.item !== PE_ITEM) : []),
    [t]
  );
  const acksDone = attention.every((r) => acks[r.item]);

  if (!t) return <div className="text-gray-500">ไม่พบรายการ (TXN นี้)</div>;

  const c = customerOf(t.hn);
  const pkg = packageOf(t.packageId);
  const approved = ["signed", "issued"].includes(t.step);
  const canApprove = t.step === "checklist";
  const pendingItems = t.pending ?? [];
  // แพ็กเกจที่มี EKG ต้องอ่านผลก่อนอนุมัติ · ผิดปกติต้องระบุรายละเอียด
  // แพ็กเกจที่มีตรวจร่างกาย ต้องบันทึกครบทุกระบบก่อนอนุมัติ
  const needsPe = (config.packages[t.packageId] ?? []).includes(PE_ITEM);
  const peDone = !needsPe || peMissing(pe).length === 0;
  const ekgDone = !pkg.hasEkg || ekgResult === "ปกติ" || (ekgResult === "ผิดปกติ" && ekgText.trim() !== "");

  // เคสถัดไปที่รอแพทย์ — ลำดับเดียวกับแท็บ "รอแพทย์" (ผิดปกติมากก่อน แล้วมาก่อนทำก่อน)
  const abn = (x: typeof t) => x.results.filter((r) => r.flag === "abnormal").length;
  const queue = txns
    .filter((x) => x.step === "checklist" && x.id !== t.id)
    .sort((a, b) => abn(b) - abn(a) || (a.date === b.date ? a.txn - b.txn : a.date < b.date ? -1 : 1));
  const nextCase = queue[0];

  async function approve() {
    if (!t || !signUrl || !acksDone || !ekgDone || !peDone || !sessionDoc || misChanged) return;
    // เทียบกับ MIS อีกรอบตอนกดเซ็น — กันกรณี LIS แก้ค่าระหว่างที่แพทย์กำลังอ่าน
    const latest = await checkMis();
    if (latest?.state === "changed") return;
    approveReview(
      t.id,
      {
        acks,
        note,
        ...(pkg.hasEkg && ekgResult ? { ekg: { result: ekgResult, text: ekgText.trim() } } : {}),
        ...(needsPe ? { pe } : {}),
      },
      sessionDoc,
      signUrl
    );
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
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/process" className="text-xs text-gray-500 hover:underline">
            ← คิวงาน
          </Link>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="text-lg font-bold">แพทย์ตรวจทานผลและอนุมัติ</h1>
            <StepBadge step={t.step} />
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
          {nextCase ? (
            <Link
              href={`/review/${nextCase.id}`}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                approved ? "bg-teal-700 text-white hover:bg-teal-800" : "border border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              เคสถัดไป → <span className="font-normal opacity-80">(เหลือ {queue.length})</span>
            </Link>
          ) : (
            approved && <span className="text-xs text-gray-500">ไม่มีเคสรอรีวิวแล้ว 🎉</span>
          )}
        </div>
      </div>

      {done && (
        <div className="no-print mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          ✓ อนุมัติแล้ว — รายงานปลดล็อกพร้อมออก PDF ฉบับสมบูรณ์
        </div>
      )}
      {verifying && (
        <div className="no-print mb-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-500">
          ⟳ กำลังเทียบค่ากับ MIS…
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
          ⚠️ เทียบค่ากับ MIS ไม่ได้ ({v.msg}) — อนุมัติได้ แต่ค่าที่เห็นอาจไม่ใช่ค่าล่าสุดใน MIS{" "}
          <button onClick={() => void checkMis()} className="underline">
            ลองใหม่
          </button>
        </div>
      )}
      {v?.state === "changed" && (
        <div className="no-print mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          <div className="font-semibold">
            {v.diffs.every((d) => d.ours === "—")
              ? "📥 มีผลตามมาเพิ่มใน MIS หลังจากดึงมาทำใบประเมิน — ดึงเข้ามาก่อนอนุมัติ"
              : "⛔ ค่าใน MIS เปลี่ยนหลังจากดึงมาทำใบประเมิน — ยังอนุมัติไม่ได้"}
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
            ⟳ ใช้ค่าล่าสุดจาก MIS (ต้องรับทราบรายการผิดปกติใหม่)
          </button>
        </div>
      )}
      {canApprove && !sessionDoc && (
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>🔒 ต้อง login ด้วยบัญชีแพทย์จึงจะติกรับทราบ/อนุมัติได้ — ตอนนี้ดูผลแบบอ่านอย่างเดียว</span>
          <Link
            href={`/login?next=/review/${t.id}`}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            🔐 login แพทย์
          </Link>
        </div>
      )}
      {canApprove && pendingItems.length > 0 && (
        <div className="no-print mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          ⏳ ยังรอผล: <b>{pendingItems.map((p) => p.item).join(", ")}</b> — อนุมัติตอนนี้จะเป็น
          <b> ฉบับแรก</b> (รายงานระบุ “รอผล”) เมื่อผลมาครบ ระบบจะให้อนุมัติ <b>ฉบับเพิ่มเติม</b> แยกอีกครั้ง
        </div>
      )}
      {canApprove && sessionDoc && !done && (
        <div className="no-print mb-4 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
          รายงานจะออกได้ก็ต่อเมื่อแพทย์ (1) รับทราบรายการผิดปกติครบทุกข้อ (2) บันทึกการตรวจร่างกาย (และผลอ่าน EKG ถ้ามี) (3) e-sign อนุมัติในหน้านี้
        </div>
      )}

      {/* ตารางผลตรวจ — แพทย์ดูค่าจริง */}
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-700">ผลตรวจทั้งหมด (ดูค่าจริง)</h2>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-3 py-1.5">กลุ่ม</th>
              <th className="px-2 py-1.5">รายการ</th>
              <th className="px-2 py-1.5">ผล</th>
              <th className="px-2 py-1.5">หน่วย</th>
              <th className="px-2 py-1.5">ค่าอ้างอิง</th>
              {canApprove && <th className="px-2 py-1.5">แพทย์รับทราบ</th>}
            </tr>
          </thead>
          <tbody>
            {t.results
              .filter((r) => !(needsPe && r.item === PE_ITEM)) // บันทึกในฟอร์มตรวจร่างกายด้านล่าง
              .map((r) => (
              <tr
                key={r.item}
                className={`border-t border-gray-50 ${
                  r.flag === "abnormal" ? "bg-red-50/60" : r.flag === "borderline" ? "bg-amber-50/60" : ""
                }`}
              >
                <td className="px-3 py-1.5 text-xs text-gray-500">{r.group}</td>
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
                <td className="px-2 py-1.5 text-xs text-gray-500">{r.unit}</td>
                <td className="px-2 py-1.5 text-xs text-gray-600">{r.ref}</td>
                {canApprove && (
                  <td className="px-2 py-1.5 text-center">
                    {r.flag !== "normal" ? (
                      <input
                        type="checkbox"
                        checked={!!acks[r.item]}
                        disabled={!sessionDoc}
                        onChange={() => setAcks((a) => ({ ...a, [r.item]: !a[r.item] }))}
                        className="h-4 w-4 accent-violet-700 disabled:opacity-40"
                        aria-label={`รับทราบ ${r.item}`}
                      />
                    ) : (
                      <span className="text-[10px] text-gray-300">—</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {pendingItems.map((p) => (
              <tr key={`pending-${p.item}`} className="border-t border-gray-50">
                <td className="px-3 py-1.5 text-xs text-gray-500">{p.group}</td>
                <td className="px-2 py-1.5">{p.item}</td>
                <td colSpan={canApprove ? 4 : 3} className="px-2 py-1.5 text-xs italic text-amber-700">
                  รอผล
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {canApprove && (
          <div className="mt-2 text-xs text-gray-500">
            รับทราบแล้ว {attention.filter((r) => acks[r.item]).length}/{attention.length} รายการผิดปกติ
            {!acksDone && (
              <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-amber-700">
                ต้องรับทราบครบก่อนอนุมัติ
              </span>
            )}
          </div>
        )}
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
          {!addState && <p className="mt-2 text-xs text-gray-500">⟳ กำลังตรวจผลใน MIS…</p>}
          {addState?.error && <p className="mt-2 text-xs text-red-600">⚠️ ดึงผลจาก MIS ไม่ได้: {addState.error}</p>}
          {addState?.live && addResults.length === 0 && (
            <p className="mt-2 text-sm text-gray-600">
              ⏳ ยังไม่มีผล {pendingItems.map((p) => p.item).join(", ")} ใน MIS — ระบบจะแจ้งในคิวงานเมื่อผลมา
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
                            disabled={!sessionDoc}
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
                disabled={!sessionDoc}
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

      {needsPe && <PhysicalExamForm value={pe} onChange={setPe} disabled={approved || !sessionDoc} />}

      {/* ภาพ EKG ที่เจ้าหน้าที่แนบ — แพทย์ดูแล้วบันทึกผลอ่านเอง */}
      {pkg.hasEkg && (
        <section className="mt-4 rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-gray-700">
            คลื่นไฟฟ้าหัวใจ (EKG){" "}
            <span className="font-normal text-gray-400">— ไฟล์ภาพจากเครื่องตรวจ</span>
          </h2>
          {t.ekgImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={t.ekgImage} alt="คลื่นไฟฟ้าหัวใจ (EKG)" className="w-full rounded border border-gray-200" />
          ) : (
            <div className="rounded border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-xs text-gray-400">
              ยังไม่แนบไฟล์ภาพ EKG (เจ้าหน้าที่ยังไม่ได้แนบในขั้น checklist)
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
                  disabled={approved || !sessionDoc}
                  aria-pressed={ekgResult === v}
                  className={`rounded-lg border px-4 py-1.5 text-sm font-medium disabled:opacity-60 ${
                    ekgResult === v
                      ? v === "ปกติ"
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-red-600 bg-red-600 text-white"
                      : "border-gray-300 text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {v === "ปกติ" ? "✓ ปกติ" : "⚠ ผิดปกติ"}
                </button>
              ))}
            </div>
            <textarea
              value={ekgText}
              onChange={(e) => setEkgText(e.target.value)}
              disabled={approved || !sessionDoc}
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
                {ekgResult === "ผิดปกติ" ? "ระบุสิ่งที่พบก่อนอนุมัติ" : "เลือกผลอ่าน EKG ก่อนอนุมัติ"}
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
          disabled={approved || !sessionDoc}
          rows={3}
          placeholder="เช่น แนะนำตรวจ HbA1c ซ้ำใน 3 เดือน, ปรึกษาอายุรแพทย์ต่อมไร้ท่อ"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none disabled:bg-gray-50"
        />
      </section>

      {/* e-sign + อนุมัติ */}
      <section className="mt-4 rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            {sessionDoc ? (
              <div className="no-print mb-2 flex items-center gap-2">
                <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">
                  🩺 ลงชื่อในนาม: {sessionDoc}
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
              <button
                onClick={() => void approve()}
                disabled={!acksDone || !ekgDone || !peDone || !signUrl || !sessionDoc || misChanged || verifying}
                className="rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:bg-gray-300"
              >
                {pendingItems.length > 0 ? "✓ อนุมัติฉบับแรก (e-sign)" : "✓ อนุมัติผลตรวจ (e-sign)"}
              </button>
            )}
            {!approved && (
              <div className="mt-1 text-[11px] text-gray-400">
                ปุ่มจะปลดล็อกเมื่อรับทราบครบ + มีลายเซ็น + ค่าตรงกับ MIS
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
