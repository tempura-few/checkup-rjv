import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { TOTP } from "otpauth";
import { prisma } from "./db";

// ---------- types ----------
export type SessionUser = {
  id: string;
  name: string;
  role: "ADMIN" | "STAFF" | "DOCTOR";
  doctorId: string | null;
  doctorName: string | null;
};

declare module "next-auth" {
  interface Session {
    user: SessionUser;
  }
}
declare module "next-auth/jwt" {
  interface JWT {
    role: SessionUser["role"];
    doctorId: string | null;
    doctorName: string | null;
  }
}

// ---------- NextAuth v5 ----------
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  trustHost: true,
  providers: [
    Credentials({
      credentials: {
        username: { label: "ชื่อผู้ใช้", type: "text" },
        password: { label: "รหัสผ่าน", type: "password" },
        totp: { label: "รหัส MFA", type: "text" },
      },
      async authorize(creds) {
        const username = String(creds?.username ?? "").trim();
        const password = String(creds?.password ?? "");
        if (!username || !password) return null;

        const user = await prisma.user.findUnique({
          where: { username },
          include: { doctor: true },
        });
        if (!user || !user.active) return null;
        if (!bcrypt.compareSync(password, user.passwordHash)) return null;

        // MFA (TOTP) — บังคับเมื่อผู้ใช้เปิดใช้
        if (user.totpEnabled && user.totpSecret) {
          const token = String(creds?.totp ?? "").trim();
          if (!token) return null;
          const totp = new TOTP({ secret: user.totpSecret, digits: 6, period: 30, issuer: "Rajavej Checkup" });
          if (totp.validate({ token, window: 1 }) === null) return null;
        }

        return {
          id: user.id,
          name: user.name,
          role: user.role,
          doctorId: user.doctorId ?? null,
          doctorName: user.doctor?.name ?? null,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.doctorId = user.doctorId ?? null;
        token.doctorName = user.doctorName ?? null;
      }
      return token;
    },
    session({ session, token }) {
      session.user = {
        id: token.sub ?? "",
        name: token.name ?? "",
        role: token.role,
        doctorId: token.doctorId,
        doctorName: token.doctorName,
      };
      return session;
    },
  },
});
