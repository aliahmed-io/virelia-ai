"use client";

import React, { useState, useActionState } from "react";
import Link from "next/link";
import { loginAction, type LoginActionResult } from "@/actions/auth";
import { User, Lock, AlertCircle, Loader2 } from "lucide-react";
import { TECH_SUPPORT_CONTACTS } from "@/lib/constants";
import type { AccountRole } from "@/lib/account-role";

interface LoginFormProps {
  locale: string;
  redirectTo?: string;
  role: AccountRole;
  optionalAdminAuthenticator: boolean;
}

export const LoginForm: React.FC<LoginFormProps> = ({ locale, redirectTo, role, optionalAdminAuthenticator }) => {
  const isAr = locale === "ar";
  const providerSignIn = role === "PROVIDER";
  const adminSignIn = role === "ADMIN";
  const field = providerSignIn ? "name" : "nationalId";
  const accountChoices: { role: AccountRole; label: string }[] = [
    { role: "PATIENT", label: isAr ? "مريض" : "Patient" },
    { role: "PROVIDER", label: isAr ? "طبيب أو عيادة" : "Doctor or clinic" },
    { role: "ADMIN", label: isAr ? "مسؤول" : "Admin" },
  ];
  const [submittedId, setSubmittedId] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showAuthenticator, setShowAuthenticator] = useState(false);

  const [state, formAction, isPending] = useActionState<LoginActionResult | null, FormData>(
    (prevState, formData) => loginAction(locale, prevState, formData),
    null
  );

  return (
    <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/5">
      <div className="text-start space-y-1 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">
          {providerSignIn ? (isAr ? "دخول الأطباء والعيادات" : "Doctor and clinic sign-in")
            : adminSignIn ? (isAr ? "دخول المسؤولين" : "Admin sign-in")
              : (isAr ? "دخول المرضى" : "Patient sign-in")}
        </h1>
        <p className="text-xs text-slate-500">
          {providerSignIn
            ? (isAr ? "أدخل اسم الدخول وكلمة المرور لإدارة إدراجك." : "Enter your name and password to manage your listing.")
            : isAr
            ? "أدخل الرقم القومي وكلمة المرور للوصول إلى سجل المريض"
            : "Enter your National ID and password to access your account."}
        </p>
      </div>
      <nav aria-label={isAr ? "نوع الحساب" : "Account type"} className="mb-5 flex flex-wrap gap-2 text-sm">
        {accountChoices.map(({ role: choice, label }) => (
          <Link key={choice} href={`/${locale}/login?account=${choice}`} aria-current={choice === role ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-xl border px-3 font-semibold ${choice === role
              ? "border-brand-teal-700 bg-brand-teal-700 text-white" : "border-slate-300 text-brand-teal-800"}`}>
            {label}
          </Link>
        ))}
      </nav>

      {state?.error && (
        <div role="alert" className="mb-6 flex items-center gap-2 rounded-2xl bg-rose-50 p-3.5 text-xs font-semibold text-rose-700 border border-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}

      <form action={formAction} onSubmit={(event) => {
        const id = new FormData(event.currentTarget).get(field);
        if (typeof id === "string") setSubmittedId(id);
      }} className="space-y-4">
        {redirectTo && <input type="hidden" name="redirect" value={redirectTo} />}
        <input type="hidden" name="role" value={role} />

        {/* National ID Input */}
        <div className="text-start">
          <label htmlFor={field} className="block text-xs font-bold text-slate-700 mb-1.5">
            {providerSignIn ? (isAr ? "اسم الدخول" : "Name") : (isAr ? "الرقم القومي (14 رقماً)" : "National ID (14 digits)")}
          </label>
          <div className="relative">
            <input
              id={field}
              type="text"
              name={field}
              inputMode={providerSignIn ? "text" : "numeric"}
              autoComplete="username"
              dir={providerSignIn ? "auto" : "ltr"}
              required
              defaultValue={submittedId}
              placeholder={providerSignIn ? undefined : "29901011234567"}
              className="w-full rounded-2xl border border-slate-300 bg-slate-50 ps-11 pe-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-brand-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-teal-500/20 font-mono"
            />
            <User className="absolute start-4 top-3.5 h-4 w-4 text-slate-400" />
          </div>
        </div>

        {/* Password Input */}
        <div className="text-start">
          <label htmlFor="password" className="block text-xs font-bold text-slate-700 mb-1.5">
            {isAr ? "كلمة المرور" : "Password"}
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={role === "PATIENT" ? "password-help" : undefined}
              required
              placeholder="••••••••"
              className="w-full rounded-2xl border border-slate-300 bg-slate-50 ps-11 pe-20 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-brand-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-teal-500/20"
            />
            <Lock className="absolute start-4 top-3.5 h-4 w-4 text-slate-400" />
            <button type="button" onClick={() => setShowPassword(!showPassword)}
              aria-controls="password"
              className="absolute inset-y-0 end-1 min-w-14 rounded-xl px-2 text-sm text-brand-teal-800">
              {showPassword ? (isAr ? "إخفاء" : "Hide") : (isAr ? "إظهار" : "Show")}
            </button>
          </div>
          {role === "PATIENT" && <p id="password-help" className="mt-2 text-sm text-slate-600">
            {isAr ? "استخدم كلمة المرور التي حصلت عليها عند تفعيل الحساب. الـ14 رقمًا تخص الرقم القومي فقط."
              : "Use the password you received when your account was set up. The 14 digits apply to your National ID."}
          </p>}
        </div>

        {adminSignIn && optionalAdminAuthenticator && !showAuthenticator && (
          <button type="button" className="text-sm text-brand-teal-800 underline" onClick={() => setShowAuthenticator(true)}>
            {isAr ? "استخدام رمز المصادقة" : "Use an authenticator code"}
          </button>
        )}
        {adminSignIn && (!optionalAdminAuthenticator || showAuthenticator) && <div className="text-sm">
          <label className="mt-2 block" htmlFor="authenticator">
            {isAr ? "الرمز المكون من ستة أرقام" : "Six-digit authenticator code"}
          </label>
          <input id="authenticator" name="authenticator" dir="ltr" inputMode="numeric" autoComplete="one-time-code"
            maxLength={6} className="mt-1 min-h-11 w-full rounded-xl border border-slate-400 bg-white px-3" />
        </div>}
        {/* Submit Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isPending}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-brand-teal-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-brand-teal-600/25 transition-all hover:bg-brand-teal-700 active:scale-98 disabled:opacity-50"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isAr ? "جاري التحقق..." : "Signing in..."}</span>
              </>
            ) : (
              <span>{isAr ? "تسجيل الدخول" : "Sign In"}</span>
            )}
          </button>
        </div>
      </form>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm text-brand-teal-800 underline">
        {providerSignIn ? (
          <Link href={`/${locale}/access#provider`}>
            {isAr ? "اطلب حسابًا أو تغيير كلمة المرور" : "Request access or a password reset"}
          </Link>
        ) : !adminSignIn && (
          <>
            <Link href={`/${locale}/recover`}>{isAr ? "نسيت كلمة المرور؟" : "Forgot your password?"}</Link>
            <Link href={`/${locale}/access#patient`}>{isAr ? "اطلب حساب مريض" : "Request a patient account"}</Link>
          </>
        )}
      </div>

      <div className="mt-6">
        {/* Tech Support Helpline */}
        <div className="mt-4 border-t border-slate-100 pt-3 text-start">
          <p className="text-[11px] text-slate-500">
            {isAr ? "تحتاج مساعدة؟ تواصل مع الدعم الفني:" : "Need help? Contact support:"}
          </p>
          <div className="mt-1 flex items-center gap-3 text-xs font-mono font-bold text-brand-teal-700">
            {TECH_SUPPORT_CONTACTS.map(({ phone, whatsappUrl }) => (
              <a key={phone} href={whatsappUrl} target="_blank" rel="noreferrer" className="hover:underline">{phone}</a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
