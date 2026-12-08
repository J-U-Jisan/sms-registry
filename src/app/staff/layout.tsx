import { Shell } from "@/components/shell";
import { requireStaffPage } from "@/lib/session";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  await requireStaffPage();
  return <Shell role="staff">{children}</Shell>;
}
