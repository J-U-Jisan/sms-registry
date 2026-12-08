"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenCheck, ChevronRight, CirclePoundSterling, ClipboardList, FileCheck2,
  GraduationCap, LayoutDashboard, Settings2, UsersRound, UserRound, Wallet,
} from "lucide-react";
import { ApiForm } from "@/components/api-form";
import { Avatar, cn } from "@/components/ui";
import { TimeZoneLabel } from "@/components/local-time";

const staffGroups = [
  {
    label: "Registry",
    links: [
      { title: "Overview", url: "/staff", icon: LayoutDashboard },
      { title: "Students", url: "/staff/students", icon: UsersRound },
      { title: "Fees & payments", url: "/staff/fees", icon: CirclePoundSterling },
    ],
  },
  {
    label: "Academic",
    links: [
      { title: "Assessments", url: "/staff/assessments", icon: ClipboardList },
      { title: "Marksheet", url: "/staff/marksheet", icon: FileCheck2 },
      { title: "Academic period", url: "/staff/settings", icon: Settings2 },
    ],
  },
];

const studentGroups = [{
  label: "Student portal",
  links: [
    { title: "Overview", url: "/student", icon: LayoutDashboard },
    { title: "My fees", url: "/student/fees", icon: Wallet },
    { title: "Assessments", url: "/student/assessments", icon: ClipboardList },
    { title: "My marksheet", url: "/student/marksheet", icon: BookOpenCheck },
    { title: "Enter student ID", url: "/student/select", icon: UserRound },
  ],
}];

export function Shell({ role, student, children }: {
  role: "staff" | "student";
  student?: { name: string; identifier: string };
  children: ReactNode;
}) {
  const path = usePathname();
  const groups = role === "staff" ? staffGroups : studentGroups;
  const root = role === "staff" ? "/staff" : "/student";
  const activeLink = groups.flatMap((group) => group.links)
    .find(({ url }) => path === url || (url !== root && path.startsWith(`${url}/`)));
  const switchingTo = role === "staff" ? "student" : "staff";

  return (
    <div className="workspace">
      <aside className="sidebar">
        <Link href={root} className="brand">
          <span className="brand-mark"><GraduationCap size={23} strokeWidth={1.8} aria-hidden="true" /></span>
          <span><strong>Registry</strong><small>Student management</small></span>
        </Link>
        <nav className="navigation" aria-label={`${role} workspace`}>
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <p>{group.label}</p>
              {group.links.map(({ title, url, icon: Icon }) => (
                <Link key={url} href={url} aria-current={url === activeLink?.url ? "page" : undefined}
                  className={cn("nav-link", url === activeLink?.url && "nav-link-active")}>
                  <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                  <span>{title}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="person">
            <Avatar name={student?.name ?? (role === "staff" ? "Registry Staff" : "Student Portal")} />
            <span>
              <strong>{student?.name ?? (role === "staff" ? "Registry staff" : "Student portal")}</strong>
              <small>{student?.identifier ?? "Demo workspace"}</small>
            </span>
          </div>
        </div>
      </aside>
      <div className="workspace-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>{role === "staff" ? "Staff workspace" : "Student workspace"}</span>
            <ChevronRight size={14} aria-hidden="true" />
            <strong>{activeLink?.title ?? "Overview"}</strong>
          </div>
          <div className="topbar-actions"><TimeZoneLabel />
          <div className={cn("role-toggle", role === "student" && "student-toggle")} aria-label="Demo workspace role">
            <span className="role-current" aria-label={`Current role is ${role}`}>{role === "staff" ? "Staff" : "Student"}</span>
            <ApiForm endpoint="/api/session" label={switchingTo === "student" ? "Student" : "Staff"}
              redirectTo={switchingTo === "student" ? "/student/select" : "/staff"}
              className="role-form" buttonClass="role-button">
              <input type="hidden" name="role" value={switchingTo} />
            </ApiForm>
          </div>
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
