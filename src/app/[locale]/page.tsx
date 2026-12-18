import Link from "next/link";
import { Bone, Briefcase, ClipboardList, Download, HeartPulse, Scissors, Stethoscope, UserPlus } from "lucide-react";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const ar = locale === "ar";
  const sections = [
    { path: "/directory", ar: "دليل الأطباء", en: "Doctors directory", Icon: Stethoscope },
    { path: "/companies", ar: "دليل الشركات والتقسيط", en: "Companies & installments", Icon: Briefcase },
    { path: "/portal", ar: "سجل المريض", en: "Patient records", Icon: ClipboardList },
    { path: "/access", ar: "حساب جديد أو إضافة طبيب وعيادة", en: "Request an account or listing", Icon: UserPlus },
    { path: "/directory?category=surgery", ar: "الجراحة", en: "Surgery", Icon: Scissors },
    { path: "/directory?category=orthopedics", ar: "العظام", en: "Orthopedics", Icon: Bone },
    { path: "/directory?category=nursing", ar: "الخدمات التمريضية", en: "Nursing services", Icon: HeartPulse },
    { path: "/download", ar: "تثبيت البرنامج", en: "Install app", Icon: Download },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1>{ar ? "دليلك الشامل للخدمات الطبية" : "Your guide to medical services"}</h1>
      <p className="mt-2 text-sm text-slate-600">
        {ar ? "ابحث عن الأطباء والشركات، واحفظ مستنداتك الطبية في سجل خاص مجانًا." : "Find doctors and companies, and keep your medical documents in a free, private record."}
      </p>
      <nav className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label={ar ? "أقسام البرنامج" : "App sections"}>
        {sections.map(({ path, ar: nameAr, en, Icon }) => (
          <Link key={path} href={`/${locale}${path}`} className="care-shortcut">
            <Icon className="h-6 w-6 text-brand-teal-600" />
            <strong>{ar ? nameAr : en}</strong>
          </Link>
        ))}
      </nav>
    </div>
  );
}
