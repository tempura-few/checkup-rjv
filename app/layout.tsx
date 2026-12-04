import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import "./globals.css";

const thaiFont = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-thai",
  display: "swap",
});
import { CheckupProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "ราชเวช — ระบบรายงานผลตรวจสุขภาพ",
  description:
    "Prototype: ลงทะเบียน HN + TXN, ดึงข้อมูลจาก MIS, ออกรายงานบุคคล (PDF) และรายงานบริษัท (Excel)",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${thaiFont.variable} h-full antialiased`}>
      <body className="min-h-full">
        <CheckupProvider>{children}</CheckupProvider>
      </body>
    </html>
  );
}
