import Link from "next/link";
import { RecoveryForm } from "@/components/auth/RecoveryForm";
import { TECH_SUPPORT_CONTACTS } from "@/lib/constants";

export default async function RecoverPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const ar = locale === "ar";
  return (
    <div className="mx-auto my-8 max-w-lg space-y-4 rounded-xl bg-white p-6">
      <h1>{ar ? "استعادة الوصول إلى الحساب" : "Recover account access"}</h1>
      <p>{ar ? "اتصل بالدعم للتحقق من هويتك والحصول على رمز صالح لمدة 30 دقيقة." :
        "Call support to verify your identity and receive a code valid for 30 minutes."}</p>
      <ul className="flex flex-wrap gap-4">
        {TECH_SUPPORT_CONTACTS.map(({ display, telUrl }) => (
          <li key={telUrl}><a className="underline" href={telUrl} dir="ltr">{display}</a></li>
        ))}
      </ul>
      <RecoveryForm locale={locale} />
      <Link className="inline-block underline" href={`/${locale}/login`}>{ar ? "العودة لتسجيل الدخول" : "Back to sign in"}</Link>
    </div>
  );
}
