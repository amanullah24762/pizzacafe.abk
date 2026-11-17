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
  return <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur-xl"><div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8"><Link href="/dashboard" className="flex items-center gap-3"><span className="rounded-xl bg-primary p-2.5 text-primary-foreground"><Clock3 className="h-5 w-5" /></span><span><span className="block font-bold">QuickCheck</span><span className="block text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Employee portal</span></span></Link><nav className="flex items-center gap-1" aria-label="Employee navigation"><Link href="/attendance" className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">Attendance</Link><Link href="/payroll" className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><WalletCards className="h-4 w-4" />Payroll</Link><Link href="/profile" className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><UserRound className="h-4 w-4" />Profile</Link><Button variant="ghost" size="sm" disabled={busy} onClick={() => void logout()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}<span className="hidden sm:inline">Sign out</span></Button></nav></div>{error && <p role="alert" className="mx-auto max-w-7xl px-4 pb-2 text-sm text-red-600 sm:px-6 lg:px-8">{error}</p>}</header>;
}
