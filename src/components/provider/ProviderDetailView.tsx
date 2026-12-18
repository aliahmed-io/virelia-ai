import Link from "next/link";
import { Clock, MapPin, MessageSquare, Phone } from "lucide-react";
import type { ProviderItem } from "@/lib/mock-data";

export function ProviderDetailView({ provider, locale }: { provider: ProviderItem; locale: string }) {
  const ar = locale === "ar";
  const hours = ar ? provider.workingHoursAr : provider.workingHoursEn;
  const whatsapp = provider.whatsapp.replace(/\D/g, "");
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <Link href={`/${locale}/directory`} className="text-sm font-semibold text-brand-teal-700">{ar ? "العودة إلى الدليل" : "Back to directory"}</Link>
      <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <p className="text-sm font-semibold text-brand-teal-700">{ar ? provider.categoryNameAr : provider.categoryNameEn}</p>
        <h1>{ar ? provider.nameAr : provider.nameEn}</h1>
        <p className="font-semibold">{ar ? provider.specialtyTitleAr : provider.specialtyTitleEn}</p>
        <p className="text-sm leading-relaxed text-slate-600">{ar ? provider.bioAr : provider.bioEn}</p>
        <p className="flex gap-2 text-sm"><MapPin className="h-4 w-4 shrink-0" />{ar ? provider.addressAr : provider.addressEn}</p>
        {hours && <p className="flex gap-2 text-sm"><Clock className="h-4 w-4 shrink-0" />{hours}</p>}
        <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4">
          {provider.phone && <a href={`tel:${provider.phone}`} className="inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm"><Phone className="h-4 w-4" /><bdi dir="ltr">{provider.phone}</bdi></a>}
          {whatsapp && <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-brand-teal-700 px-4 py-3 text-sm font-bold text-white"><MessageSquare className="h-4 w-4" />{ar ? "تواصل عبر واتساب" : "Contact on WhatsApp"}</a>}
        </div>
      </article>
    </div>
  );
}
