"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle } from "lucide-react";
import { dateTimeFormValue } from "@/lib/dates";

type Props = {
  endpoint: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  children?: ReactNode;
  label: string;
  icon?: ReactNode;
  redirectTo?: string;
  redirectById?: string;
  success?: string;
  className?: string;
  buttonClass?: string;
  confirmMessage?: string;
  multipart?: boolean;
  reset?: boolean;
  booleanFields?: string[];
};

export function ApiForm({
  endpoint, method = "POST", children, label, icon, redirectTo, redirectById, success,
  className = "api-form", buttonClass = "button button-primary", confirmMessage,
  multipart = false, reset = false, booleanFields = [],
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (confirmMessage && !window.confirm(confirmMessage))) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError("");
    setDone(false);

    try {
      const data: Record<string, string | boolean> = {};
      if (!multipart) {
        for (const [key, value] of values) {
          if (typeof value !== "string" || value === "") continue;
          const control = form.elements.namedItem(key);
          if (booleanFields.includes(key)) data[key] = value === "true";
          else if (control instanceof HTMLInputElement && control.type === "datetime-local") {
            const timeZone = control.dataset.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
            const original = control.dataset.originalInstant;
            data[key] = dateTimeFormValue(value, timeZone, original);
          } else data[key] = value;
        }
      }
      const response = await fetch(endpoint, {
        method,
        headers: multipart || method === "DELETE" ? undefined : { "Content-Type": "application/json" },
        body: method === "DELETE" ? undefined : multipart ? values : JSON.stringify(data),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "The request could not be completed. Please try again.");
      if (reset) form.reset();
      const destination = redirectById && typeof payload.id === "string"
        ? `${redirectById}/${payload.id}`
        : redirectTo;
      if (destination) router.push(destination);
      router.refresh();
      setDone(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={className} onSubmit={onSubmit} aria-busy={busy}>
      {children}
      <div className="form-actions">
        <button type="submit" className={buttonClass} disabled={busy}>
          {busy ? <LoaderCircle className="spinner" size={15} aria-hidden="true" /> : icon}{label}
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
        {done && success && <p className="form-success" role="status"><Check size={15} />{success}</p>}
      </div>
    </form>
  );
}
