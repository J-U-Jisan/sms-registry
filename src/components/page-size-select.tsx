"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { PAGE_SIZE_OPTIONS, pageSizeHref } from "@/lib/pagination";
import type { ListQuery } from "@/lib/list-validation";

export function PageSizeSelect({ value, pathname, query, label, pageKey = "page", pageSizeKey = "pageSize" }: {
  value: number; pathname: string; query: ListQuery; label: string; pageKey?: string; pageSizeKey?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const sizes = [...new Set<number>([...PAGE_SIZE_OPTIONS, value])].sort((a, b) => a - b);
  return <label className="page-size-control">
    <span>Per page</span>
    <select key={value} defaultValue={value} aria-label={`${label} per page`} disabled={pending} aria-busy={pending}
      onChange={(event) => {
        const size = Number(event.currentTarget.value);
        startTransition(() => router.push(pageSizeHref(pathname, query, size, pageKey, pageSizeKey), { scroll: false }));
      }}>
      {sizes.map((size) => <option key={size} value={size}>{size}</option>)}
    </select>
  </label>;
}
