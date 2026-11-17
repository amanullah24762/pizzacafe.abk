import { Clock3, ShieldCheck } from "lucide-react";
import { AccessForm } from "@/components/access-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AccessPage() {
  return <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10"><div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(37,99,235,.18),transparent_42%),radial-gradient(circle_at_bottom_right,rgba(14,165,233,.14),transparent_38%)]" /><Card className="relative w-full max-w-md rounded-3xl shadow-glow"><CardHeader className="space-y-4 px-7 pt-9 sm:px-9"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Clock3 className="h-6 w-6" /></div><div><CardTitle className="text-2xl">QuickCheck portal access</CardTitle><CardDescription className="mt-2">Enter the portal password before continuing to employee sign in.</CardDescription></div></CardHeader><CardContent className="px-7 pb-9 sm:px-9"><AccessForm /><p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-emerald-600" />Protected with a server-verified session cookie.</p></CardContent></Card></main>;
}

