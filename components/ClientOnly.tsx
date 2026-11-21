"use client";

import { useEffect, useState, type ReactNode } from "react";

// กัน hydration mismatch: master data / session อยู่ฝั่ง client (localStorage)
// เซิร์ฟเวอร์มองไม่เห็น → ให้ทุกหน้าเรนเดอร์หลัง mount เท่านั้น
export default function ClientOnly({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-gray-400">
        กำลังโหลดระบบ…
      </div>
    );
  }
  return <>{children}</>;
}
