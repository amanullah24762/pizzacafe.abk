"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import { LockKeyhole, Loader2, ShieldCheck } from "lucide-react";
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
          setUnlocked(result.unlocked === true);
          if (!result.unlocked) setPassword("");
          setError("");
        }
      } catch (cause) {
        if (active) {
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
      setUnlocked(true);
      setDialogOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to unlock this feature.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checking) return <Card className="mx-auto w-full max-w-xl"><CardContent className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Checking protected access…</CardContent></Card>;
  if (unlocked) return <>{children}</>;

  return <Card className="mx-auto w-full max-w-xl overflow-hidden border-primary/20">
    <div className="h-1 bg-gradient-to-r from-primary via-cyan-400 to-primary" />
    <CardHeader>
      <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="h-5 w-5" /></div>
      <CardTitle className="flex items-center gap-2"><LockKeyhole className="h-5 w-5 text-primary" />{title}</CardTitle>
      <CardDescription>{description}</CardDescription>
    </CardHeader>
    <CardContent>
      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) { setPassword(""); setError(""); } }}>
        <Button type="button" variant="destructive" className="w-full" onClick={() => { setError(""); setDialogOpen(true); }}><LockKeyhole className="h-4 w-4" />Dangerous View</Button>
        <DialogContent>
          <div className="space-y-2 pr-6"><DialogTitle className="text-xl font-bold">Unlock protected view</DialogTitle><DialogDescription>Enter the private feature password to continue. Access expires automatically after 15 minutes.</DialogDescription></div>
          <form onSubmit={unlock} className="mt-5 space-y-4">
            <div className="space-y-2"><Label htmlFor="private-feature-password">Private feature password</Label><Input id="private-feature-password" type="password" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={256} disabled={submitting} /></div>
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <Button type="submit" disabled={submitting || !password} className="w-full">{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}{submitting ? "Verifying…" : "Unlock feature"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </CardContent>
  </Card>;
}
