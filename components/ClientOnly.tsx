"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};

// รอข้อมูลใน localStorage เฉพาะเนื้อหาหน้าฝั่งเจ้าหน้าที่
export default function ClientOnly({ children }: { children: ReactNode }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  if (!hydrated) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-gray-400">
        กำลังโหลดระบบ…
      </div>
    );
  }
  return <>{children}</>;
}
