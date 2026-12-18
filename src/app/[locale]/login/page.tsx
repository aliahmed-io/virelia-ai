import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/auth/LoginForm";
import { Logo } from "@/components/brand/Logo";
import { accountHome, isAccountRole } from "@/lib/account-role";
import { adminPasswordOnlyConfigured } from "@/lib/admin-auth-policy";

interface LoginPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ redirect?: string; account?: string }>;
}

export default async function LoginPage({ params, searchParams }: LoginPageProps) {
  const { locale } = await params;
  const { redirect: redirectTo, account } = await searchParams;
  const role = isAccountRole(account) ? account
    : redirectTo === `/${locale}/provider` ? "PROVIDER"
      : redirectTo === `/${locale}/admin` || (typeof redirectTo === "string" && redirectTo.startsWith(`/${locale}/admin/`)) ? "ADMIN"
        : "PATIENT";

  const currentUser = await getCurrentUser();
  if (currentUser) {
    redirect(accountHome(locale, currentUser.role));
  }

  return (
    <div className="min-h-[85vh] flex flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="mb-8">
        <Logo locale={locale} size="lg" />
      </div>

      <LoginForm key={role} locale={locale} redirectTo={redirectTo} role={role}
        optionalAdminAuthenticator={adminPasswordOnlyConfigured()} />
      <Link href={`/${locale}/privacy`} className="mt-5 text-sm text-brand-teal-700 underline">
        {locale === "ar" ? "الخصوصية وطلبات البيانات" : "Privacy and data requests"}
      </Link>
    </div>
  );
}
