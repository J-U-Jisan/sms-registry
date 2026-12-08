"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/ui";
import { TIME_ZONE_COOKIE, localDateInput, localDateTimeInput } from "@/lib/dates";

const TimeZoneContext = createContext<string | null>(null);
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
function subscribe(check: () => void) {
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  };
}

export function TimeZoneProvider({ initialTimeZone, children }: { initialTimeZone: string | null; children: ReactNode }) {
  const timeZone = useSyncExternalStore(subscribe, browserTimeZone, () => initialTimeZone);
  const router = useRouter();
  useEffect(() => {
    if (!timeZone || timeZone === initialTimeZone) return;
    document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(timeZone)}; Path=/; SameSite=Lax; Max-Age=31536000${location.protocol === "https:" ? "; Secure" : ""}`;
    router.refresh();
  }, [timeZone, initialTimeZone, router]);
  return <TimeZoneContext value={timeZone}>{children}</TimeZoneContext>;
}

export function TimeZoneLabel() {
  const timeZone = useContext(TimeZoneContext);
  return <span className="timezone-label" title="Dates and times use your device timezone">{timeZone ?? "Detecting timezone…"}</span>;
}

export function LocalTime({ value, format = "datetime" }: {
  value: Date | string;
  format?: "date" | "time" | "datetime" | "tile";
}) {
  const timeZone = useContext(TimeZoneContext);
  const date = new Date(value);
  if (!timeZone) return <time dateTime={date.toISOString()}>…</time>;
  const options: Intl.DateTimeFormatOptions = format === "time"
    ? { hour: "2-digit", minute: "2-digit", timeZoneName: "shortOffset" }
    : format === "date" || format === "tile" ? { day: "numeric", month: "short", year: "numeric" }
      : { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "shortOffset" };
  const formatter = new Intl.DateTimeFormat("en-GB", { ...options, timeZone });
  const label = formatter.format(date);
  if (format === "tile") {
    const parts = Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
    return <time dateTime={date.toISOString()} className="date-tile" aria-label={label} title={timeZone}>{parts.day}<small>{parts.month}</small></time>;
  }
  return <time dateTime={date.toISOString()} title={timeZone}>{label}</time>;
}

export function LocalDateTimeField({ label, instant, help, ...props }: {
  label: string;
  instant?: Date | string;
  help?: string;
} & Omit<ComponentProps<"input">, "type" | "defaultValue" | "value">) {
  const timeZone = useContext(TimeZoneContext);
  const value = instant && timeZone ? localDateTimeInput(new Date(instant), timeZone) : "";
  return (
    <Field label={`${label}${timeZone ? ` (${timeZone})` : ""}`} help={help}>
      <input {...props} type="datetime-local" defaultValue={value} key={`${timeZone}:${value}`}
        disabled={!timeZone || props.disabled} data-time-zone={timeZone ?? undefined}
        data-original-instant={instant ? new Date(instant).toISOString() : undefined} />
    </Field>
  );
}

export function BirthDateInput({ value, ...props }: { value?: string } & Omit<ComponentProps<"input">, "value" | "type" | "name">) {
  const timeZone = useContext(TimeZoneContext);
  return <input {...props} name="dateOfBirth" type="date" required defaultValue={value}
    max={timeZone ? localDateInput(new Date(), timeZone) : undefined} />;
}
