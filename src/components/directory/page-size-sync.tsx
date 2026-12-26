"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PHONE_PAGE_SIZE } from "@/server/directory/view";

// Decision D14: 5 rows on phones. The server cannot see the screen width, so on the first visit to a
// narrow screen this asks for the phone size once. After that the size is in the address, and the
// page keeps it when the person moves between pages.
export function PageSizeSync() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  useEffect(() => {
    if (params.has("size") || !window.matchMedia("(max-width: 799px)").matches) {
      return;
    }
    const next = new URLSearchParams(params.toString());
    next.set("size", String(PHONE_PAGE_SIZE));
    router.replace(`${pathname}?${next.toString()}`);
  }, [params, pathname, router]);

  return null;
}
