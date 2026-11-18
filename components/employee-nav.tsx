"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { readJsonResponse } from "@/lib/client-response";
import { Clock3, Loader2, LogOut, UserRound, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmployeeNav({ csrf }: { csrf: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", headers: { "x-csrf-token": csrf } });
      const result = await readJsonResponse(response);
      if (!response.ok) throw new Error(result.message || "Unable to sign out.");
      router.replace("/login"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to sign out."); }
    finally { setBusy(false); }
  }
  return <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur-xl"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:min-h-16 sm:flex-nowrap sm:gap-3 sm:px-6 lg:px-8"><Link href="/dashboard" className="flex min-w-0 items-center gap-2 sm:gap-3"><span className="shrink-0 rounded-xl bg-primary p-2 text-primary-foreground sm:p-2.5"><Clock3 className="h-5 w-5" /></span><span className="min-w-0"><span className="block truncate font-bold">QuickCheck</span><span className="hidden text-[10px] font-medium uppercase tracking-widest text-muted-foreground sm:block">Employee portal</span></span></Link><Button variant="ghost" size="sm" className="shrink-0 sm:order-3" disabled={busy} onClick={() => void logout()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}<span className="hidden sm:inline">Sign out</span></Button><nav className="order-3 grid w-full grid-cols-3 gap-1 border-t pt-2 sm:order-2 sm:flex sm:w-auto sm:border-0 sm:pt-0" aria-label="Employee navigation"><Link href="/attendance" className="flex min-h-10 items-center justify-center rounded-lg px-2 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground sm:px-3 sm:text-sm">Attendance</Link><Link href="/payroll" className="flex min-h-10 items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground sm:px-3 sm:text-sm"><WalletCards className="h-4 w-4 shrink-0" />Payroll</Link><Link href="/profile" className="flex min-h-10 items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground sm:px-3 sm:text-sm"><UserRound className="h-4 w-4 shrink-0" />Profile</Link></nav></div>{error && <p role="alert" className="mx-auto max-w-7xl break-words px-4 pb-2 text-sm text-red-600 sm:px-6 lg:px-8">{error}</p>}</header>;
}
