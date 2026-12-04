import { requireRole } from "@/lib/guard";

export default async function CompanyLayout({ children }: LayoutProps<"/company">) {
  await requireRole(["ADMIN", "STAFF"]);
  return children;
}
