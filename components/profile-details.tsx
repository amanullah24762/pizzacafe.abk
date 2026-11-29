"use client";

import { useEffect, useState } from "react";
import { readJsonResponse } from "@/lib/client-response";
import { BriefcaseBusiness, Building2, CalendarDays, IdCard, Loader2, Mail, MapPin, Phone, RefreshCw, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Profile = Record<string, unknown>;
type FlatField = { path: string; value: unknown };
function normalized(key: string) { return key.replace(/[^a-z0-9]/gi, "").toLowerCase(); }
function flattenProfile(value: unknown, prefix = "", depth = 0): FlatField[] {
  if (depth > 5 || value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap((item, index) => flattenProfile(item, `${prefix}[${index + 1}]`, depth + 1));
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).flatMap(([key, item]) => {
    if (/token|password|secret|authorization|cookie/i.test(key)) return [];
    return flattenProfile(item, prefix ? `${prefix}.${key}` : key, depth + 1);
  });
  return prefix && value !== "" ? [{ path: prefix, value }] : [];
}
function isImageField(path: string, value: unknown) {
  if (!/(?:photo|image|avatar|picture|profilepic|photopath|imagepath)/i.test(path)) return false;
  const text = String(value ?? "").trim();
  return /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(text) || /^https?:\/\//i.test(text) || /^\/?[^\s]+\.(?:png|jpe?g|webp|gif)(?:\?.*)?$/i.test(text) || /^[a-z0-9+/=]{200,}$/i.test(text);
}
function getValue(profile: Profile | null, ...keys: string[]) {
  if (!profile) return "";
  const wanted = new Set(keys.map(normalized));
  const entry = Object.entries(profile).find(([key, value]) => wanted.has(normalized(key)) && value !== null && value !== undefined && String(value).trim());
  return entry ? String(entry[1]) : "";
}
function prettify(key: string) { return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/\bId\b/i, "ID"); }
function formatValue(value: unknown) { if (value === null || value === undefined || value === "") return "—"; if (typeof value === "boolean") return value ? "Yes" : "No"; if (typeof value === "object") return JSON.stringify(value); return String(value); }

