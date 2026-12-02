"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CUSTOMERS,
  PACKAGES,
  SEED_TRANSACTIONS,
  STEP_ORDER,
  autoAdvance,
  checklistStatus,
  setMasterRegistry,
  txnId,
  type PackageDef,
  type Transaction,
} from "./data";
import {
  DEFAULT_UNITS,
  applyMapping,
  completenessOf,
  defaultMapping,
  getActiveMapping,
  resolveMisItems,
  setActiveMapping,
  type MappingConfig,
} from "./mapping";
import type { MisQueueRow, MisResults } from "./mis/types";
import { withPeResult } from "./pe";

const LS_KEY = "checkup_txns_v3"; // v3: แพ็กเกจจริง + เกณฑ์ตามเพศ (ข้อมูลตัวอย่างเดิมถูกทิ้ง)
const LS_MAP_KEY = "checkup_mapping_v3";
// ชื่อตารางสมมติก่อนได้ data dictionary ของ MISW
const LEGACY_MIS_TABLES = new Set(["vital_sign", "lab_result", "order_result_text", "pe_result", "body_composition"]);

// ดึงผลจาก MIS แบบสด (อ่านอย่างเดียว) — ใช้ทั้งตอนเริ่มใบประเมินและตอนเทียบก่อนแพทย์เซ็น
export async function fetchMisResults(vn: string): Promise<MisResults> {
  const res = await fetch(`/api/mis/results?vn=${encodeURIComponent(vn)}`, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `MIS ตอบกลับ ${res.status}`);
  // MISW ส่งตำแหน่งต้นทาง (reg.wt, lab.L01:BUN) — แปลงเป็นชื่อในรายงานตามหน้า Mapping
  const r = body as MisResults;
  return { ...r, items: resolveMisItems(r.items, getActiveMapping()) };
}

type Ctx = {
  txns: Transaction[];
  ready: boolean;
  advance: (id: string) => void;
  // เจ้าหน้าที่ทำ checklist ครบ → ส่งให้แพทย์ (ขั้น "checklist" = รอแพทย์) · คืน false ถ้ายังไม่พร้อม
  sendToDoctor: (id: string) => boolean;
  sign: (id: string, doctor: string) => void;
  issue: (id: string) => void;
  toggleCheck: (id: string, key: string) => void;
  saveSign: (id: string, who: "staff" | "doctor", dataUrl: string, name?: string) => void;
  saveEkg: (id: string, dataUrl: string | null) => void;
  // เริ่มใบประเมิน = ดึงผลจาก MIS มาเก็บ (snapshot) ครั้งแรก — คืน id ของคิวในระบบเรา
  startAssessment: (row: MisQueueRow) => Promise<string>;
  // แทน snapshot ด้วยค่าล่าสุดจาก MIS (เมื่อ MIS แก้ค่าก่อนแพทย์เซ็น) — ล้างการรับทราบของแพทย์
  refreshSnapshot: (id: string, live: MisResults) => void;
  // ฉบับเพิ่มเติม: แพทย์อนุมัติผลที่ตามมาหลังเซ็นฉบับแรก
  addAddendum: (id: string, live: MisResults, doctor: string, sign: string, note: string) => void;
  config: MappingConfig;
  setConfig: (c: MappingConfig) => void;
  masterTick: number; // เปลี่ยนทุกครั้งที่ master ถูก merge — กันหน้าอื่นแสดงค่าเก่า
  approveReview: (
    id: string,
    review: NonNullable<Transaction["review"]>,
    doctor: string,
    signUrl: string
  ) => void;
};

const CheckupCtx = createContext<Ctx | null>(null);

