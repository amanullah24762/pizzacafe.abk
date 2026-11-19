"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { AlertTriangle, Eye, EyeOff, LockKeyhole, Loader2, ShieldAlert } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function PrivateFeatureGate({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const unlockedRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function checkAccess(initial = false) {
      try {
        const response = await fetch("/api/private-features/unlock", { cache: "no-store" });
        const result = await readJsonResponse(response);
        if (!response.ok || !result.ok) throw new Error(result.message || "Unable to check private feature access.");
        if (active) {
          const nextUnlocked = result.unlocked === true;
          if (unlockedRef.current && !nextUnlocked) {
              setPassword("");
              setShowPassword(false);
          }
          unlockedRef.current = nextUnlocked;
          setUnlocked(nextUnlocked);
          setError("");
        }
      } catch (cause) {
        if (active) {
          if (unlockedRef.current) {
              setPassword("");
              setShowPassword(false);
          }
          unlockedRef.current = false;
          setUnlocked(false);
          setError(cause instanceof Error ? cause.message : "Unable to check private feature access.");
        }
      } finally {
        if (initial && active) setChecking(false);
      }
    }
    void checkAccess(true);
    const interval = window.setInterval(() => { void checkAccess(); }, 15_000);
    const onVisibilityChange = () => { if (document.visibilityState === "visible") void checkAccess(); };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => { active = false; window.clearInterval(interval); document.removeEventListener("visibilitychange", onVisibilityChange); };
  }, []);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true); setError("");
    try {
      const response = await fetch("/api/private-features/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await readJsonResponse(response);
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to unlock this feature.");
      setPassword("");
      setShowPassword(false);
      unlockedRef.current = true;
      setUnlocked(true);
      setDialogOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to unlock this feature.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checking) return <Card className="mx-auto w-full max-w-xl border-red-950 bg-[#101114] text-white"><CardContent className="flex items-center justify-center gap-2 p-8 text-sm text-zinc-300"><Loader2 className="h-4 w-4 animate-spin text-red-500" />Checking restricted clearance…</CardContent></Card>;
  if (unlocked) return <>{children}</>;

  return <Card className="relative mx-auto w-full max-w-xl overflow-hidden rounded-2xl border-red-950 bg-[#101114] text-white shadow-[0_24px_100px_rgba(127,29,29,.3)] motion-safe:animate-danger-pulse sm:rounded-3xl">
    <div className="h-1.5 bg-gradient-to-r from-red-950 via-red-600 to-red-950" />
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:linear-gradient(rgba(248,113,113,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(248,113,113,.6)_1px,transparent_1px)] [background-size:34px_34px] motion-safe:animate-grid-drift" />
    <CardHeader className="relative space-y-4">
      <div className="flex items-center justify-between gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-800/70 bg-red-950/50 text-red-400"><ShieldAlert className="h-6 w-6 motion-safe:animate-danger-flicker" /></div><span className="inline-flex items-center gap-2 rounded-full border border-red-900/80 bg-red-950/50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.2em] text-red-300"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />Restricted</span></div>
      <div><p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[.28em] text-red-400">Security checkpoint // 02</p><CardTitle className="flex items-center gap-2 text-xl font-black text-red-50 sm:text-2xl"><LockKeyhole className="h-5 w-5 shrink-0 text-red-500" />{title}</CardTitle></div>
      <CardDescription className="text-sm leading-6 text-zinc-300">{description}</CardDescription>
    </CardHeader>
    <CardContent className="relative">
      <div className="mb-5 overflow-hidden rounded-xl border border-red-900/80 bg-black/70 font-mono text-xs shadow-[inset_0_0_24px_rgba(127,29,29,.2)]">
        <div className="flex items-center justify-between border-b border-red-950 px-3 py-2 text-[9px] font-bold uppercase tracking-[.2em] text-red-400"><span>Intrusion monitor · simulation</span><span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />Live</span></div>
        <div aria-hidden="true" className="space-y-1.5 p-3 text-[10px] leading-4 sm:text-xs"><p className="text-red-300 motion-safe:animate-danger-flicker">&gt; RESTRICTED DATA DETECTED</p><p className="text-zinc-500">&gt; Identity verification required<span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-red-500 align-middle" /></p><div className="mt-2 flex h-1 overflow-hidden rounded-full bg-red-950"><span className="w-2/3 animate-pulse bg-gradient-to-r from-red-950 via-red-500 to-red-950" /></div></div>
      </div>
      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) { setPassword(""); setError(""); } }}>
        <Button type="button" variant="destructive" className="h-12 w-full rounded-xl bg-red-600 text-base font-black uppercase tracking-wide shadow-[0_0_24px_rgba(220,38,38,.22)] hover:bg-red-500 motion-safe:animate-danger-pulse" onClick={() => { setError(""); setDialogOpen(true); }}><AlertTriangle className="h-5 w-5" />Dangerous View</Button>
        <DialogContent className="border-red-900 bg-[#101114] text-white shadow-[0_24px_100px_rgba(127,29,29,.55)]">
          <div className="space-y-3 pr-6"><p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.25em] text-red-400"><AlertTriangle className="h-4 w-4" />Authorized personnel only</p><DialogTitle className="text-2xl font-black uppercase tracking-tight text-red-50">Unlock restricted view</DialogTitle><DialogDescription className="text-sm leading-6 text-zinc-300">Enter the private feature password to proceed. Clearance automatically expires after 15 minutes.</DialogDescription></div>
          <form onSubmit={unlock} className="mt-5 space-y-4">
            <div className="space-y-2"><Label htmlFor="private-feature-password" className="text-zinc-200">Security password</Label><div className="relative"><Input id="private-feature-password" type={showPassword ? "text" : "password"} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={256} disabled={submitting} className="border-red-950 bg-black/50 pr-12 text-white focus-visible:ring-red-600" /><button type="button" onClick={() => setShowPassword((visible) => !visible)} disabled={submitting} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-md text-zinc-400 transition hover:bg-red-950/60 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
            {error && <p role="alert" className="rounded-xl border border-red-900 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
            <Button type="submit" variant="destructive" disabled={submitting || !password} className="w-full bg-red-600 font-bold uppercase tracking-wide hover:bg-red-500">{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}{submitting ? "Verifying clearance…" : "Verify & enter"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </CardContent>
  </Card>;
}
