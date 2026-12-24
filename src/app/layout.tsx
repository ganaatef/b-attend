import type { Metadata } from "next";
import { Cairo, Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { cookies } from "next/headers";
import { type Locale, defaultLocale, locales } from "@/i18n/config";

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "TeamLano — Attendance, shifts, tasks and payroll",
    template: "%s · TeamLano",
  },
  description:
    "TeamLano brings attendance, shifts, tasks, approvals and payroll together for working teams.",
  keywords: [
    "TeamLano",
    "attendance",
    "shift control",
    "workforce",
    "Egypt",
    "MENA",
    "restaurants",
    "cafes",
    "retail",
    "gyms",
    "clinics",
    "warehouses",
    "security companies",
    "cleaning companies",
  ],
  icons: { icon: "/favicon.svg" },
  authors: [{ name: "TeamLano" }],
  openGraph: {
    title: "TeamLano — Attendance, shifts, tasks and payroll",
    description: "Attendance, shifts, approvals, and payroll-ready reports for operational teams.",
    siteName: "TeamLano",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "TeamLano",
    description: "Attendance, shifts, tasks and payroll for working teams.",
  },
};

async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get("NEXT_LOCALE")?.value;
  if (cookieLocale && locales.includes(cookieLocale as Locale)) {
    return cookieLocale as Locale;
  }
  return defaultLocale;
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const isArabic = locale === "ar";
  const messages = await getMessages();

  return (
    <html lang={locale} dir={isArabic ? "rtl" : "ltr"} suppressHydrationWarning>
      <body
        className={`${cairo.variable} ${inter.variable} antialiased bg-background text-foreground`}
      >
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
          <Toaster />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
