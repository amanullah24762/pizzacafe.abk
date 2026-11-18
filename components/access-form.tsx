"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { readJsonResponse } from "@/lib/client-response";
import { Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AccessForm() {
  const router = useRouter(); const [visible, setVisible] = useState(false); const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError("");
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    try {
      const response = await fetch("/api/access/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const result = await readJsonResponse(response); if (!response.ok || !result.ok) throw new Error(result.message || "Unable to unlock portal.");
      router.replace("/login"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to unlock portal."); } finally { setLoading(false); }
  }
  return <form onSubmit={submit} className="space-y-4"><div className="space-y-2"><Label htmlFor="access-password" className="text-sm font-semibold text-zinc-200">Portal access password</Label><div className="relative"><LockKeyhole className="absolute left-3 top-3.5 h-4 w-4 text-red-400" /><Input id="access-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required autoFocus className="border-zinc-700 bg-black/50 px-10 text-white placeholder:text-zinc-600 focus-visible:ring-red-600" placeholder="Enter access password" /><button type="button" onClick={() => setVisible((value) => !value)} className="absolute right-3 top-3 rounded text-zinc-400 hover:text-white" aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div></div>{error && <div role="alert" className="rounded-xl border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{error}</div>}<Button type="submit" size="lg" className="w-full border border-red-500 bg-red-700 text-white shadow-[0_8px_28px_rgba(185,28,28,.25)] hover:bg-red-600" disabled={loading}>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}{loading ? "Verifying access…" : "Continue to employee sign-in"}</Button></form>;
}
