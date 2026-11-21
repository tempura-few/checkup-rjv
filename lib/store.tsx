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
  setMasterRegistry,
  txnId,
  type PackageDef,
  type Transaction,
} from "./data";
import { DEFAULT_UNITS, applyMapping, defaultMapping, type MappingConfig } from "./mapping";

const LS_KEY = "checkup_txns_v1";
const LS_MAP_KEY = "checkup_mapping_v1";
// sync จาก MIS อัตโนมัติทุก N ms (ปุ่ม Sync บน Dashboard ยังใช้สั่งทันทีได้)
export const AUTO_SYNC_MS = 2 * 60 * 1000;

export type MisSyncResult = { imported: number; ids: string[]; at: string };

type Ctx = {
  txns: Transaction[];
  ready: boolean;
  advance: (id: string) => void;
  sign: (id: string, doctor: string) => void;
  issue: (id: string) => void;
  toggleCheck: (id: string, key: string) => void;
  saveSign: (id: string, who: "staff" | "doctor", dataUrl: string, name?: string) => void;
  saveEkg: (id: string, dataUrl: string | null) => void;
  syncFromMis: () => Promise<MisSyncResult>;
  lastSync: MisSyncResult | null;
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
  const [lastSync, setLastSync] = useState<MisSyncResult | null>(null);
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
      return m ? { ...p, name: m.name, short: m.name, hasEkg: m.hasEkg } : p;
    }).concat(
      config.packageMeta
        .filter((m) => !PACKAGES.some((p) => p.id === m.code))
        .map((m) => ({ id: m.code, name: m.name, short: m.name, groups: [], hasEkg: m.hasEkg }))
    );
    setMasterRegistry({ packages, companies: config.companies, doctors: config.doctors });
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

  const syncFromMis = useCallback(async (): Promise<MisSyncResult> => {
    const res = await fetch("/api/mis");
    const data = (await res.json()) as {
      transactions: {
        tx_date: string;
        txn_seq: number;
        hn: string;
        package_code: string;
        lab_items?: Transaction["results"];
      }[];
    };
    const existing = new Set(txnsRef.current.map((t) => t.id));
    const incoming: Transaction[] = [];
    for (const m of data.transactions) {
      const id = txnId(m.tx_date, m.txn_seq, m.hn);
      if (existing.has(id)) continue; // sync ซ้ำ — ข้ามรายการที่มีอยู่แล้ว
      const c = CUSTOMERS.find((x) => x.hn === m.hn);
      incoming.push(autoAdvance({
        id,
        date: m.tx_date,
        txn: m.txn_seq,
        hn: m.hn,
        packageId: m.package_code,
        customerType: c?.companyId ? "บริษัท" : "บุคคล",
        companyId: c?.companyId,
        // ลงทะเบียนเกิดที่ฝั่ง รพ. — คิวที่ sync เข้ามาจึงเริ่มที่ขั้นแรกของ pipeline เรา
        step: "registered",
        // นำโครงสร้าง mapping ที่ตั้งค่าไว้มาทาบลงบนผลดิบจาก MIS
        results: applyMapping(m.lab_items ?? [], config),
      }));
    }
    if (incoming.length) {
      setTxns((prev) => {
        const ids = new Set(incoming.map((i) => i.id));
        return [...incoming, ...prev.filter((p) => !ids.has(p.id))];
      });
    }
    const result: MisSyncResult = {
      imported: incoming.length,
      ids: incoming.map((i) => i.id),
      at: new Date().toLocaleTimeString("th-TH"),
    };
    setLastSync(result);
    return result;
  }, [config]);

  // sync อัตโนมัติ: ครั้งแรกเมื่อโหลดข้อมูลเสร็จ แล้วทุก AUTO_SYNC_MS
  const syncRef = useRef(syncFromMis);
  useEffect(() => {
    syncRef.current = syncFromMis;
  }, [syncFromMis]);
  useEffect(() => {
    if (!ready) return;
    const run = () => syncRef.current().catch(() => {/* MIS ไม่ตอบ — รอรอบถัดไป */});
    run();
    const h = setInterval(run, AUTO_SYNC_MS);
    return () => clearInterval(h);
  }, [ready]);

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
    () => ({ txns, ready, advance, sign, issue, toggleCheck, saveSign, saveEkg, syncFromMis, lastSync, config, setConfig, masterTick, approveReview }),
    [txns, ready, advance, sign, issue, toggleCheck, saveSign, saveEkg, syncFromMis, lastSync, config, setConfig, masterTick, approveReview]
  );

  return <CheckupCtx.Provider value={value}>{children}</CheckupCtx.Provider>;
}

export function useCheckup(): Ctx {
  const ctx = useContext(CheckupCtx);
  if (!ctx) throw new Error("useCheckup must be used within CheckupProvider");
  return ctx;
}
