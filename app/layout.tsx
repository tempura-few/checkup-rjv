import type { Metadata } from "next";
import "./globals.css";
import { CheckupProvider } from "@/lib/store";
import ClientOnly from "@/components/ClientOnly";

export const metadata: Metadata = {
  title: "ราชเวช — ระบบรายงานผลตรวจสุขภาพ",
  description:
    "Prototype: ลงทะเบียน HN + TXN, ดึงข้อมูลจาก MIS, ออกรายงานบุคคล (PDF) และรายงานบริษัท (Excel)",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className="h-full antialiased">
      <body className="min-h-full">
        {/* master data + session อยู่ฝั่ง client (localStorage) — เรนเดอร์หลัง mount
            เพื่อไม่ให้ server/client render ต่างกัน (hydration mismatch) */}
        <CheckupProvider>
          <ClientOnly>{children}</ClientOnly>
        </CheckupProvider>
      </body>
    </html>
  );
}
