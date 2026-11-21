"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { loginAction } from "@/lib/actions/auth-actions";
import { DOCTOR_SESSION_KEY } from "@/lib/data";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-10 text-gray-400">กำลังโหลด…</div>}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const fd = new FormData();
    fd.set("username", username);
    fd.set("password", password);
    fd.set("totp", totp);
    const res = await loginAction(fd);
    setBusy(false);
    if (res?.error) {
      setError(res.error);
      return;
    }
    // บันทึกตัวตนแพทย์ลง sessionStorage — ใช้โดยหน้า review/mywork/process/report
    if (res?.role === "DOCTOR" && res?.doctorName) {
      sessionStorage.setItem(DOCTOR_SESSION_KEY, res.doctorName);
    } else {
      sessionStorage.removeItem(DOCTOR_SESSION_KEY);
    }
    // แพทย์จะถูก layout guard เด้งไป /mywork เอง — ที่นี่ไป / ก่อน
    router.push(params.get("next") ?? "/");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-violet-800 to-violet-950 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center text-white">
          <div className="text-2xl font-bold">ราชเวช</div>
          <div className="mt-1 text-sm text-violet-200">
            เข้าสู่ระบบเจ้าหน้าที่/แพทย์ — ระบบรายงานผลตรวจสุขภาพ
          </div>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-2xl bg-white p-6 shadow-xl">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">ชื่อผู้ใช้</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="เช่น sakda"
              autoComplete="username"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">รหัสผ่าน</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••"
              autoComplete="current-password"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              รหัส MFA <span className="text-gray-400">(ถ้าเปิดใช้)</span>
            </label>
            <input
              value={totp}
              onChange={(e) => setTotp(e.target.value)}
              placeholder="6 หลัก"
              inputMode="numeric"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm focus:border-violet-500 focus:outline-none"
            />
          </div>
          {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</div>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:bg-violet-300"
          >
            {busy ? "กำลังตรวจสอบ…" : "เข้าสู่ระบบ"}
          </button>
          <div className="rounded-lg bg-gray-50 px-3 py-2 text-[11px] leading-5 text-gray-500">
            <div className="font-semibold text-gray-600">บัญชีทดลอง (username / password):</div>
            <div className="font-mono">sakda / 1234 · นพ. ศักดา (แพทย์)</div>
            <div className="font-mono">prasert / 1234 · นพ. ประเสริฐ (แพทย์)</div>
            <div className="font-mono">staff / staff123 · เจ้าหน้าที่</div>
            <div className="font-mono">admin / admin123 · ผู้ดูแล</div>
          </div>
        </form>
      </div>
    </div>
  );
}