export function ProfileDetails({ fallbackEmail, fallbackName, fallbackEmployeeId }: { fallbackEmail: string; fallbackName: string | null; fallbackEmployeeId: string | null }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [latestLoginDevice, setLatestLoginDevice] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    void fetch("/api/employee/profile", { cache: "no-store" }).then(async (response) => {
      const result = await readJsonResponse(response);
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to load employee profile.");
      return { profile: result.profile as Profile, latestLoginDevice: (result.latestLoginDevice ?? null) as Record<string, unknown> | null };
    }).then((data) => { if (active) { setProfile(data.profile); setLatestLoginDevice(data.latestLoginDevice); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load employee profile."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);
  const name = getValue(profile, "EmployeeName", "Name", "FullName", "EmployeeFullName") || fallbackName || fallbackEmail.split("@")[0];
  const email = getValue(profile, "EmployeeEmail", "Email", "EmailAddress", "OfficialEmail") || fallbackEmail;
  const employeeId = getValue(profile, "EmployeeId", "Id", "EmployeeCode", "Code") || fallbackEmployeeId || "";
  const latestDevice = latestLoginDevice;
  const latestDeviceSummary = latestDevice ? [
    latestDevice.deviceBrand && latestDevice.deviceModel ? `${latestDevice.deviceBrand} ${latestDevice.deviceModel}` : latestDevice.deviceModel || latestDevice.deviceDescription || latestDevice.deviceType,
    latestDevice.operatingSystem,
    latestDevice.browser && `${latestDevice.browser}${latestDevice.browserVersion ? ` ${latestDevice.browserVersion}` : ""}`,
  ].filter((part) => typeof part === "string" && part.trim()).join(" · ") : "";
  const details = [
    { label: "Employee ID", value: employeeId, icon: IdCard },
    { label: "Email address", value: email, icon: Mail },
    { label: "Phone", value: getValue(profile, "MobileNumber", "Mobile", "Phone", "PhoneNumber", "ContactNumber"), icon: Phone },
    { label: "Designation", value: getValue(profile, "Designation", "DesignationName", "JobTitle", "Position"), icon: BriefcaseBusiness },
    { label: "Department", value: getValue(profile, "Department", "DepartmentName"), icon: Building2 },
    { label: "Branch / location", value: getValue(profile, "Branch", "BranchName", "Location", "LocationName"), icon: MapPin },
    { label: "Joining date", value: getValue(profile, "JoiningDate", "DateOfJoining", "HireDate"), icon: CalendarDays },
    { label: "Latest login device", value: latestDeviceSummary || "No recent device information", icon: UserRound },
  ];
  const allFields = profile ? flattenProfile(profile) : [];
  const imageFields = allFields.filter(({ path, value }) => isImageField(path, value));
  const profileImage = imageFields[0];
  const displayFields = allFields.filter(({ path, value }) => !isImageField(path, value) && !/token|password|secret|authorization|cookie/i.test(path));
  const rawImageValue = profileImage ? String(profileImage.value).trim() : "";
  const embeddedImage = rawImageValue.match(/^data:image\/(?:png|jpe?g|webp|gif);base64,/i);
  const directImage = /^https?:\/\//i.test(rawImageValue) || /^\/?[^\s]+\.(?:png|jpe?g|webp|gif)(?:\?.*)?$/i.test(rawImageValue);
  const profileImageSource = !imageFailed && profileImage
    ? embeddedImage || /^[a-z0-9+/=]{200,}$/i.test(rawImageValue)
      ? (embeddedImage ? rawImageValue : `data:image/jpeg;base64,${rawImageValue}`)
      : directImage ? "/api/employee/profile/image" : ""
    : "";
  return <div className="min-w-0 space-y-4 sm:space-y-6">
    <section className="overflow-hidden rounded-2xl border bg-card shadow-sm sm:rounded-3xl"><div className="h-20 bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-500 sm:h-24" /><div className="flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-end sm:px-8"><div className="-mt-10 flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-card bg-primary text-primary-foreground shadow-lg">{profileImageSource ? <img src={profileImageSource} alt={`${name} profile`} className="h-full w-full object-cover" onError={() => setImageFailed(true)} /> : <UserRound className="h-9 w-9" />}</div><div className="min-w-0 flex-1 sm:pb-1"><p className="text-sm font-semibold text-primary">Employee profile</p><h1 className="break-words text-2xl font-bold sm:text-3xl">{name}</h1><p className="break-all text-sm text-muted-foreground">{email}</p></div><div className="flex flex-wrap items-center gap-2">{employeeId && <Badge className="h-auto max-w-full break-all px-3 py-2">ID {employeeId}</Badge>}<Button type="button" variant="outline" size="icon" className="shrink-0" disabled={loading} onClick={() => { setImageFailed(false); setReload((value) => value + 1); }} aria-label="Refresh profile">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}</Button></div></div></section>
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => setReload((value) => value + 1)}>Retry</Button></div>}
    <Card className="rounded-3xl"><CardHeader><CardTitle>Personal &amp; work information</CardTitle></CardHeader><CardContent>{loading && !profile ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading employee details…</div> : <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{details.map(({ label, value, icon: Icon }) => <div key={label} className="min-w-0 rounded-2xl border bg-muted/20 p-4"><dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><Icon className="h-4 w-4 text-primary" />{label}</dt><dd className="mt-3 break-words text-sm font-semibold">{value || "Not provided"}</dd></div>)}</dl>}</CardContent></Card>
    {profile && <Card className="rounded-3xl"><CardHeader><CardTitle>All employee profile data</CardTitle></CardHeader><CardContent>{displayFields.length === 0 ? <p className="text-sm text-muted-foreground">No additional profile fields were returned.</p> : <dl className="grid gap-3 sm:grid-cols-2">{displayFields.map(({ path, value }, index) => <div key={`${path}-${index}`} className="min-w-0 rounded-xl border bg-muted/20 p-4"><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{prettify(path.replace(/\./g, " · "))}</dt><dd className="mt-2 break-words text-sm font-medium">{formatValue(value)}</dd></div>)}</dl>}</CardContent></Card>}
  </div>;
}
