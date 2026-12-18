"use server";

import { authenticateCredentials, setSessionCookie, clearSessionCookie } from "@/lib/auth";
import { redirect } from "next/navigation";
import { routing } from "@/i18n/routing";
import { normalizeDigits, normalizeNationalId } from "@/lib/national-id";
import { accountHome, isAccountRole } from "@/lib/account-role";
import { providerDisplayName, validProviderLoginName } from "@/lib/provider-login-name";

export interface LoginActionResult {
  error?: string;
  success?: boolean;
}

export async function loginAction(
  locale: string,
  prevState: LoginActionResult | null,
  formData: FormData
): Promise<LoginActionResult> {
  locale = locale === "en" ? "en" : routing.defaultLocale;
  const nationalId = normalizeNationalId(String(formData.get("nationalId") ?? ""));
  const password = formData.get("password");
  const redirectTo = formData.get("redirect");
  const role = formData.get("role");
  if (!isAccountRole(role)) return { error: locale === "ar" ? "اختر نوع الحساب." : "Choose an account type." };
  const providerName = role === "PROVIDER" ? providerDisplayName(String(formData.get("name") ?? "")) : "";

  if (role === "PROVIDER" && !validProviderLoginName(providerName) &&
      !/^\d{14}$/.test(normalizeNationalId(providerName))) {
    return { error: locale === "ar" ? "أدخل اسم الدخول." : "Enter your sign-in name." };
  }
  if (role !== "PROVIDER" && !/^\d{14}$/.test(nationalId)) {
    return { error: locale === "ar" ? "أدخل الرقم القومي المكون من 14 رقمًا." : "Enter your 14-digit National ID." };
  }

  if (typeof password !== "string" || !password || Buffer.byteLength(password) > 72) {
    return {
      error:
        locale === "ar"
          ? "أدخل كلمة المرور التي حصلت عليها عند تفعيل حسابك."
          : "Enter the password you received when your account was set up.",
    };
  }

  const authenticator = normalizeDigits(String(formData.get("authenticator") ?? "").trim());
  const authResult = await authenticateCredentials(role === "PROVIDER" ? providerName : nationalId, password, authenticator, role).catch(() => null);

  if (!authResult) {
    if (role === "PROVIDER") {
      return { error: locale === "ar" ? "تعذر تسجيل الدخول. تحقق من بياناتك أو تواصل مع الإدارة لإعادة تعيين كلمة المرور." :
        "Could not sign in. Check your details or contact administration for a password reset." };
    }
    return {
      error:
        locale === "ar"
          ? (role === "ADMIN" ? "تعذر تسجيل الدخول. تحقق من بيانات دخول المسؤول." : "تعذر تسجيل الدخول. تحقق من الرقم القومي وكلمة المرور أو اضغط «نسيت كلمة المرور؟».")
          : (role === "ADMIN" ? "Could not sign in. Check your admin sign-in details." : "Could not sign in. Check your National ID and password, or use “Forgot your password?”"),
    };
  }

  await setSessionCookie(authResult.token, authResult.user.role);

  if (authResult.user.role === "ADMIN" && typeof redirectTo === "string" &&
      new RegExp(`^/${locale}/admin/provider-accounts/[a-zA-Z0-9_-]+$`).test(redirectTo)) {
    redirect(redirectTo);
  }

  redirect(accountHome(locale, authResult.user.role));
}

export async function logoutAction(locale: string) {
  await clearSessionCookie();
  redirect(`/${locale === "en" ? "en" : routing.defaultLocale}/login`);
}
