import Link from "next/link";
import { redirect } from "next/navigation";
import { ProviderListingForm } from "@/components/provider/ProviderListingForm";
import { AccountSettings } from "@/components/auth/AccountSettings";
import { accountHome } from "@/lib/account-role";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function ProviderPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const ar = locale === "ar";
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login?redirect=${encodeURIComponent(`/${locale}/provider`)}`);
  if (user.role !== "PROVIDER") redirect(accountHome(locale, user.role));
  const listing = user.providerId && await prisma.provider.findUnique({
    where: { id: user.providerId },
    select: {
      slug: true, nameAr: true, nameEn: true, isActive: true, phone: true, whatsapp: true,
      addressAr: true, addressEn: true, workingHoursAr: true, workingHoursEn: true,
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <h1>{ar ? "إدارة إدراج الطبيب أو العيادة" : "Manage your doctor or clinic listing"}</h1>
      {listing ? (
        <>
          <div className="space-y-2">
            <h2 className="text-lg font-bold">{ar ? listing.nameAr : listing.nameEn}</h2>
            <p className="text-sm text-slate-700">
              {listing.isActive ? (ar ? "الإدراج ظاهر في الدليل." : "Your listing is visible in the directory.")
                : (ar ? "الإدراج مخفي حاليًا. تواصل مع الإدارة لنشره." : "Your listing is hidden. Contact administration to publish it.")}
            </p>
            {listing.isActive && (
              <Link href={`/${locale}/providers/${listing.slug}`} className="text-sm font-semibold text-brand-teal-800 underline">
                {ar ? "عرض الإدراج في الدليل" : "View public listing"}
              </Link>
            )}
          </div>
          <ProviderListingForm locale={locale} listing={listing} />
          <AccountSettings locale={locale} canClose={false} passwordMinLength={8} />
        </>
      ) : <p>{ar ? "تواصل مع الإدارة لربط حسابك بإدراج." : "Contact administration to link your account to a listing."}</p>}
    </div>
  );
}
