"use server";

import { signIn, signOut } from "@/lib/auth";
import { AuthError } from "next-auth";
import { prisma } from "@/lib/db";

export async function loginAction(
  formData: FormData
): Promise<{ error?: string; ok?: boolean; role?: string; doctorName?: string | null }> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const totp = String(formData.get("totp") ?? "").trim();

  try {
    await signIn("credentials", { username, password, totp, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) {
      return { error: "ชื่อผู้ใช้ รหัสผ่าน หรือรหัส MFA ไม่ถูกต้อง" };
    }
    throw e;
  }
  // หา role + ชื่อแพทย์ — ใช้ตั้ง sessionStorage["doctor_user"] ฝั่ง client (หน้า review/mywork)
  const user = await prisma.user.findUnique({
    where: { username },
    include: { doctor: true },
  });

  return {
    ok: true,
    role: user?.role ?? undefined,
    doctorName: user?.doctor?.name ?? user?.name ?? null,
  };
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
