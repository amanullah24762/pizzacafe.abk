"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function AccessExpiryGuard() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === "/access") return;
    let active = true;
    async function verify() {
      try {
        const response = await fetch("/api/access/status", { cache: "no-store" });
        if (active && response.status === 401) window.location.replace("/access");
      } catch { /* Keep the current page during temporary network failures. */ }
    }
    void verify();
    const timer = window.setInterval(() => void verify(), 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [pathname]);
  return null;
}
