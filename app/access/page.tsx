import { AlertTriangle, LockKeyhole, ShieldAlert } from "lucide-react";
import { AccessForm } from "@/components/access-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AccessPage() {
  return <main className="relative flex min-h-[100svh] items-center justify-center overflow-hidden bg-[#07080b] px-3 py-5 text-white selection:bg-red-500/30 sm:px-4 sm:py-10">
    <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(153,27,27,.35),transparent_55%),radial-gradient(circle_at_bottom_right,rgba(127,29,29,.16),transparent_35%)]" />
    <div aria-hidden="true" className="absolute inset-0 opacity-[0.08] [background-image:linear-gradient(rgba(255,255,255,.15)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.15)_1px,transparent_1px)] [background-size:42px_42px] motion-safe:animate-grid-drift" />
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-red-500/10 to-transparent blur-xl motion-safe:animate-scan-line" />
    <Card className="relative w-full max-w-lg overflow-hidden rounded-2xl border-red-950 bg-[#101114] text-white shadow-[0_24px_100px_rgba(127,29,29,.28)] motion-safe:animate-danger-pulse sm:rounded-3xl">
      <div className="h-1.5 bg-gradient-to-r from-red-950 via-red-600 to-red-950" />
      <CardHeader className="space-y-5 px-6 pt-8 sm:px-9 sm:pt-10">
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-800/70 bg-red-950/50 text-red-400"><ShieldAlert className="h-6 w-6" /></span><div><p className="text-[10px] font-bold uppercase tracking-[0.28em] text-red-400">Security checkpoint</p><p className="mt-1 font-mono text-xs text-zinc-500">QC-ACCESS // 01</p></div></div>
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-red-900/80 bg-red-950/40 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-red-300"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />Restricted</span>
        </div>
        <div><CardTitle className="text-3xl font-black tracking-tight text-red-50 motion-safe:animate-danger-flicker sm:text-4xl">DANGER</CardTitle><CardDescription className="mt-2 text-base font-semibold text-zinc-200">QuickCheck portal access</CardDescription></div>
      </CardHeader>
      <CardContent className="space-y-6 px-6 pb-8 sm:px-9 sm:pb-9">
        <div className="rounded-2xl border border-red-900/80 bg-red-950/30 p-4 sm:p-5"><p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-red-300"><AlertTriangle className="h-4 w-4 shrink-0" />Authorized personnel only</p><p className="mt-2 text-sm leading-6 text-zinc-300">This is a restricted employee portal. Do not proceed unless you are authorized. Enter the portal access password to continue to employee sign-in.</p></div>
        <div><p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500"><LockKeyhole className="h-4 w-4 text-red-500" />Access gate · Step 1 of 2</p><AccessForm /></div>
        <p className="border-t border-white/10 pt-4 text-center text-xs text-zinc-500">Portal access does not replace your employee account sign-in.</p>
      </CardContent>
    </Card>
  </main>;
}
