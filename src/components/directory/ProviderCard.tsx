import Link from "next/link";
import { ArrowLeft, ArrowRight, MapPin, Stethoscope } from "lucide-react";
import type { ProviderItem } from "@/lib/mock-data";

export function ProviderCard({ provider, locale }: { provider: ProviderItem; locale: string }) {
  const ar = locale === "ar";
  const Arrow = ar ? ArrowLeft : ArrowRight;
  return (
    <Link href={`/${locale}/providers/${provider.slug}`} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 hover:border-brand-teal-500">
      <div className="flex items-center gap-2 text-sm text-brand-teal-700"><Stethoscope className="h-4 w-4" />{ar ? provider.categoryNameAr : provider.categoryNameEn}</div>
      <h3 className="font-bold text-slate-900">{ar ? provider.nameAr : provider.nameEn}</h3>
      <p className="text-sm text-slate-600">{ar ? provider.specialtyTitleAr : provider.specialtyTitleEn}</p>
      <div className="mt-auto flex items-center gap-2 text-sm text-slate-500"><MapPin className="h-4 w-4 shrink-0" />{ar ? provider.cityAr : provider.cityEn}<Arrow className="ms-auto h-4 w-4" /></div>
    </Link>
  );
}
