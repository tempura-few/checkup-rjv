import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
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
  // ค่าที่ authorize() คืนมา → ส่งต่อเข้า jwt callback
  interface User {
    role: SessionUser["role"];
    doctorId: string | null;
    doctorName: string | null;
  }
}
// JWT นิยามจริงอยู่ใน @auth/core/jwt (next-auth/jwt แค่ re-export จึง augment ตรงนั้นไม่ได้)
declare module "@auth/core/jwt" {
  interface JWT {
    role: SessionUser["role"];
    doctorId: string | null;
    doctorName: string | null;
  }
}

// ---------- NextAuth v5 ----------
const sessionCookieName = process.env.REPORT_CHECKUP_SESSION_COOKIE_NAME;

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  cookies: sessionCookieName ? { sessionToken: { name: sessionCookieName } } : undefined,
  pages: { signIn: "/login" },
  trustHost: true,
  providers: [
    Credentials({
      credentials: {
        username: { label: "ชื่อผู้ใช้", type: "text" },
        password: { label: "รหัสผ่าน", type: "password" },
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
        ...session.user,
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
