import type { Metadata } from "next";
import { TimeZoneProvider } from "@/components/local-time";
import { requestTimeZone } from "@/lib/request-timezone";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Registry · Student management", template: "%s · Registry" },
  description: "A registry workspace for enrolment, fees, assessment submissions and results.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const timeZone = await requestTimeZone();
  return <html lang="en-GB"><body><TimeZoneProvider initialTimeZone={timeZone}>{children}</TimeZoneProvider></body></html>;
}
