import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AccessExpiryGuard } from "@/components/access-expiry-guard";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeSwitch } from "@/components/theme-switch";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "EASY BRO ",
  description: "Secure employee attendance portal",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body className={inter.className} suppressHydrationWarning><ThemeProvider><AccessExpiryGuard />{children}<ThemeSwitch /></ThemeProvider></body></html>;
}
