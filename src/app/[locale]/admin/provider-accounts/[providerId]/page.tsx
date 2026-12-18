import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ProviderLoginAdminForm } from "@/components/provider/ProviderLoginAdminForm";
import { accountHome } from "@/lib/account-role";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function ProviderAccountsPage({ params }: { params: Promise<{ locale: string; providerId: string }> }) {
  const { locale, providerId } = await params;
  const ar = locale === "ar";
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login?redirect=${encodeURIComponent(`/${locale}/admin/provider-accounts/${providerId}`)}`);
  if (user.role !== "ADMIN") redirect(accountHome(locale, user.role));
  const listing = await prisma.provider.findUnique({
    where: { id: providerId },
    select: {
      nameAr: true, nameEn: true,
      managers: {
        where: { role: "PROVIDER" },
        select: { id: true, fullNameAr: true, providerLoginName: true, isActive: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!listing) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <Link href={`/${locale}/admin`} className="text-sm font-semibold text-brand-teal-800 underline">
        {ar ? "العودة إلى لوحة الإدارة" : "Back to admin dashboard"}
      </Link>
      <h1>{ar ? "حسابات الدخول للإدراج" : "Listing logins"} · {ar ? listing.nameAr : listing.nameEn}</h1>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold">{ar ? "إنشاء حساب دخول" : "Create a listing login"}</h2>
        <p className="text-sm text-slate-700">
          {ar ? "تحقق من صلاحية الشخص لإدارة الإدراج وشارك بيانات الدخول معه بطريقة آمنة." :
            "Verify that the account holder can manage this listing and share their sign-in details securely."}
        </p>
        <ProviderLoginAdminForm locale={locale} providerId={providerId} />
      </section>
      {listing.managers.map(({ id, fullNameAr, providerLoginName, isActive }) => (
        <section key={id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-bold">{fullNameAr}</h2>
          <p className="text-sm">{isActive ? (ar ? "نشط" : "Active") : (ar ? "موقوف" : "Suspended")}</p>
          {!providerLoginName && <p className="text-sm">{ar ? "احفظ اسم الدخول لاستخدامه بدل الرقم القومي." : "Save a name to switch this account to name-based sign-in."}</p>}
          <ProviderLoginAdminForm locale={locale} providerId={providerId} account={{ id, isActive, name: fullNameAr }} />
        </section>
      ))}
    </div>
  );
}
