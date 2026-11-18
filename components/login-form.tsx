"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { readJsonResponse } from "@/lib/client-response";
import { recordAuthorizedBrowserLogin } from "@/lib/browser-login-tracking";
import { Eye, EyeOff, Loader2, LockKeyhole, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
      const result = await readJsonResponse(response);
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to sign in.");
      const email = String(data.get("email") ?? "").trim().toLowerCase();
      recordAuthorizedBrowserLogin(email);
      router.replace("/dashboard"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to sign in."); }
    finally { setLoading(false); }
  }
  return <form onSubmit={submit} className="space-y-5"><div className="space-y-2"><Label htmlFor="email">Work email</Label><div className="relative"><Mail className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input id="email" name="email" type="email" autoComplete="username" required className="pl-10" placeholder="you@company.com" /></div></div><div className="space-y-2"><Label htmlFor="password">Employee password</Label><div className="relative"><LockKeyhole className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required className="px-10" placeholder="Enter employee password" /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 rounded text-muted-foreground hover:text-foreground" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div></div>{error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</div>}<Button type="submit" size="lg" className="w-full" disabled={loading}>{loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? "Signing in…" : "Sign in"}</Button></form>;
}