// ประทับเวลา stepAt ให้ทุกรายการที่ขั้นเปลี่ยน — ทุกจุดที่เปลี่ยน step ผ่าน setTxns จึงได้เวลาครบ
function stampSteps(prev: Transaction[], next: Transaction[]): Transaction[] {
  const before = new Map(prev.map((t) => [t.id, t.step]));
  const now = new Date().toISOString();
  return next.map((t) => (before.get(t.id) !== t.step ? { ...t, stepAt: now } : t));
}
const DOCTOR_DEFAULT = "นพ. ศักดา เรืองฤทธิ์";

export function CheckupProvider({ children }: { children: ReactNode }) {
  const [txns, setTxnsRaw] = useState<Transaction[]>(() => SEED_TRANSACTIONS.map(autoAdvance));
  const setTxns = useCallback(
    (fn: (prev: Transaction[]) => Transaction[]) => setTxnsRaw((prev) => stampSteps(prev, fn(prev))),
    []
  );
  const [ready, setReady] = useState(false);
  const [config, setConfigState] = useState<MappingConfig>(() => defaultMapping());

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_MAP_KEY);
      if (raw) {
        const cfg = JSON.parse(raw) as MappingConfig;
        // config เก่าที่บันทึกก่อนมี master ตัวใหม่ — เติมค่าตั้งต้นให้ครบ
        const d = defaultMapping();
        if (!Array.isArray(cfg.units)) cfg.units = d.units;
        if (!Array.isArray(cfg.groups)) cfg.groups = d.groups;
        if (!Array.isArray(cfg.doctors)) cfg.doctors = d.doctors;
        else
          // config เก่าที่ยังไม่มีลายเซ็น/บัญชี login — เติมค่าตั้งต้นตามชื่อให้
          cfg.doctors = cfg.doctors.map((doc) => {
            const seedDoc = d.doctors.find((x) => x.name === doc.name);
            return {
              ...doc,
              sign: doc.sign ?? seedDoc?.sign,
              username: doc.username ?? seedDoc?.username,
              password: doc.password ?? seedDoc?.password,
            };
          });
        if (!Array.isArray(cfg.companies)) cfg.companies = d.companies;
        if (!Array.isArray(cfg.packageMeta)) cfg.packageMeta = d.packageMeta;
        cfg.items = cfg.items.map((it) => {
          const def = d.items.find((x) => x.key === it.key);
          let out = it.late === undefined ? { ...it, late: def?.late ?? false } : it;
          // config ที่บันทึกก่อนได้โครงสร้าง MISW จริง (ตารางสมมติ) — ย้ายไปตำแหน่งจริงตามค่าตั้งต้น
          if (LEGACY_MIS_TABLES.has(out.misTable))
            out = def ? { ...out, misTable: def.misTable, misColumn: def.misColumn } : { ...out, misTable: "pending" };
          return out;
        });
        if (cfg.connection?.database === "mis_hosp") cfg.connection = { ...cfg.connection, database: d.connection.database };
        setConfigState(cfg);
      }
    } catch {
      /* config เก่าเสีย — ใช้ค่าตั้งต้น */
    }
  }, []);

  const setConfig = useCallback((c: MappingConfig) => {
    setConfigState(c);
    localStorage.setItem(LS_MAP_KEY, JSON.stringify(c));
  }, []);

  // push master ที่ merge แล้วเข้า registry กลาง — ทุกหน้าเห็นค่าล่าสุดทันที
  // masterTick บังคับ re-render: registry เป็น module state ไม่trigger render เอง
  const [masterTick, setMasterTick] = useState(0);
  useEffect(() => {
    const meta = new Map(config.packageMeta.map((m) => [m.code, m]));
    const packages: PackageDef[] = PACKAGES.map((p) => {
      const m = meta.get(p.id);
      return m ? { ...p, name: m.name, hasEkg: m.hasEkg, price: m.price } : p;
    }).concat(
      config.packageMeta
        .filter((m) => !PACKAGES.some((p) => p.id === m.code))
        .map((m) => ({ id: m.code, name: m.name, short: m.name, groups: [], hasEkg: m.hasEkg }))
    );
    setMasterRegistry({ packages, companies: config.companies, doctors: config.doctors });
    setActiveMapping(config);
    setMasterTick((t) => t + 1);
  }, [config]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as Transaction[];
        // ข้อมูลที่บันทึกไว้ชนะ seed (ความคืบหน้า เช่น e-sign/checklist ไม่หายเมื่อ reload)
        // ส่วน seed ที่ยังไม่เคยถูกแตะก็เติมเข้ามาใหม่
        const storedIds = new Set(stored.map((t) => t.id));
        const merged = [...SEED_TRANSACTIONS.filter((s) => !storedIds.has(s.id)), ...stored];
        merged.sort((a, b) => (a.date === b.date ? a.txn - b.txn : a.date < b.date ? 1 : -1));
        setTxnsRaw(merged.map(autoAdvance));
      }
    } catch {
      /* ข้อมูลใน localStorage เสีย — ใช้ seed */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(LS_KEY, JSON.stringify(txns));
  }, [txns, ready]);

  const advance = useCallback((id: string) => {
    setTxns((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const i = STEP_ORDER.indexOf(t.step);
        if (i >= STEP_ORDER.length - 1) return t;
        const next = STEP_ORDER[i + 1];
        return {
          ...t,
          step: next,
          doctor: next === "signed" ? t.doctor ?? DOCTOR_DEFAULT : t.doctor,
        };
      })
    );
  }, []);

  const sign = useCallback((id: string, doctor: string) => {
    setTxns((prev) =>
      prev.map((t) => (t.id === id ? { ...t, step: "signed", doctor } : t))
    );
  }, []);

  const issue = useCallback((id: string) => {
    setTxns((prev) => prev.map((t) => (t.id === id ? { ...t, step: "issued" } : t)));
  }, []);

  const sendToDoctor = useCallback(
    (id: string) => {
      const t = txns.find((x) => x.id === id);
      if (!t || !checklistStatus(t).ready) return false;
      setTxns((prev) => prev.map((x) => (x.id === id ? { ...x, step: "checklist" } : x)));
      return true;
    },
    [txns, setTxns]
  );

  const toggleCheck = useCallback((id: string, key: string) => {
    setTxns((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, checks: { ...(t.checks ?? {}), [key]: !t.checks?.[key] } } : t
      )
    );
  }, []);

  const saveSign = useCallback(
    (id: string, who: "staff" | "doctor", dataUrl: string, name?: string) => {
      setTxns((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          if (who === "staff") return { ...t, signStaff: dataUrl };
          return {
            ...t,
            signDoctor: dataUrl || t.signDoctor, // "" = อัปเดตเฉพาะชื่อ ไม่แตะลายเซ็นเดิม
            doctor: name ?? t.doctor ?? DOCTOR_DEFAULT,
            step: t.step === "checklist" && dataUrl ? "signed" : t.step,
          };
        })
      );
    },
    []
  );

  const saveEkg = useCallback((id: string, dataUrl: string | null) => {
    setTxns((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ekgImage: dataUrl ?? undefined } : t))
    );
  }, []);

  const txnsRef = useRef(txns);
  useEffect(() => {
    txnsRef.current = txns;
  }, [txns]);

  const startAssessment = useCallback(
    async (row: MisQueueRow): Promise<string> => {
      const id = txnId(row.date, row.txn, row.hn);
      if (txnsRef.current.some((t) => t.id === id)) return id; // เริ่มไปแล้ว — ใช้ snapshot เดิม
      const live = await fetchMisResults(row.vn);
      const c = CUSTOMERS.find((x) => x.hn === row.hn);
      const companyId = row.companyId ?? c?.companyId;
      const sex = row.sex ?? c?.gender;
      const txn: Transaction = {
        id,
        vn: row.vn,
        date: row.date,
        txn: row.txn,
        hn: row.hn,
        patientName: row.name,
        sex,
        packageId: row.packageCode,
        customerType: companyId ? "บริษัท" : "บุคคล",
        companyId,
        step: "summarized",
        // นำโครงสร้าง mapping มาทาบลงบนค่าดิบจาก MIS (คำนวณ flag ตามเกณฑ์ของเรา)
        results: applyMapping(live.items, config, sex),
        snapshotHash: live.hash,
        snapshotAt: live.fetchedAt,
        // รายการในแพ็กเกจที่ผลยังไม่มา (ตามมาทีหลัง) — ออกเป็นฉบับเพิ่มเติม
        pending: (() => {
          const c = completenessOf(row.packageCode, live.items.map((i) => i.item), config);
          return [...c.missingRequired, ...c.missingLate].map((i) => ({ item: i.key, group: i.group }));
        })(),
      };
      setTxns((prev) => (prev.some((t) => t.id === id) ? prev : [txn, ...prev]));
      return id;
    },
    [config, setTxns]
  );

  const refreshSnapshot = useCallback(
    (id: string, live: MisResults) => {
      setTxns((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                results: applyMapping(live.items, config, t.sex),
                snapshotHash: live.hash,
                snapshotAt: live.fetchedAt,
                pending: (t.pending ?? []).filter((p) => !live.items.some((i) => i.item === p.item)),
                review: undefined, // ค่าเปลี่ยน → แพทย์ต้องรับทราบใหม่
              }
            : t
        )
      );
    },
    [config, setTxns]
  );

  const addAddendum = useCallback(
    (id: string, live: MisResults, doctor: string, sign: string, note: string) => {
      setTxns((prev) =>
        prev.map((t) => {
          if (t.id !== id || !t.pending?.length) return t;
          const want = new Set(t.pending.map((p) => p.item));
          const results = applyMapping(live.items.filter((i) => want.has(i.item)), config, t.sex);
          if (!results.length) return t;
          const got = new Set(results.map((r) => r.item));
          return {
            ...t,
            pending: t.pending.filter((p) => !got.has(p.item)),
            addenda: [...(t.addenda ?? []), { at: new Date().toISOString(), doctor, sign, note, results }],
          };
        })
      );
    },
    [config, setTxns]
  );

  // แพทย์รีวิวผลครบ + e-sign → อนุมัติ (ขั้น signed) จึงออกรายงานได้
  const approveReview = useCallback(
    (
      id: string,
      review: NonNullable<Transaction["review"]>,
      doctor: string,
      signUrl: string
    ) => {
      setTxns((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                review: { ...review, reviewedAt: new Date().toLocaleString("th-TH") },
                // ผลตรวจร่างกายจากฟอร์มแพทย์ แทนแถว "ตรวจร่างกายโดยแพทย์" ในผลตรวจ
                results: (review.pe ? withPeResult(t.results, review.pe) : t.results).map((r) => {
                  const o = review.itemOverrides?.[r.item];
                  return o ? { ...r, flag: o.to } : r;
                }),
                doctor,
                signDoctor: signUrl,
                step: t.step === "checklist" ? "signed" : t.step,
              }
            : t
        )
      );
    },
    []
  );

  const value = useMemo(
    () => ({ txns, ready, advance, sendToDoctor, sign, issue, toggleCheck, saveSign, saveEkg, startAssessment, refreshSnapshot, addAddendum, config, setConfig, masterTick, approveReview }),
    [txns, ready, advance, sendToDoctor, sign, issue, toggleCheck, saveSign, saveEkg, startAssessment, refreshSnapshot, addAddendum, config, setConfig, masterTick, approveReview]
  );

  return <CheckupCtx.Provider value={value}>{children}</CheckupCtx.Provider>;
}

export function useCheckup(): Ctx {
  const ctx = useContext(CheckupCtx);
  if (!ctx) throw new Error("useCheckup must be used within CheckupProvider");
  return ctx;
}
