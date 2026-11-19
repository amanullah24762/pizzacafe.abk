"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useThemePreference } from "@/components/theme-provider";

export function ThemeSwitch() {
  const { theme, cycleTheme } = useThemePreference();
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  const next = theme === "system" ? "dark" : theme === "dark" ? "light" : "system";
  return <Button type="button" variant="outline" size="icon" onClick={cycleTheme} aria-label={`Theme: ${theme}. Switch to ${next} theme.`} title={`Theme: ${theme} (click to switch to ${next})`} className="fixed bottom-4 right-4 z-40 rounded-full border-primary/30 bg-card/95 shadow-lg backdrop-blur"><Icon className="h-4 w-4" /><span className="sr-only">Theme: {theme}</span></Button>;
}
