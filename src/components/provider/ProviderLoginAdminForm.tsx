"use client";

import { useActionState } from "react";
import { manageProviderLogin } from "@/actions/provider";

export function ProviderLoginAdminForm({ locale, providerId, account }: {
  locale: string;
  providerId: string;
  account?: { id: string; isActive: boolean; name: string };
}) {
  const ar = locale === "ar";
  const [state, action, pending] = useActionState(manageProviderLogin.bind(null, locale, providerId), {});
  const inputStyle = "min-h-11 rounded-xl border border-slate-400 px-3";
  const buttonStyle = "min-h-11 rounded-xl border border-brand-teal-700 px-4 py-2 text-sm font-semibold text-brand-teal-800 disabled:opacity-60";
  return (
    <div className="space-y-3">
      <form action={action} className="grid gap-3 sm:grid-cols-2">
        {account ? <input type="hidden" name="accountId" value={account.id} /> : (
          <label className="grid gap-1 text-sm">
            {ar ? "اسم الدخول" : "Sign-in name"}
            <input name="name" required maxLength={120} className={inputStyle} />
          </label>
        )}
        <label className="grid gap-1 text-sm">
          {ar ? "كلمة مرور (8 أحرف على الأقل)" : "Password (at least 8 characters)"}
          <input name="password" type="password" autoComplete="new-password" required minLength={8} className={inputStyle} />
        </label>
        <div>
          <button type="submit" name="operation" value={account ? "reset" : "create"} disabled={pending} className={buttonStyle}>
            {account ? (ar ? "تغيير كلمة المرور" : "Reset password") : (ar ? "إنشاء حساب دخول" : "Create listing login")}
          </button>
        </div>
      </form>
      {account && (
        <>
        <form action={action} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="accountId" value={account.id} />
          <label className="grid gap-1 text-sm">
            {ar ? "اسم الدخول" : "Sign-in name"}
            <input name="name" defaultValue={account.name} required maxLength={120} className={inputStyle} />
          </label>
          <button type="submit" name="operation" value="rename" disabled={pending} className={buttonStyle}>
            {ar ? "حفظ الاسم" : "Save name"}
          </button>
        </form>
        <form action={action}>
          <input type="hidden" name="accountId" value={account.id} />
          <button type="submit" name="operation" value={account.isActive ? "suspend" : "resume"} disabled={pending} className={buttonStyle}>
            {account.isActive ? (ar ? "إيقاف الحساب" : "Suspend login") : (ar ? "إعادة تفعيل الحساب" : "Reactivate login")}
          </button>
        </form>
        </>
      )}
      {state.error && <p role="alert" className="text-sm text-rose-800">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-emerald-800">{state.message}</p>}
    </div>
  );
}
