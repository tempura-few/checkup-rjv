import { redirect } from "next/navigation";
import { auth, type SessionUser } from "./auth";

// เรียกใน server component/layout/route handler — ไม่มี session เด้งไป login
export async function requireAuth(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return session.user;
}

// จำกัดตามบทบาท — ไม่ผ่านเด้งกลับ /mywork (แพทย์) หรือ /login
export async function requireRole(roles: SessionUser["role"][]): Promise<SessionUser> {
  const user = await requireAuth();
  if (!roles.includes(user.role)) {
    redirect(user.role === "DOCTOR" ? "/mywork" : "/login");
  }
  return user;
}

// แพทย์เห็นเฉพาะงานตัวเอง — คืน doctorName ที่ล็อกตาม session (ไม่รับจาก input)
export async function requireDoctor(): Promise<SessionUser> {
  const user = await requireAuth();
  if (user.role !== "DOCTOR" || !user.doctorName) redirect("/login");
  return user;
}
