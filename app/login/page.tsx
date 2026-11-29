import { Clock3, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { redirect } from "next/navigation";
import { readSession } from "@/lib/session";

export default async function LoginPage() {
  if (await readSession()) redirect("/dashboard");
  return <main className="relative flex min-h-[100svh] items-center justify-center overflow-hidden px-3 py-5 sm:px-4 sm:py-10"><div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(37,99,235,.16),transparent_40%),radial-gradient(circle_at_bottom_right,rgba(14,165,233,.12),transparent_35%)]" /><div className="relative grid w-full max-w-5xl overflow-hidden rounded-2xl border bg-card shadow-glow sm:rounded-3xl md:grid-cols-[1.1fr_.9fr]">
  <section className="hidden bg-slate-950 p-12 text-white md:flex md:flex-col md:justify-between"><div><div className="mb-14 flex items-center gap-3"><div className="rounded-xl bg-blue-500 p-2"><Clock3 className="h-6 w-6" /></div><span className="text-xl font-bold">EASY BRO</span></div><h1 className="max-w-md text-4xl font-bold leading-tight">Your workday, started in a moment.</h1><p className="mt-5 max-w-md text-slate-300">A focused, secure attendance portal connected directly to your organization’s EASY BRO account.</p></div><div className="flex items-center gap-2 text-sm text-slate-400"><ShieldCheck className="h-4 w-4 text-emerald-400" /> Credentials are sent securely and never stored.</div></section>
  <Card className="animate-fade-up rounded-none border-0 shadow-none"><CardHeader className="px-5 pb-4 pt-7 sm:px-10 sm:pt-10"><div className="mb-5 flex items-center gap-3 md:hidden"><div className="rounded-xl bg-primary p-2 text-primary-foreground"><Clock3 className="h-5 w-5" /></div><span className="font-bold">EASY BRO</span></div><CardTitle className="text-2xl">Welcome back</CardTitle><CardDescription>Sign in with your employee EASY BRO account.</CardDescription></CardHeader><CardContent className="px-5 pb-7 sm:px-10 sm:pb-10"><LoginForm /><p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">Protected by an encrypted, HttpOnly session. Your password is never retained.</p></CardContent></Card>
  </div></main>;
}
