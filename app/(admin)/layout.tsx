import { Suspense } from "react";
import Nav from "@/components/Nav";
import { requireAuth } from "@/lib/guard";

export default async function AdminLayout({ children }: LayoutProps<"/">) {
  // บังคับ login ฝั่ง server — ไม่มี session เด้ง /login ก่อนเรนเดอร์ children
  const user = await requireAuth();
  return (
    <div className="flex min-h-screen">
      <Suspense
        fallback={<div className="no-print w-60 shrink-0 border-r border-gray-200 bg-white" />}
      >
        <Nav user={user} />
      </Suspense>
      <main className="min-w-0 flex-1 p-6 lg:p-8">{children}</main>
    </div>
  );
}
