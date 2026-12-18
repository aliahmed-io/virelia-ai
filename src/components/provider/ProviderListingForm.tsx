"use client";

import { useActionState } from "react";
import { updateOwnListing } from "@/actions/provider";

export function ProviderListingForm({ locale, listing }: {
  locale: string;
  listing: {
    phone: string;
    whatsapp: string;
    addressAr: string;
    addressEn: string;
    workingHoursAr: string | null;
    workingHoursEn: string | null;
  };
}) {
  const ar = locale === "ar";
  const [state, submit, pending] = useActionState(updateOwnListing.bind(null, locale), {});
  const fields = [
    { key: "phone", label: ar ? "رقم الهاتف" : "Phone", required: true, tel: true },
    { key: "whatsapp", label: ar ? "رقم واتساب" : "WhatsApp number", required: true, tel: true },
    { key: "addressAr", label: ar ? "العنوان بالعربية" : "Address in Arabic", required: true },
    { key: "addressEn", label: ar ? "العنوان بالإنجليزية" : "Address in English" },
    { key: "workingHoursAr", label: ar ? "مواعيد العمل بالعربية" : "Opening hours in Arabic" },
    { key: "workingHoursEn", label: ar ? "مواعيد العمل بالإنجليزية" : "Opening hours in English" },
  ] as const;
  return (
    <form action={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <label key={field.key} className="grid gap-1 text-sm font-medium">
            {field.label}
            <input name={field.key} defaultValue={listing[field.key] ?? ""} required={"required" in field}
              type={"tel" in field ? "tel" : "text"} dir={"tel" in field ? "ltr" : "auto"}
              maxLength={"tel" in field ? 30 : 300} className="min-h-11 rounded-xl border border-slate-400 px-3" />
          </label>
        ))}
      </div>
      {state.error && <p role="alert" className="text-sm text-rose-800">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-emerald-800">{state.message}</p>}
      <button disabled={pending} className="min-h-11 rounded-xl bg-brand-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-60">
        {pending ? (ar ? "جاري الحفظ…" : "Saving…") : (ar ? "حفظ بيانات الإدراج" : "Save listing details")}
      </button>
    </form>
  );
}
