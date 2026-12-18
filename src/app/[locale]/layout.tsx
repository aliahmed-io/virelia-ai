import React from "react";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/cairo";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/tajawal/400.css";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { Navbar } from "@/components/layout/Navbar";

import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { FloatingSupportWidget } from "@/components/layout/FloatingSupportWidget";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { PwaInstallProvider } from "@/components/pwa/PwaInstallPrompt";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: "#156570",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "صحة الأسرة | Family Health (F.H)",
  description: "دليلك الشامل للخدمات الطبية | Medical directory and patient records",
  manifest: "/manifest.json",
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "صحة الأسرة | Family Health",
  },
  formatDetection: {
    telephone: false,
  },
};

interface LocaleLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as "ar" | "en")) {
    notFound();
  }

  const messages = await getMessages();
  const currentUser = await getCurrentUser();
  const navigationUser = currentUser && {
    role: currentUser.role, fullNameAr: currentUser.fullNameAr, fullNameEn: currentUser.fullNameEn,
  };
  const isAr = locale === "ar";

  return (
    <html lang={locale} dir={isAr ? "rtl" : "ltr"}>
      <body className={`min-h-screen flex flex-col ${isAr ? "font-cairo" : "font-sans"}`}>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ServiceWorkerRegister />
          <PwaInstallProvider>
            <Navbar locale={locale} user={navigationUser} />
            <main className="app-content flex-1">{children}</main>
            <MobileBottomNav locale={locale} user={navigationUser && { role: navigationUser.role }} />
            <FloatingSupportWidget locale={locale} />
          </PwaInstallProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
