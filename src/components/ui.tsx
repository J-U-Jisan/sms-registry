import { cloneElement, useId, type ReactElement, type ReactNode } from "react";
import { Inbox } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { initials, statusLabel } from "@/lib/format";

export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes));
}

export function PageHeader({ title, description, action }: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function Panel({ title, description, action, children, className }: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("panel", className)}>
      <div className="panel-header">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Badge({ children, tone = "neutral" }: {
  children: ReactNode;
  tone?: "neutral" | "green" | "gold" | "red" | "blue" | "violet";
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const tone = status === "ENROLLED" ? "green" : status === "DEFERRED" ? "gold"
    : status === "WITHDRAWN" ? "red" : "blue";
  return <Badge tone={tone}>{statusLabel(status)}</Badge>;
}

export function ClassificationBadge({ classification }: { classification: string }) {
  const tone = classification === "DISTINCTION" ? "violet" : classification === "MERIT" ? "blue"
    : classification === "PASS" ? "green" : "red";
  return <Badge tone={tone}>{statusLabel(classification)}</Badge>;
}

export function Avatar({ name }: { name: string }) {
  const colors = ["green", "blue", "violet", "gold"] as const;
  const tone = colors[Array.from(name).reduce((sum, char) => sum + (char.codePointAt(0) ?? 0), 0) % colors.length];
  return <span className={`avatar badge-${tone}`} aria-hidden="true">{initials(name)}</span>;
}

export function StudentName({ name, identifier }: { name: string; identifier: string }) {
  return (
    <span className="person">
      <Avatar name={name} />
      <span><strong>{name}</strong><small>{identifier}</small></span>
    </span>
  );
}

export function EmptyState({ title, description, action }: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="metric-icon badge-neutral"><Inbox size={19} /></span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function Field({ label, help, children, className }: {
  label: string;
  help?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string }>;
  className?: string;
}) {
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  return (
    <div className={cn("field", className)}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id, "aria-describedby": helpId })}
      {help && <small id={helpId}>{help}</small>}
    </div>
  );
}

export function Metric({ label, value, caption, icon, tone = "green" }: {
  label: string;
  value: ReactNode;
  caption?: string;
  icon: ReactNode;
  tone?: "green" | "red" | "blue" | "violet" | "gold";
}) {
  return (
    <article className="metric">
      <div className="metric-top">
        <span className={`metric-icon badge-${tone}`}>{icon}</span>
        <span>{label}</span>
      </div>
      <p>{value}</p>
      {caption && <small>{caption}</small>}
    </article>
  );
}

