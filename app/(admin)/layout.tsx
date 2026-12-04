import { Suspense } from "react";
import ClientOnly from "@/components/ClientOnly";
import Nav from "@/components/Nav";
import { requireAuth } from "@/lib/guard";

export default async function AdminLayout({ children }: LayoutProps<"/">) {
  // บังคับ login ฝั่ง server — ไม่มี session เด้ง /login ก่อนเรนเดอร์ children
  const user = await requireAuth();
  return (
    <div className="flex min-h-screen flex-col lg:flex-row lg:gap-4 lg:p-4 print:block print:p-0">
      <Suspense fallback={<div className="no-print hidden w-64 shrink-0 lg:block" />}>
        <Nav user={user} />
      </Suspense>
      <main className="leading-relaxed print:leading-normal min-w-0 flex-1 p-3 sm:p-4 lg:p-6 print:p-0">
        <ClientOnly>{children}</ClientOnly>
      </main>
    </div>
  );
}
