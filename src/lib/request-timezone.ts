import { cache } from "react";
import { cookies } from "next/headers";
import { TIME_ZONE_COOKIE, validTimeZone } from "@/lib/dates";

export const requestTimeZone = cache(async () => {
  const value = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  try { return validTimeZone(value ? decodeURIComponent(value) : undefined); }
  catch { return null; }
});

export async function getTimeZone() {
  return (await requestTimeZone()) ?? "UTC";
}
