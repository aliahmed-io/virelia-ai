"use client";

import { useActionState, useState } from "react";
import { manageAccount } from "@/actions/account";

export function AccountSettings({ locale, canClose, passwordMinLength = 14 }: { locale: string; canClose: boolean; passwordMinLength?: number }) {
  const ar = locale === "ar";
  const [operation, setOperation] = useState("password");
  const [error, action, pending] = useActionState(manageAccount.bind(null, locale), null);
  const input = "block min-h-11 w-full rounded-lg border border-slate-400 bg-white p-2 text-slate-900";

  return (
    <details className="rounded-2xl border border-slate-200 bg-white p-5">
      <summary className="cursor-pointer font-bold">{ar ? "أمان الحساب" : "Account security"}</summary>
      <form action={action} className="mt-4 max-w-md space-y-4">
        <label className="block">
          {ar ? "الإجراء" : "Action"}
          <select className={input} name="operation" value={operation} onChange={(event) => setOperation(event.target.value)}>
            <option value="password">{ar ? "تغيير كلمة المرور" : "Change password"}</option>
            <option value="revoke">{ar ? "تسجيل الخروج من جميع الأجهزة" : "Sign out on all devices"}</option>
            {canClose && <option value="close">{ar ? "حذف الحساب" : "Delete account"}</option>}
          </select>
        </label>
        <label className="block">
          {ar ? "كلمة المرور الحالية" : "Current password"}
          <input className={input} name="currentPassword" type="password" autoComplete="current-password" required />
        </label>
        {operation === "password" && <>
          <label className="block">
            {ar ? `كلمة المرور الجديدة (${passwordMinLength} حرفًا على الأقل)` : `New password (at least ${passwordMinLength} characters)`}
            <input className={input} name="newPassword" type="password" autoComplete="new-password" minLength={passwordMinLength} required />
          </label>
          <label className="block">
            {ar ? "تأكيد كلمة المرور الجديدة" : "Confirm new password"}
            <input className={input} name="confirmPassword" type="password" autoComplete="new-password" minLength={passwordMinLength} required />
          </label>
        </>}
        {operation === "close" && (
          <label className="flex items-start gap-2">
            <input type="checkbox" name="confirmClosure" required className="mt-1" />
            {ar ? "أؤكد حذف حسابي ومستنداتي وبيانات أفراد الأسرة المرتبطين به." :
              "I confirm deletion of my account, uploaded documents and linked dependents."}
          </label>
        )}
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-brand-teal-800 px-4 text-white disabled:opacity-60">
          {pending ? (ar ? "جارٍ التنفيذ…" : "Working…") :
            operation === "close" ? (ar ? "حذف الحساب نهائياً" : "Permanently delete account") : (ar ? "تأكيد" : "Confirm")}
        </button>
      </form>
    </details>
  );
}
