"use client";

import { useActionState } from "react";
import { recoverAccount } from "@/actions/account";

export function RecoveryForm({ locale }: { locale: string }) {
  const ar = locale === "ar";
  const [error, action, pending] = useActionState(recoverAccount.bind(null, locale), null);
  const input = "block min-h-11 w-full rounded-lg border border-slate-400 p-2";
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        {ar ? "رمز الاستعادة من الدعم" : "Recovery code from support"}
        <input name="code" dir="ltr" className={input} autoComplete="off" spellCheck={false} required />
      </label>
      <label className="block">
        {ar ? "كلمة المرور الجديدة" : "New password"}
        <input name="password" className={input} type="password" autoComplete="new-password" minLength={14} required />
      </label>
      <label className="block">
        {ar ? "تأكيد كلمة المرور الجديدة" : "Confirm new password"}
        <input name="confirmPassword" className={input} type="password" autoComplete="new-password" minLength={14} required />
      </label>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button disabled={pending} className="min-h-11 rounded-lg bg-brand-teal-800 px-4 text-white disabled:opacity-60">
        {ar ? "تعيين كلمة مرور جديدة" : "Set new password"}
      </button>
    </form>
  );
}
